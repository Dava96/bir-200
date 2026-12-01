package bankfile

import (
	"context"
	"errors"
	"fmt"
	"reflect"
	"time"

	"github.com/Dava96/bir-200-core/backup"
	"github.com/Dava96/bir-200-core/bank"
	"github.com/Dava96/bir-200-core/pedal"
)

const livePreviewTimeout = 3 * time.Second

type livePreview struct {
	original bank.EncodedBlocks
	change   pedal.LivePatchChange
}

func (s *Service) PreviewPatch(ctx context.Context, edit PatchEdit) (string, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.current == nil || s.current.device == nil {
		return "", fmt.Errorf("connect the IR-200 first")
	}
	ctx, cancel := context.WithTimeout(ctx, livePreviewTimeout)
	defer cancel()
	return s.current.previewPatch(ctx, edit)
}

func (s *session) previewPatch(ctx context.Context, edit PatchEdit) (string, error) {
	device := s.device
	if device.needsReload {
		return "Reload the IR-200 to resume live preview.", nil
	}
	if edit.Replacement != "" {
		if device.preview != nil && device.preview.change.Memory == edit.Memory {
			if err := device.discardPreview(); err != nil {
				return "", err
			}
		}
		return "Replacement patches take effect when written to the IR-200.", nil
	}
	memory, active, err := device.readLiveBlocks(ctx)
	if err != nil {
		return "", err
	}
	if memory != edit.Memory {
		return fmt.Sprintf("Select memory %03d on the pedal and make an edit to hear this draft.", edit.Memory), nil
	}
	index := memory - 1
	if index < 0 || index >= len(s.file.UserPatch) {
		return "", fmt.Errorf("memory %03d is outside the loaded patches", memory)
	}
	original := s.file.UserPatch[index]
	previous := device.preview
	if (previous == nil || !previous.change.Matches(memory, active)) && !reflect.DeepEqual(active, original) {
		return "Live preview paused because the pedal has unsaved front-panel edits.", nil
	}
	data, err := edit.patch(s.file)
	if err != nil {
		return "", err
	}
	target, err := data.patch.Encode()
	if err != nil {
		return "", err
	}
	if !reflect.DeepEqual(active, target) {
		device.preview = &livePreview{
			original: original,
			change:   pedal.LivePatchChange{Memory: memory, Before: active, Attempted: target},
		}
		if err := device.port.ReplaceLive(ctx, memory, active, target); err != nil {
			if errors.Is(err, pedal.ErrLivePatchChanged) {
				device.preview = previous
				return "Live preview paused because the pedal has unsaved front-panel edits.", nil
			}
			return "", err
		}
	}
	if reflect.DeepEqual(original, target) {
		device.preview = nil
	} else {
		device.preview = &livePreview{
			original: original,
			change:   pedal.LivePatchChange{Memory: memory, Before: target},
		}
	}
	return "", nil
}

func (d *deviceSession) readLiveBlocks(ctx context.Context) (int, bank.EncodedBlocks, error) {
	memory, patch, err := d.port.ReadLive(ctx)
	if err != nil && ctx.Err() == nil {
		memory, patch, err = d.port.ReadLive(ctx)
	}
	if err != nil {
		return 0, nil, err
	}
	if d.preview != nil && d.preview.change.Memory != memory {
		d.preview = nil
	}
	blocks, err := patch.Encode()
	return memory, blocks, err
}

func (d *deviceSession) discardPreview() error {
	if d.preview == nil {
		return nil
	}
	ctx, cancel := context.WithTimeout(context.Background(), livePreviewTimeout)
	defer cancel()
	memory, active, err := d.readLiveBlocks(ctx)
	if err != nil {
		return fmt.Errorf("discard live preview: %w", err)
	}
	if d.preview != nil && d.preview.change.Matches(memory, active) && !reflect.DeepEqual(active, d.preview.original) {
		d.preview.change = pedal.LivePatchChange{Memory: memory, Before: active, Attempted: d.preview.original}
		err := d.port.ReplaceLive(ctx, memory, active, d.preview.original)
		if err != nil && !errors.Is(err, pedal.ErrLivePatchChanged) {
			return fmt.Errorf("discard live preview: %w", err)
		}
	}
	d.preview = nil
	return nil
}

func (d *deviceSession) activateWrittenMemory(ctx context.Context, previous, written *backup.File) {
	preview := d.preview
	var change *pedal.LivePatchChange
	if preview != nil {
		change = &preview.change
	}
	memory, err := d.port.UpdateLiveAfterWrite(ctx, previous.UserPatch, written.UserPatch, change)
	switch {
	case errors.Is(err, pedal.ErrLivePatchChanged):
		d.refreshWarning = fmt.Sprintf("Saved to memory. Memory %03d has unsaved front-panel edits.", memory)
	case err != nil:
		d.refreshWarning = fmt.Sprintf("Saved to memory. Live update could not be verified: %v", err)
	}
	if preview == nil {
		return
	}
	index := preview.change.Memory - 1
	if (memory != 0 && memory != preview.change.Memory) || errors.Is(err, pedal.ErrLivePatchChanged) ||
		(err == nil && !reflect.DeepEqual(previous.UserPatch[index], written.UserPatch[index])) {
		d.preview = nil
		return
	}
	preview.original = written.UserPatch[index]
}
