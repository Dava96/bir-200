package bankfile

import (
	"fmt"

	"github.com/Dava96/bir-200-core/backup"
	"github.com/Dava96/bir-200-core/bank"
)

type PatchView struct {
	Amp          *AmpSettings      `json:"amp"`
	Cab          *CabSettings      `json:"cab"`
	Noise        *NoiseSettings    `json:"noise"`
	Loop         *LoopSettings     `json:"loop"`
	EQ           *EQSettings       `json:"eq"`
	Ambience     *AmbienceSettings `json:"ambience"`
	AmpError     string            `json:"ampError"`
	CabError     string            `json:"cabError"`
	SignalErrors map[string]string `json:"signalErrors"`
}

type PatchEdit struct {
	Memory   int               `json:"memory"`
	Amp      *AmpSettings      `json:"amp"`
	Cab      *CabSettings      `json:"cab"`
	Noise    *NoiseSettings    `json:"noise"`
	Loop     *LoopSettings     `json:"loop"`
	EQ       *EQSettings       `json:"eq"`
	Ambience *AmbienceSettings `json:"ambience"`
}

func readPatch(patch *bank.Patch) *PatchView {
	view := &PatchView{SignalErrors: make(map[string]string)}
	var err error
	view.Amp, err = readAmp(patch.Amp())
	if err != nil {
		view.AmpError = err.Error()
	}
	view.Cab, err = readCab(patch.Cabinet())
	if err != nil {
		view.CabError = err.Error()
	}
	view.Noise, err = readNoise(patch.NoiseSuppressor())
	if err != nil {
		view.SignalErrors["noise"] = err.Error()
	}
	view.Loop, err = readLoop(patch.SendReturn())
	if err != nil {
		view.SignalErrors["loop"] = err.Error()
	}
	view.EQ, err = readEQ(patch.EQ())
	if err != nil {
		view.SignalErrors["eq"] = err.Error()
	}
	view.Ambience, err = readAmbience(patch.Ambience())
	if err != nil {
		view.SignalErrors["ambience"] = err.Error()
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
	if edit.Noise != nil {
		if err := edit.Noise.apply(patch.NoiseSuppressor()); err != nil {
			return fmt.Errorf("noise suppressor: %w", err)
		}
	}
	if edit.Loop != nil {
		if err := edit.Loop.apply(patch.SendReturn()); err != nil {
			return fmt.Errorf("send/return: %w", err)
		}
	}
	if edit.EQ != nil {
		if err := edit.EQ.apply(patch.EQ()); err != nil {
			return fmt.Errorf("equalizer: %w", err)
		}
	}
	if edit.Ambience != nil {
		if err := edit.Ambience.apply(patch.Ambience()); err != nil {
			return fmt.Errorf("ambience: %w", err)
		}
	}
	return file.SetPatch(edit.Memory, patch)
}
