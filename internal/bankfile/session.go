package bankfile

import (
	"errors"
	"fmt"
	"maps"
	"path/filepath"
	"slices"
	"strings"

	"github.com/Dava96/bir-200-core/amp"
	"github.com/Dava96/bir-200-core/backup"
	"github.com/Dava96/bir-200-core/cabinet"
)

type session struct {
	path         string
	recoveryPath string
	file         *backup.File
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
	Failure        string         `json:"failure"`
	Patches        []PatchRow     `json:"patches"`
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
	return &Summary{
		Signal:         signalOptions(),
		DeviceSettings: readDeviceSettings(s.file.System),
		Name:           filepath.Base(s.path),
		Path:           s.path,
		ReadOnly:       s.readOnly,
		Patches:        s.patchRows(),
		PatchNames:     patchNames,
		CabOptions:     cabinetOptions(s.file),
		AmpModels:      ampModels,
		GainModes:      gainModes,
		GainMax:        amp.MaxGain,
		AmpLevelMax:    amp.MaxLevel,
		CabLevelMax:    cabinet.MaxLevel,
	}
}

func (s *session) save(edits []PatchEdit, order []int, device DeviceSettingsEdit) error {
	hasDeviceEdits := len(device.Values) != 0 || device.EQ != nil
	if len(edits) == 0 && len(order) == 0 && !hasDeviceEdits {
		return nil
	}
	next := *s.file
	next.UserPatch = slices.Clone(s.file.UserPatch)
	if hasDeviceEdits {
		next.System = maps.Clone(s.file.System)
		for key, fields := range next.System {
			next.System[key] = slices.Clone(fields)
		}
		if err := device.apply(next.System); err != nil {
			return fmt.Errorf("device settings: %w", err)
		}
	}
	for _, edit := range edits {
		if err := edit.apply(&next); err != nil {
			return fmt.Errorf("memory %03d: %w", edit.Memory, err)
		}
	}
	if len(order) != 0 {
		if len(order) != len(next.UserPatch) {
			return fmt.Errorf("patch order must include every memory")
		}
		seen := make([]bool, len(order))
		reordered := slices.Clone(next.UserPatch)
		for slot, memory := range order {
			if memory < 1 || memory > len(order) || seen[memory-1] {
				return fmt.Errorf("invalid or repeated memory %d in patch order", memory)
			}
			seen[memory-1] = true
			reordered[slot] = next.UserPatch[memory-1]
		}
		next.UserPatch = reordered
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

	s.file = &next
	s.contents = result.Contents
	return nil
}
