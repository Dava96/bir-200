package bankfile

import (
	"encoding/json"
	jsonv2 "encoding/json/v2"
	"errors"
	"fmt"
	"strings"

	"github.com/Dava96/bir-200-core/bank"
	"github.com/Dava96/bir-200-core/cabinet"
)

const sharedPatchPrefix = "BIR-200 Patch: "
const maxSharedPatchSize = 64 * 1024
const sharedPatchRetry = "Copy the patch again from the BIR-200 patch list, or ask the sender for a fresh copy."

type SharedPatch struct {
	Text       string     `json:"text"`
	View       *PatchView `json:"view"`
	UsesUserIR bool       `json:"usesUserIR"`
}

func newSharedPatch(patch *bank.Patch) (*SharedPatch, error) {
	record, err := patch.Encode()
	if err != nil {
		return nil, err
	}
	data, err := json.Marshal(record)
	if err != nil {
		return nil, err
	}
	view := readPatch(patch)
	name := view.Name
	if name == "" {
		name = "Unnamed patch"
	}
	text := sharedPatchPrefix + name + "\n" + string(data)
	if len(text) > maxSharedPatchSize {
		return nil, fmt.Errorf("the patch is too large to share")
	}
	cab := patch.Cabinet()
	a, _ := cab.Selection(cabinet.A)
	b, _ := cab.Selection(cabinet.B)
	usesUserIR := userIRSelection(a) || userIRSelection(b)
	return &SharedPatch{Text: text, View: view, UsesUserIR: usesUserIR}, nil
}

func userIRSelection(selection cabinet.Selection) bool {
	return selection >= cabinet.FirstUserImpulseResponse && selection <= cabinet.LastUserImpulseResponse
}

func decodeSharedPatch(text string) (*bank.Patch, error) {
	text = strings.TrimSpace(text)
	format, data, ok := strings.Cut(text, "\n")
	if !ok || !strings.HasPrefix(strings.TrimSpace(format), sharedPatchPrefix) || len(text) > maxSharedPatchSize {
		return nil, fmt.Errorf("BIR-200 couldn't find a complete patch on the clipboard. %s", sharedPatchRetry)
	}
	var record bank.EncodedBlocks
	if err := jsonv2.Unmarshal([]byte(data), &record); err != nil {
		return nil, fmt.Errorf("BIR-200 couldn't read the copied patch data. %s", sharedPatchRetry)
	}
	patch, err := bank.DecodeValidatedPatch(record)
	if input, ok := errors.AsType[*bank.InputSettingError](err); ok {
		return nil, fmt.Errorf("BIR-200 couldn't paste this patch. It uses input profile %d, but the IR-200 supports profiles %d to %d. %s",
			input.Value, bank.MinInputSetting, bank.MaxInputSetting, sharedPatchRetry)
	}
	if err != nil {
		return nil, fmt.Errorf("BIR-200 couldn't paste this patch because it contains missing or unsupported data. %s Details: %w", sharedPatchRetry, err)
	}
	return patch, nil
}

func (s *Service) SharePatch(edit PatchEdit) (*SharedPatch, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.current == nil {
		return nil, fmt.Errorf("open a backup first")
	}
	patch, err := edit.patch(s.current.file)
	if err != nil {
		return nil, err
	}
	if err := patch.Validate(); err != nil {
		return nil, fmt.Errorf("cannot share patch: %w", err)
	}
	return newSharedPatch(patch)
}

func (s *Service) ReadSharedPatch(text string) (*SharedPatch, error) {
	patch, err := decodeSharedPatch(text)
	if err != nil {
		return nil, err
	}
	return newSharedPatch(patch)
}

func (s *Service) FactoryPatch(memory int) (*SharedPatch, error) {
	patch, err := bank.FactoryPatch(memory)
	if err != nil {
		return nil, err
	}
	return newSharedPatch(patch)
}
