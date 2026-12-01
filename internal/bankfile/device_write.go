package bankfile

import (
	"context"
	"fmt"
	"reflect"
	"strings"

	"github.com/Dava96/bir-200-core/backup"
)

func (s *session) saveDevice(edits []PatchEdit, order []int, settings DeviceSettingsEdit) error {
	s.device.refreshWarning = ""
	if s.device.needsReload {
		return fmt.Errorf("reload the IR-200 before writing again")
	}
	ctx, cancel := context.WithTimeout(context.Background(), deviceTimeout)
	defer cancel()

	var requiredIRSlots []int
	for _, edit := range edits {
		if !strings.HasPrefix(edit.Replacement, sharedBundlePrefix) {
			continue
		}
		shared, err := decodeSharedPatch(edit.Replacement)
		if err != nil {
			return fmt.Errorf("memory %03d: %w", edit.Memory, err)
		}
		for _, entry := range shared.bundle.UserIRs {
			requiredIRSlots = append(requiredIRSlots, entry.Slot)
		}
	}
	if len(requiredIRSlots) != 0 {
		if err := s.loadUserIRs(ctx); err != nil {
			return err
		}
	}
	next, err := applyEdits(s.file, edits, order, settings)
	if err != nil {
		return err
	}
	patchesChanged := !reflect.DeepEqual(s.file.UserPatch, next.UserPatch)
	if patchesChanged {
		if _, _, err := s.device.readLiveBlocks(ctx); err != nil {
			return fmt.Errorf("read the active patch before saving: %w", err)
		}
	}
	if err := s.device.port.WriteEditor(ctx, s.file, next, requiredIRSlots); err != nil {
		return s.device.writeFailure(err)
	}
	if patchesChanged {
		preview := s.device.preview
		if err := s.device.activateWrittenMemory(ctx, s.file, next); err != nil {
			s.device.refreshWarning = fmt.Sprintf("Saved to memory. Live update skipped or unverified: %v", err)
		}
		if preview != nil && s.device.preview == preview {
			preview.original = next.UserPatch[preview.memory-1]
		}
	}
	s.file = next
	return nil
}

func (s *session) loadUserIRs(ctx context.Context) error {
	if s.device == nil || s.file.ImpulseResponseData != nil {
		return nil
	}
	slots, err := s.device.port.ReadUserIRs(ctx)
	if err != nil {
		return fmt.Errorf("read user IRs: %w", err)
	}
	if len(slots) != len(s.irMetadata) {
		return fmt.Errorf("the user IR slot count changed. Reload the IR-200 before continuing")
	}
	for index, slot := range slots {
		if irMetadata(slot) != s.irMetadata[index] {
			return fmt.Errorf("user IR slot %d changed. Reload the IR-200 before continuing", index+1)
		}
	}
	s.file.ImpulseResponseData = slots
	return nil
}

func (d *deviceSession) restore(ctx context.Context, file *backup.File) error {
	if err := d.port.RestoreBackup(ctx, file); err != nil {
		return d.writeFailure(err)
	}
	return nil
}

func (d *deviceSession) writeFailure(err error) error {
	d.needsReload = true
	return fmt.Errorf("IR-200 write failed: %w. Reload the IR-200 to check which changes were applied", err)
}
