package bankfile

import (
	"context"
	"errors"
	"fmt"
	"reflect"
	"slices"
	"time"

	"github.com/Dava96/bir-200-core/backup"
	"github.com/Dava96/bir-200-core/bank"
)

const livePreviewTimeout = 3 * time.Second

type livePreview struct {
	original bank.EncodedBlocks
	applied  bank.EncodedBlocks
	attempt  bank.EncodedBlocks
	memory   int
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
		if device.preview != nil && device.preview.memory == edit.Memory {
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
		return fmt.Sprintf("Select memory %03d on the pedal to hear edits.", edit.Memory), nil
	}
	index := memory - 1
	if index < 0 || index >= len(s.file.UserPatch) {
		return "", fmt.Errorf("memory %03d is outside the loaded patches", memory)
	}
	original := s.file.UserPatch[index]
	if !device.preview.matches(active) && !reflect.DeepEqual(active, original) {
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
		device.preview = &livePreview{memory: memory, original: original, applied: active, attempt: target}
		if err := device.setLivePatch(ctx, memory, active, data.patch); err != nil {
			return "", err
		}
	}
	if reflect.DeepEqual(original, target) {
		device.preview = nil
	} else {
		device.preview = &livePreview{memory: memory, original: original, applied: target}
	}
	return "", nil
}

func (p *livePreview) matches(active bank.EncodedBlocks) bool {
	if p == nil || len(active) != len(p.applied) {
		return false
	}
	for key, block := range active {
		if !slices.Equal(block, p.applied[key]) && !slices.Equal(block, p.attempt[key]) {
			return false
		}
	}
	return true
}

func (d *deviceSession) readLiveBlocks(ctx context.Context) (int, bank.EncodedBlocks, error) {
	memory, patch, err := d.port.ReadLive(ctx)
	if err != nil && ctx.Err() == nil {
		var retryErr error
		memory, patch, retryErr = d.port.ReadLive(ctx)
		if retryErr == nil {
			err = nil
		} else {
			err = errors.Join(err, retryErr)
		}
	}
	if err != nil {
		return 0, nil, err
	}
	if d.preview != nil && d.preview.memory != memory {
		d.preview = nil
	}
	blocks, err := patch.Encode()
	return memory, blocks, err
}

func (d *deviceSession) setLivePatch(ctx context.Context, memory int, expected bank.EncodedBlocks, target *bank.Patch) error {
	return d.port.EditLive(ctx, memory, func(patch *bank.Patch) error {
		active, err := patch.Encode()
		if err != nil {
			return err
		}
		if !reflect.DeepEqual(active, expected) {
			return fmt.Errorf("memory %03d changed on the pedal during live preview", memory)
		}
		*patch = *target
		return nil
	})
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
	if d.preview.matches(active) && !reflect.DeepEqual(active, d.preview.original) {
		original, err := bank.DecodePatch(d.preview.original)
		if err != nil {
			return err
		}
		if err := d.setLivePatch(ctx, memory, active, original); err != nil {
			return fmt.Errorf("discard live preview: %w", err)
		}
	}
	d.preview = nil
	return nil
}

func (d *deviceSession) activateWrittenMemory(ctx context.Context, previous, written *backup.File) error {
	if reflect.DeepEqual(previous.UserPatch, written.UserPatch) {
		return nil
	}
	memory, active, err := d.readLiveBlocks(ctx)
	if err != nil {
		return err
	}
	index := memory - 1
	if index < 0 || index >= len(previous.UserPatch) || index >= len(written.UserPatch) {
		return fmt.Errorf("memory %03d is outside the loaded patches", memory)
	}
	if reflect.DeepEqual(previous.UserPatch[index], written.UserPatch[index]) {
		return nil
	}
	if !reflect.DeepEqual(active, written.UserPatch[index]) {
		if !d.preview.matches(active) && !reflect.DeepEqual(active, previous.UserPatch[index]) {
			d.preview = nil
			return fmt.Errorf("memory %03d has unsaved front-panel edits", memory)
		}
		patch, err := written.Patch(memory)
		if err != nil {
			return err
		}
		if err := d.setLivePatch(ctx, memory, active, patch); err != nil {
			return err
		}
	}
	d.preview = nil
	return nil
}
