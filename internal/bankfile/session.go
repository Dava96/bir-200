package bankfile

import (
	"errors"
	"fmt"
	"path/filepath"
	"slices"
	"strings"

	"github.com/Dava96/bir-200-core/amp"
	"github.com/Dava96/bir-200-core/backup"
	"github.com/Dava96/bir-200-core/cabinet"
	"github.com/Dava96/bir-200-core/ir"
	"github.com/Dava96/bir-200-core/pedal"
	"github.com/Dava96/bir-200-core/system"
)

type session struct {
	device       *deviceSession
	irMetadata   []pedal.UserIRMetadata
	path         string
	recoveryPath string
	file         *backup.File
	patchSet     *backup.PatchSet
	contents     []byte
	readOnly     bool
}

type PatchRow struct {
	Memory int    `json:"memory"`
	Name   string `json:"name"`
}

type SaveResult struct {
	DeviceSettings DeviceSettings `json:"deviceSettings"`
	RecoveryPath   string         `json:"recoveryPath"`
	Warning        string         `json:"warning"`
	Failure        string         `json:"failure"`
	Patches        []PatchRow     `json:"patches"`
	CabOptions     []CabOption    `json:"cabOptions"`
	UserIRSlots    []UserIRSlot   `json:"userIRSlots"`
}

type UserIRSlot struct {
	Name        string `json:"name"`
	Filename    string `json:"filename"`
	MemoryCount int    `json:"memoryCount"`
}

func (s *session) patchRows() []PatchRow {
	patches := make([]PatchRow, 0, len(s.file.UserPatch))
	for i := range s.file.UserPatch {
		memory := i + 1
		name := ""
		if patch, err := s.file.Patch(memory); err == nil {
			name, _ = patch.Name()
		}
		patches = append(patches, PatchRow{Memory: memory, Name: name})
	}
	return patches
}

func (s *session) summary() *Summary {
	name := filepath.Base(s.path)
	var selected int
	if s.device != nil {
		name = "IR-200 via USB"
		selected, _ = s.file.System.Value(system.SelectedMemory)
	}
	return &Summary{
		Signal:         signalOptions(),
		DeviceSettings: s.deviceSettings(),
		Name:           name,
		Path:           s.path,
		Connected:      s.device != nil,
		ReadOnly:       s.readOnly,
		SelectedMemory: selected,
		Patches:        s.patchRows(),
		PatchNames:     patchNames,
		CabOptions:     s.cabOptions(),
		UserIRSlots:    s.userIRSlots(),
		AmpModels:      ampModels,
		GainModes:      gainModes,
		GainMax:        amp.MaxGain,
		AmpLevelMax:    amp.MaxLevel,
		CabLevelMax:    cabinet.MaxLevel,
	}
}

func irMetadata(slot ir.Slot) pedal.UserIRMetadata {
	if slot == nil {
		return pedal.UserIRMetadata{}
	}
	name, _ := slot.Name()
	filename, _ := slot.Filename()
	return pedal.UserIRMetadata{Name: name, Filename: filename}
}

func (s *session) editorIRMetadata() []pedal.UserIRMetadata {
	if s.file.ImpulseResponseData == nil {
		return s.irMetadata
	}
	info := make([]pedal.UserIRMetadata, len(s.file.ImpulseResponseData))
	for index, slot := range s.file.ImpulseResponseData {
		info[index] = irMetadata(slot)
	}
	return info
}

func (s *session) userIRSlots() []UserIRSlot {
	if s.device == nil {
		return nil
	}
	metadata := s.editorIRMetadata()
	slots := make([]UserIRSlot, len(metadata))
	for index, slot := range metadata {
		if slot.Filename == "" {
			continue
		}
		slots[index].Name = slot.Name
		slots[index].Filename = slot.Filename
		if slots[index].Name == "" {
			slots[index].Name = "Unnamed IR"
		}
	}
	for index := range s.file.UserPatch {
		patch, err := s.file.Patch(index + 1)
		if err != nil {
			continue
		}
		active, err := patch.Cabinet().ActiveUserIRSlots()
		if err == nil {
			if active[0] > 0 && active[0] <= len(slots) {
				slots[active[0]-1].MemoryCount++
			}
			if active[1] > 0 && active[1] <= len(slots) && active[1] != active[0] {
				slots[active[1]-1].MemoryCount++
			}
		}
	}
	return slots
}

func (s *session) deviceSettings() DeviceSettings {
	view := readDeviceSettings(s.file.System)
	view.MIDIMap = readMIDIMap(s.file.MIDI)
	return view
}

func applyEdits(file *backup.File, edits []PatchEdit, order []int, device DeviceSettingsEdit) (*backup.File, error) {
	hasSystemEdits := len(device.Values) != 0 || device.EQ != nil
	next := *file
	next.UserPatch = slices.Clone(file.UserPatch)
	if hasSystemEdits {
		next.System = file.System.Clone()
		if err := device.apply(next.System); err != nil {
			return nil, fmt.Errorf("device settings: %w", err)
		}
	}
	if len(device.MIDIMap) != 0 {
		next.MIDI = file.MIDI.Clone()
		for program, destination := range device.MIDIMap {
			if err := next.MIDI.SetDestination(program, destination); err != nil {
				return nil, fmt.Errorf("MIDI PC %d: %w", program, err)
			}
		}
	}
	for _, edit := range edits {
		if err := edit.apply(&next); err != nil {
			return nil, fmt.Errorf("memory %03d: %w", edit.Memory, err)
		}
	}
	if len(order) != 0 {
		if len(order) != len(next.UserPatch) {
			return nil, fmt.Errorf("patch order must include every memory")
		}
		seen := make([]bool, len(order))
		reordered := slices.Clone(next.UserPatch)
		for slot, memory := range order {
			if memory < 1 || memory > len(order) || seen[memory-1] {
				return nil, fmt.Errorf("invalid or repeated memory %d in patch order", memory)
			}
			seen[memory-1] = true
			reordered[slot] = next.UserPatch[memory-1]
		}
		next.UserPatch = reordered
	}
	return &next, nil
}

func (s *session) save(edits []PatchEdit, order []int, device DeviceSettingsEdit) error {
	if len(edits) == 0 && len(order) == 0 && len(device.Values) == 0 && device.EQ == nil && len(device.MIDIMap) == 0 {
		return nil
	}
	if s.device != nil {
		return s.saveDevice(edits, order, device)
	}
	next, err := applyEdits(s.file, edits, order, device)
	if err != nil {
		return err
	}
	var recovery *backup.RecoveryCopy
	if s.recoveryPath == "" {
		stem := strings.TrimSuffix(filepath.Base(s.path), filepath.Ext(s.path))
		recovery = &backup.RecoveryCopy{
			Directory: filepath.Dir(s.path),
			Pattern:   stem + ".recovery-*.alb",
		}
	}
	result, err := next.ReplaceFile(s.path, s.contents, recovery)
	if result.RecoveryPath != "" {
		s.recoveryPath = result.RecoveryPath
	}
	if errors.Is(err, backup.ErrBackupChanged) {
		return fmt.Errorf("the backup changed on disk. Reopen it before saving")
	}
	if err != nil {
		return err
	}

	s.file = next
	s.contents = result.Contents
	return nil
}
