package bankfile

import (
	"fmt"
	"strings"

	"github.com/Dava96/bir-200-core/backup"
	"github.com/Dava96/bir-200-core/bank"
)

type PatchNameLimits struct {
	MaxLength  int    `json:"maxLength"`
	Characters string `json:"characters"`
}

var patchNames = patchNameLimits()

func patchNameLimits() PatchNameLimits {
	const asciiSize = 128
	var patch bank.Patch
	var characters strings.Builder
	for value := range asciiSize {
		character := string(rune(value))
		if patch.SetName(character) == nil {
			characters.WriteString(character)
		}
	}
	return PatchNameLimits{MaxLength: bank.NameSize, Characters: characters.String()}
}

type PatchView struct {
	Controls     map[string]int    `json:"controls"`
	Name         string            `json:"name"`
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
	Controls    map[string]int    `json:"controls"`
	Memory      int               `json:"memory"`
	Name        *string           `json:"name"`
	Amp         *AmpSettings      `json:"amp"`
	Cab         *CabSettings      `json:"cab"`
	Noise       *NoiseSettings    `json:"noise"`
	Loop        *LoopSettings     `json:"loop"`
	EQ          *EQSettings       `json:"eq"`
	Ambience    *AmbienceSettings `json:"ambience"`
	Replacement string            `json:"replacement,omitempty"`
}

func readPatch(patch *bank.Patch) *PatchView {
	view := &PatchView{SignalErrors: make(map[string]string)}
	view.Name, _ = patch.Name()
	view.Controls = readPatchControls(patch)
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
	data, err := edit.patch(file)
	if err != nil {
		return err
	}
	if data.bundle != nil {
		if err := file.ApplyPatchBundleIRs(data.bundle); err != nil {
			return err
		}
	}
	return file.SetPatch(edit.Memory, data.patch)
}

func (edit PatchEdit) patch(file *backup.File) (sharedPatchData, error) {
	var data sharedPatchData
	var err error
	if edit.Replacement == "" {
		data.patch, err = file.Patch(edit.Memory)
	} else {
		data, err = decodeSharedPatch(edit.Replacement)
	}
	if err != nil {
		return sharedPatchData{}, err
	}
	return data, edit.applySettings(data.patch)
}

func (edit PatchEdit) applySettings(patch *bank.Patch) error {
	if edit.Name != nil {
		if err := patch.SetName(*edit.Name); err != nil {
			return fmt.Errorf("patch name: %w", err)
		}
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
	if len(edit.Controls) != 0 {
		if err := applyPatchControls(patch, edit.Controls); err != nil {
			return fmt.Errorf("memory controls: %w", err)
		}
	}
	return nil
}
