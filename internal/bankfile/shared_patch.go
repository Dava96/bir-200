package bankfile

import (
	"context"
	"encoding/json"
	jsonv2 "encoding/json/v2"
	"errors"
	"fmt"
	"strings"

	"github.com/Dava96/bir-200-core/backup"
	"github.com/Dava96/bir-200-core/bank"
	"github.com/Dava96/bir-200-core/ir"
)

const sharedPatchPrefix = "BIR-200 Patch: "
const sharedBundlePrefix = "BIR-200 Patch with User IRs: "
const maxSharedPatchSize = 64 * 1024
const sharedPatchRetry = "Copy the patch again from the BIR-200 patch list, or ask the sender for a fresh copy."

type SharedPatch struct {
	Text       string      `json:"text"`
	View       *PatchView  `json:"view"`
	UsesUserIR bool        `json:"usesUserIR"`
	IRs        []CabOption `json:"irs"`
	NewIRCount int         `json:"newIRCount"`
}

type sharedPatchData struct {
	patch  *bank.Patch
	bundle *backup.PatchBundle
}

type patchShareMode uint8

const (
	patchSettingsOnly patchShareMode = iota
	patchWithUserIRs
	patchDuplicate
)

func newSharedPatch(patch *bank.Patch, bundle *backup.PatchBundle) (*SharedPatch, error) {
	view := readPatch(patch)
	name := view.Name
	if name == "" {
		name = "Unnamed patch"
	}
	if bundle != nil {
		data, err := bundle.Encode()
		if err != nil {
			return nil, err
		}
		return &SharedPatch{Text: sharedBundlePrefix + name + "\n" + string(data), View: view, UsesUserIR: true}, nil
	}
	record, err := patch.Encode()
	if err != nil {
		return nil, err
	}
	data, err := json.Marshal(record)
	if err != nil {
		return nil, err
	}
	text := sharedPatchPrefix + name + "\n" + string(data)
	if len(text) > maxSharedPatchSize {
		return nil, fmt.Errorf("the patch is too large to share")
	}
	return &SharedPatch{Text: text, View: view, UsesUserIR: patchUsesUserIR(patch)}, nil
}

func patchUsesUserIR(patch *bank.Patch) bool {
	slots, err := patch.Cabinet().ActiveUserIRSlots()
	return err == nil && slots != [2]int{}
}

func decodeSharedPatch(text string) (sharedPatchData, error) {
	text = strings.TrimSpace(text)
	format, data, ok := strings.Cut(text, "\n")
	if ok && strings.HasPrefix(strings.TrimSpace(format), sharedBundlePrefix) {
		bundle, err := backup.DecodePatchBundle([]byte(data))
		if err != nil {
			return sharedPatchData{}, sharedPatchValidationError(err)
		}
		patch, err := bank.DecodePatch(bundle.Patch)
		return sharedPatchData{patch, bundle}, err
	}
	if !ok || !strings.HasPrefix(strings.TrimSpace(format), sharedPatchPrefix) || len(text) > maxSharedPatchSize {
		return sharedPatchData{}, fmt.Errorf("BIR-200 couldn't find a complete patch on the clipboard. %s", sharedPatchRetry)
	}
	var record bank.EncodedBlocks
	if err := jsonv2.Unmarshal([]byte(data), &record); err != nil {
		return sharedPatchData{}, fmt.Errorf("BIR-200 couldn't read the copied patch data. %s", sharedPatchRetry)
	}
	patch, err := bank.DecodeValidatedPatch(record)
	if err != nil {
		return sharedPatchData{}, sharedPatchValidationError(err)
	}
	return sharedPatchData{patch: patch}, nil
}

func sharedPatchValidationError(err error) error {
	if input, ok := errors.AsType[*bank.InputSettingError](err); ok {
		return fmt.Errorf("BIR-200 couldn't paste this patch. It uses input profile %d, but the IR-200 supports profiles %d to %d. %s",
			input.Value, bank.MinInputSetting, bank.MaxInputSetting, sharedPatchRetry)
	}
	return fmt.Errorf("BIR-200 couldn't paste this patch because it contains missing or unsupported data. %s Details: %w", sharedPatchRetry, err)
}

func (s *Service) SharePatch(edit PatchEdit) (*SharedPatch, error) {
	return s.sharePatch(edit, patchSettingsOnly)
}

func (s *Service) CopyWithUserIRsAvailable(edit PatchEdit) bool {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.current == nil {
		return false
	}
	if s.current.device == nil || s.current.file.ImpulseResponseData != nil {
		_, err := s.sharePatchLocked(edit, patchWithUserIRs)
		return err == nil
	}
	data, err := edit.patch(s.current.file)
	if err != nil || data.patch.Validate() != nil {
		return false
	}
	slots, err := data.patch.Cabinet().ActiveUserIRSlots()
	if err != nil || slots == [2]int{} {
		return false
	}
	for _, slot := range slots {
		if slot != 0 && s.current.irMetadata[slot-1].Filename == "" && data.bundle == nil {
			return false
		}
	}
	return true
}

