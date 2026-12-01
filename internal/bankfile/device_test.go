package bankfile

import (
	"context"
	"errors"
	"reflect"
	"slices"
	"strings"
	"testing"

	"github.com/Dava96/bir-200-core/amp"
	"github.com/Dava96/bir-200-core/backup"
	"github.com/Dava96/bir-200-core/bank"
	"github.com/Dava96/bir-200-core/pedal"
)

type memoryTestPort struct {
	DevicePort
	err error

	file    *backup.File
	active  *bank.Patch
	memory  int
	before  *backup.File
	after   *backup.File
	writes  int
	liveErr error
	closed  bool
}

func (p *memoryTestPort) Close() error {
	p.closed = true
	return nil
}

func (p *memoryTestPort) ReadLive(_ context.Context) (int, *bank.Patch, error) {
	if p.liveErr != nil {
		return 0, nil, p.liveErr
	}
	memory := max(p.memory, 1)
	if p.active == nil {
		patch, err := p.file.Patch(memory)
		return memory, patch, err
	}
	patch := *p.active
	return memory, &patch, nil
}

func (p *memoryTestPort) ReplaceLive(ctx context.Context, expected int, before, after bank.EncodedBlocks) error {
	memory, patch, err := p.ReadLive(ctx)
	if err != nil {
		return err
	}
	if memory != expected {
		return errors.New("memory selected on the pedal changed")
	}
	active, err := patch.Encode()
	if err != nil {
		return err
	}
	if !reflect.DeepEqual(active, before) {
		return pedal.ErrLivePatchChanged
	}
	p.active, err = bank.DecodePatch(after)
	return err
}

func (p *memoryTestPort) UpdateLiveAfterWrite(ctx context.Context, previous, written []bank.EncodedBlocks, change *pedal.LivePatchChange) (int, error) {
	memory, patch, err := p.ReadLive(ctx)
	if err != nil {
		return memory, err
	}
	index := memory - 1
	if reflect.DeepEqual(previous[index], written[index]) {
		return memory, nil
	}
	active, err := patch.Encode()
	if err != nil {
		return memory, err
	}
	if !reflect.DeepEqual(active, previous[index]) &&
		!reflect.DeepEqual(active, written[index]) && !change.Matches(memory, active) {
		return memory, pedal.ErrLivePatchChanged
	}
	p.active, err = bank.DecodePatch(written[index])
	return memory, err
}

func (p *memoryTestPort) WriteEditor(_ context.Context, before, after *backup.File, _ []int) error {
	p.before, p.after = before, after
	p.writes++
	if p.err == nil {
		p.file = after
	}
	return p.err
}

func TestDeviceWriteFailureRequiresReload(t *testing.T) {
	s, _ := testSession(t)
	port := &memoryTestPort{file: s.file, err: errors.New("USB connection lost")}
	s.device = &deviceSession{port: port}
	name := "Desktop edit"
	edits := []PatchEdit{{Memory: 1, Name: &name}}
	err := s.saveDevice(edits, nil, DeviceSettingsEdit{})
	if err == nil || !strings.Contains(err.Error(), "USB connection lost") {
		t.Fatalf("expected a write failure, got %v", err)
	}
	if err := s.saveDevice(edits, nil, DeviceSettingsEdit{}); err == nil || port.writes != 1 {
		t.Fatalf("expected reload before retry, got %v and %d writes", err, port.writes)
	}
	if s.file != port.before || port.after == s.file {
		t.Fatal("failed write replaced the loaded state")
	}
}

func TestDeviceWriteReportsRefreshWarningWithoutFailingSave(t *testing.T) {
	s, _ := testSession(t)
	active, err := s.file.Patch(1)
	if err != nil {
		t.Fatal(err)
	}
	if err := active.SetName("Panel edit"); err != nil {
		t.Fatal(err)
	}
	port := &memoryTestPort{file: s.file, active: active}
	s.device = &deviceSession{port: port}
	editor := &Service{current: s}
	name := "Desktop edit"
	result, err := editor.Save([]PatchEdit{{Memory: 1, Name: &name}}, nil, DeviceSettingsEdit{})
	if err != nil || result.Failure != "" || !strings.Contains(result.Warning, "unsaved front-panel edits") {
		t.Fatalf("expected successful save with warning, got %+v, %v", result, err)
	}
	if got := result.Patches[0].Name; got != name || s.file != port.after || s.device.needsReload {
		t.Fatalf("unexpected saved name or session state: %q", got)
	}
}

func TestDeviceWriteStillSavesWhenLiveReadFails(t *testing.T) {
	s, _ := testSession(t)
	port := &memoryTestPort{file: s.file, liveErr: errors.New("edit buffer did not reply")}
	s.device = &deviceSession{port: port}
	editor := &Service{current: s}
	name := "Desktop edit"
	result, err := editor.Save([]PatchEdit{{Memory: 1, Name: &name}}, nil, DeviceSettingsEdit{})
	if err != nil || result.Failure != "" || !strings.Contains(result.Warning, "edit buffer did not reply") || port.writes != 1 {
		t.Fatalf("expected successful save with warning, got %+v, %v and %d writes", result, err, port.writes)
	}
}

