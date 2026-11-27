package bankfile

import (
	"fmt"

	"github.com/Dava96/bir-200-core/backup"
	"github.com/Dava96/bir-200-core/bank"
)

type PatchView struct {
	Amp      *AmpSettings `json:"amp"`
	Cab      *CabSettings `json:"cab"`
	AmpError string       `json:"ampError"`
	CabError string       `json:"cabError"`
}

type PatchEdit struct {
	Memory int          `json:"memory"`
	Amp    *AmpSettings `json:"amp"`
	Cab    *CabSettings `json:"cab"`
}

func readPatch(patch *bank.Patch) *PatchView {
	view := &PatchView{}
	var err error
	view.Amp, err = readAmp(patch.Amp())
	if err != nil {
		view.AmpError = err.Error()
	}
	view.Cab, err = readCab(patch.Cabinet())
	if err != nil {
		view.CabError = err.Error()
	}
	return view
}

func (edit PatchEdit) apply(file *backup.File) error {
	patch, err := file.Patch(edit.Memory)
	if err != nil {
		return err
	}
	if edit.Amp != nil {
		if err := edit.Amp.apply(patch.Amp()); err != nil {
			return fmt.Errorf("amplifier: %w", err)
		}
	}
	if edit.Cab != nil {
		if err := edit.Cab.apply(patch.Cabinet()); err != nil {
			return fmt.Errorf("cabinet: %w", err)
		}
	}
	return file.SetPatch(edit.Memory, patch)
}