func (s *Service) SharePatchWithUserIRs(edit PatchEdit) (*SharedPatch, error) {
	return s.sharePatch(edit, patchWithUserIRs)
}

func (s *Service) DuplicatePatch(edit PatchEdit) (*SharedPatch, error) {
	return s.sharePatch(edit, patchDuplicate)
}

func (s *Service) sharePatch(edit PatchEdit, mode patchShareMode) (*SharedPatch, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.sharePatchLocked(edit, mode)
}

func (s *Service) sharePatchLocked(edit PatchEdit, mode patchShareMode) (*SharedPatch, error) {
	if s.current == nil {
		return nil, fmt.Errorf("open a backup first")
	}
	data, err := edit.patch(s.current.file)
	if err != nil {
		return nil, err
	}
	if err := data.patch.Validate(); err != nil {
		return nil, fmt.Errorf("cannot share patch: %w", err)
	}
	if mode == patchSettingsOnly || (mode == patchDuplicate && (data.bundle == nil || !patchUsesUserIR(data.patch))) {
		return newSharedPatch(data.patch, nil)
	}
	ctx, cancel := context.WithTimeout(context.Background(), deviceTimeout)
	defer cancel()
	if data.bundle != nil {
		if err := s.current.loadUserIRs(ctx); err != nil {
			return nil, err
		}
	}
	file := *s.current.file
	if s.current.device != nil && data.bundle == nil {
		if err := s.current.readPatchIRs(ctx, &file, data.patch); err != nil {
			return nil, err
		}
	}
	if data.bundle != nil {
		if err := file.ApplyPatchBundleIRs(data.bundle); err != nil {
			return nil, err
		}
	}
	bundle, err := file.BundlePatch(data.patch)
	if err != nil {
		return nil, fmt.Errorf("BIR-200 couldn't include the user IRs: %w", err)
	}
	shared, err := newSharedPatch(data.patch, bundle)
	if err != nil {
		return nil, err
	}
	if mode == patchDuplicate {
		shared.IRs = bundledIROptions(&file, bundle)
	}
	return shared, nil
}

func (s *session) readPatchIRs(ctx context.Context, file *backup.File, patch *bank.Patch) error {
	active, err := patch.Cabinet().ActiveUserIRSlots()
	if err != nil {
		return err
	}
	metadata := s.editorIRMetadata()
	file.ImpulseResponseData = make([]ir.Slot, len(metadata))
	for _, slot := range active {
		if slot == 0 || file.ImpulseResponseData[slot-1] != nil {
			continue
		}
		data, err := s.device.port.ReadUserIR(ctx, slot)
		if err != nil {
			return fmt.Errorf("read user IR slot %d: %w", slot, err)
		}
		if irMetadata(data) != metadata[slot-1] {
			return fmt.Errorf("user IR slot %d changed. Reload the IR-200 before continuing", slot)
		}
		file.ImpulseResponseData[slot-1] = data
	}
	return nil
}

func (s *Service) ReadSharedPatch(text string, pending []PatchEdit) (*SharedPatch, error) {
	data, err := decodeSharedPatch(text)
	if err != nil {
		return nil, err
	}
	if data.bundle == nil {
		return newSharedPatch(data.patch, nil)
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.current == nil {
		return nil, fmt.Errorf("open a backup first")
	}
	ctx, cancel := context.WithTimeout(context.Background(), deviceTimeout)
	defer cancel()
	if err := s.current.loadUserIRs(ctx); err != nil {
		return nil, err
	}
	file := *s.current.file
	if err := applyPendingPatchIRs(&file, pending); err != nil {
		return nil, err
	}
	bundle, added, err := file.PreparePatchBundle(data.bundle)
	if err != nil {
		return nil, fmt.Errorf("BIR-200 couldn't place the included user IRs: %w", err)
	}
	patch, err := bank.DecodePatch(bundle.Patch)
	if err != nil {
		return nil, err
	}
	shared, err := newSharedPatch(patch, bundle)
	if err != nil {
		return nil, err
	}
	if err := file.ApplyPatchBundleIRs(bundle); err != nil {
		return nil, err
	}
	shared.NewIRCount = len(added)
	shared.IRs = bundledIROptions(&file, bundle)
	return shared, nil
}

func applyPendingPatchIRs(file *backup.File, pending []PatchEdit) error {
	for _, edit := range pending {
		if !strings.HasPrefix(edit.Replacement, sharedBundlePrefix) {
			continue
		}
		staged, err := decodeSharedPatch(edit.Replacement)
		if err != nil {
			return err
		}
		if err := file.ApplyPatchBundleIRs(staged.bundle); err != nil {
			return err
		}
	}
	return nil
}

func bundledIROptions(file *backup.File, bundle *backup.PatchBundle) []CabOption {
	options := make([]CabOption, 0, len(bundle.UserIRs))
	for _, entry := range bundle.UserIRs {
		options = append(options, userIROption(file, entry.Slot))
	}
	return options
}

func (s *Service) FactoryPatch(memory int) (*SharedPatch, error) {
	patch, err := bank.FactoryPatch(memory)
	if err != nil {
		return nil, err
	}
	return newSharedPatch(patch, nil)
}