func TestDisconnectWithUnreachablePreview(t *testing.T) {
	s, _ := testSession(t)
	port := &memoryTestPort{file: s.file}
	s.device = &deviceSession{port: port}
	editor := &Service{current: s}
	name := "Desktop edit"
	if _, err := editor.PreviewPatch(t.Context(), PatchEdit{Memory: 1, Name: &name}); err != nil {
		t.Fatal(err)
	}
	port.liveErr = errors.New("USB connection lost")
	if err := editor.ConfirmClose(false); err == nil || !strings.Contains(err.Error(), "USB connection lost") {
		t.Fatalf("expected preview cleanup failure, got %v", err)
	}
	if warning := editor.DisconnectDevice(); !strings.Contains(warning, "live preview could not be cleared") ||
		editor.current != nil || !port.closed {
		t.Fatalf("disconnect warning %q, connected %t, closed %t", warning, editor.current != nil, port.closed)
	}
}

func TestLivePreviewKeepsStoredPatchUntilSave(t *testing.T) {
	ctx := t.Context()
	const memory, gain = 1, 120
	s, _ := testSession(t)
	pedalFile := *s.file
	pedalFile.UserPatch = slices.Clone(s.file.UserPatch)
	active, err := pedalFile.Patch(memory)
	if err != nil {
		t.Fatal(err)
	}
	original, err := active.Amp().Value(amp.Gain)
	if err != nil {
		t.Fatal(err)
	}
	settings, err := readAmp(active.Amp())
	if err != nil {
		t.Fatal(err)
	}
	settings.Gain = gain
	port := &memoryTestPort{file: &pedalFile, active: active}
	s.device = &deviceSession{port: port}
	editor := &Service{current: s}
	edit := PatchEdit{Memory: memory, Amp: settings}
	checkGain := func(wantLive, wantStored, writes int) {
		t.Helper()
		_, live, err := port.ReadLive(ctx)
		if err != nil {
			t.Fatal(err)
		}
		stored, err := port.file.Patch(memory)
		if err != nil {
			t.Fatal(err)
		}
		liveGain, liveErr := live.Amp().Value(amp.Gain)
		storedGain, storedErr := stored.Amp().Value(amp.Gain)
		if liveErr != nil || storedErr != nil || liveGain != wantLive || storedGain != wantStored || port.writes != writes {
			t.Fatalf("gain live %d (%v), stored %d (%v), writes %d", liveGain, liveErr, storedGain, storedErr, port.writes)
		}
	}
	for _, request := range []PatchEdit{edit, {Memory: memory}, edit} {
		if notice, err := editor.PreviewPatch(ctx, request); err != nil || notice != "" {
			t.Fatalf("preview: %q, %v", notice, err)
		}
		if request.Amp == nil {
			checkGain(original, original, 0)
		} else {
			checkGain(gain, original, 0)
		}
	}
	if err := s.device.discardPreview(); err != nil {
		t.Fatal(err)
	}
	checkGain(original, original, 0)

	if notice, err := editor.PreviewPatch(ctx, edit); err != nil || notice != "" {
		t.Fatalf("preview: %q, %v", notice, err)
	}
	result, err := editor.Save([]PatchEdit{edit}, nil, DeviceSettingsEdit{})
	if err != nil || result.Failure != "" || result.Warning != "" || s.device.preview != nil {
		t.Fatalf("save: %+v, %v", result, err)
	}
	checkGain(gain, gain, 1)
}

func TestLivePreviewLeavesPanelEditsAndOtherMemoriesAlone(t *testing.T) {
	s, _ := testSession(t)
	active, err := s.file.Patch(1)
	if err != nil {
		t.Fatal(err)
	}
	if err := active.SetName("Panel edit"); err != nil {
		t.Fatal(err)
	}
	port := &memoryTestPort{file: s.file, active: active}
	s.device = &deviceSession{port: port}
	editor := &Service{current: s}
	name := "Desktop edit"
	for _, test := range []struct {
		memory int
		notice string
	}{{1, "unsaved front-panel edits"}, {2, "Select memory 002"}} {
		notice, err := editor.PreviewPatch(t.Context(), PatchEdit{Memory: test.memory, Name: &name})
		if err != nil || !strings.Contains(notice, test.notice) {
			t.Fatalf("preview: %q, %v", notice, err)
		}
	}
	if got, err := port.active.Name(); err != nil || got != "Panel edit" || port.writes != 0 {
		t.Fatalf("active patch or saved memories changed: %q, %v, %v", got, err, port.writes)
	}
}
