package bankfile

import (
	"context"
	"errors"
	"strings"
	"testing"

	"github.com/Dava96/bir-200-core/backup"
	"github.com/Dava96/bir-200-core/bank"
)

type memoryTestPort struct {
	DevicePort
	err        error
	refreshErr error
	before     *backup.File
	after      *backup.File
	writes     int
}

func (p *memoryTestPort) RefreshSelectedMemory(context.Context, []bank.EncodedBlocks, []bank.EncodedBlocks) error {
	return p.refreshErr
}

func (p *memoryTestPort) WriteEditor(_ context.Context, before, after *backup.File, _ []int) error {
	p.before, p.after = before, after
	p.writes++
	return p.err
}

func TestDeviceWriteFailureRequiresReload(t *testing.T) {
	s, _ := testSession(t)
	port := &memoryTestPort{err: errors.New("USB connection lost")}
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
	port := &memoryTestPort{refreshErr: errors.New("unsaved front-panel edits")}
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
