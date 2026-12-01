package bankfile

import (
	"context"
	"errors"
	"slices"
	"strings"
	"testing"

	"github.com/Dava96/bir-200-core/backup"
	"github.com/Dava96/bir-200-core/bank"
)

type memoryTestPort struct {
	DevicePort
	file       *backup.File
	err        error
	refreshErr error
	writes     []int
}

func (p *memoryTestPort) RefreshSelectedMemory(context.Context, []bank.EncodedBlocks, []bank.EncodedBlocks) error {
	return p.refreshErr
}

func (p *memoryTestPort) ReadMemory(_ context.Context, memory int) (*bank.Patch, error) {
	return p.file.Patch(memory)
}

func (p *memoryTestPort) SaveToMemory(_ context.Context, memory int, patch *bank.Patch) error {
	p.writes = append(p.writes, memory)
	return errors.Join(p.file.SetPatch(memory, patch), p.err)
}

func TestWriteDeviceMemories(t *testing.T) {
	const firstMemory, secondMemory = 1, 2
	for _, test := range []struct {
		name         string
		failWrite    bool
		changeTarget bool
	}{
		{name: "preserves an unrelated memory change"},
		{name: "rejects an externally edited destination", changeTarget: true},
		{name: "blocks another write after a partial failure", failWrite: true},
	} {
		t.Run(test.name, func(t *testing.T) {
			s, _ := testSession(t)
			s.file.UserPatch = append(s.file.UserPatch, s.file.UserPatch[0])
			pedalFile := *s.file
			pedalFile.UserPatch = slices.Clone(s.file.UserPatch)
			port := &memoryTestPort{file: &pedalFile}
			if test.failWrite {
				port.err = errors.New("USB connection lost")
			}
			s.device = &deviceSession{port: port}
			panelMemory := secondMemory
			if test.changeTarget {
				panelMemory = firstMemory
			}
			panelEdit := "Panel edit"
			if err := (PatchEdit{Memory: panelMemory, Name: &panelEdit}).apply(&pedalFile); err != nil {
				t.Fatal(err)
			}
			name := "Desktop edit"
			edits := []PatchEdit{{Memory: firstMemory, Name: &name}}
			err := s.saveDevice(edits, nil, DeviceSettingsEdit{})
			switch {
			case test.changeTarget:
				if err == nil || !strings.Contains(err.Error(), "changed since it was loaded") || len(port.writes) != 0 {
					t.Fatalf("expected conflict before any writes, got %v and %v", err, port.writes)
				}
			case test.failWrite:
				if err == nil || !strings.Contains(err.Error(), "USB connection lost") {
					t.Fatalf("expected a write failure, got %v", err)
				}
				if err := s.saveDevice(edits, nil, DeviceSettingsEdit{}); err == nil || len(port.writes) != 1 {
					t.Fatalf("expected reload before retry, got %v and %v", err, port.writes)
				}
			default:
				if err != nil || !slices.Equal(port.writes, []int{firstMemory}) {
					t.Fatalf("expected a targeted write, got %v and %v", err, port.writes)
				}
				if got := (&session{file: &pedalFile}).patchRows(); got[0].Name != name || got[1].Name != panelEdit {
					t.Fatalf("resulting memories: %v", got)
				}
			}
		})
	}
}

func TestDeviceWriteReportsRefreshWarningWithoutFailingSave(t *testing.T) {
	s, _ := testSession(t)
	pedalFile := *s.file
	pedalFile.UserPatch = slices.Clone(s.file.UserPatch)
	port := &memoryTestPort{file: &pedalFile, refreshErr: errors.New("unsaved front-panel edits")}
	s.device = &deviceSession{port: port}
	editor := &Service{current: s}
	name := "Desktop edit"
	result, err := editor.Save([]PatchEdit{{Memory: 1, Name: &name}}, nil, DeviceSettingsEdit{})
	if err != nil || result.Failure != "" || !strings.Contains(result.Warning, "unsaved front-panel edits") {
		t.Fatalf("expected successful save with warning, got %+v, %v", result, err)
	}
	if got := result.Patches[0].Name; got != name || s.device.needsReload {
		t.Fatalf("unexpected saved name or reload requirement: %q, %v", got, s.device.needsReload)
	}
}
