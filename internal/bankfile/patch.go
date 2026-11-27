package bankfile

import (
	"fmt"

	"github.com/Dava96/bir-200-core/amp"
	"github.com/Dava96/bir-200-core/backup"
	"github.com/Dava96/bir-200-core/bank"
	"github.com/Dava96/bir-200-core/cabinet"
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

type AmpSettings struct {
	Model     int  `json:"model"`
	Gain      int  `json:"gain"`
	Level     int  `json:"level"`
	Bass      int  `json:"bass"`
	Middle    int  `json:"middle"`
	Treble    int  `json:"treble"`
	GainMode  int  `json:"gainMode"`
	Solo      bool `json:"solo"`
	SoloLevel int  `json:"soloLevel"`
}

type AmpOption struct {
	Value amp.Model `json:"value"`
	Label string    `json:"label"`
}

type GainModeOption struct {
	Value amp.GainSetting `json:"value"`
	Label string          `json:"label"`
}

var gainModes = []GainModeOption{
	{amp.GainLow, "Low"}, {amp.GainMiddle, "Middle"}, {amp.GainHigh, "High"},
}

var ampModels = []AmpOption{
	{amp.Thru, "Thru"}, {amp.Natural, "Natural"}, {amp.JC120, "JC-120"},
	{amp.TwinCombo, "Twin Combo"}, {amp.DiamondAmp, "Diamond Amp"},
	{amp.TweedCombo, "Tweed Combo"}, {amp.XHiGain, "X-Hi Gain"},
	{amp.BritishStack, "British Stack"}, {amp.BgrUbMetal, "BGR UB Metal"},
	{amp.NaturalBass, "Natural Bass"}, {amp.XDriveBass, "X-Drive Bass"},
	{amp.ConcertBass, "Concert Bass"},
}

func (a *AmpSettings) fields() []struct {
	parameter amp.Parameter
	value     *int
} {
	return []struct {
		parameter amp.Parameter
		value     *int
	}{
		{amp.ModelType, &a.Model}, {amp.Gain, &a.Gain}, {amp.Level, &a.Level},
		{amp.Bass, &a.Bass}, {amp.Middle, &a.Middle}, {amp.Treble, &a.Treble},
		{amp.GainSwitch, &a.GainMode}, {amp.SoloLevel, &a.SoloLevel},
	}
}

func readAmp(block *amp.Block) (*AmpSettings, error) {
	var settings AmpSettings
	for _, field := range settings.fields() {
		value, err := block.Value(field.parameter)
		if err != nil {
			return nil, err
		}
		*field.value = value
	}
	solo, err := block.SoloEnabled()
	if err != nil {
		return nil, err
	}
	settings.Solo = solo
	return &settings, nil
}

func (a *AmpSettings) apply(block *amp.Block) error {
	for _, field := range a.fields() {
		if err := block.Set(field.parameter, *field.value); err != nil {
			return err
		}
	}
	return block.SetSoloEnabled(a.Solo)
}

type CabSettings struct {
	A CabChannel `json:"a"`
	B CabChannel `json:"b"`
}

type CabChannel struct {
	Selection cabinet.Selection `json:"selection"`
	MicLevel  int               `json:"micLevel"`
	DirectMix int               `json:"directMix"`
}

type CabOption struct {
	Value    cabinet.Selection `json:"value"`
	Label    string            `json:"label"`
	Group    string            `json:"group"`
	Filename string            `json:"filename"`
}

func readCab(block *cabinet.Block) (*CabSettings, error) {
	a, err := readCabChannel(block, cabinet.A)
	if err != nil {
		return nil, err
	}
	b, err := readCabChannel(block, cabinet.B)
	if err != nil {
		return nil, err
	}
	return &CabSettings{A: a, B: b}, nil
}

func readCabChannel(block *cabinet.Block, channel cabinet.Channel) (CabChannel, error) {
	selection, err := block.Selection(channel)
	if err != nil {
		return CabChannel{}, err
	}
	micLevel, err := block.MicLevel(channel)
	if err != nil {
		return CabChannel{}, err
	}
	directMix, err := block.DirectMix(channel)
	if err != nil {
		return CabChannel{}, err
	}
	return CabChannel{Selection: selection, MicLevel: int(micLevel), DirectMix: int(directMix)}, nil
}

func (c CabSettings) apply(block *cabinet.Block) error {
	if err := c.A.apply(block, cabinet.A); err != nil {
		return err
	}
	return c.B.apply(block, cabinet.B)
}

func (c CabChannel) apply(block *cabinet.Block, channel cabinet.Channel) error {
	if err := block.SetSelection(channel, c.Selection); err != nil {
		return err
	}
	if err := block.SetMicLevel(channel, c.MicLevel); err != nil {
		return err
	}
	return block.SetDirectMix(channel, c.DirectMix)
}

func cabinetOptions(file *backup.File) []CabOption {
	options := []CabOption{{Value: cabinet.Thru, Label: cabinet.Thru.String(), Group: "Factory"}}
	for value := cabinet.FirstFactory; value <= cabinet.LastFactory; value++ {
		options = append(options, CabOption{Value: value, Label: value.String(), Group: "Factory"})
	}
	for i, slot := range file.ImpulseResponseData {
		if slot == nil {
			continue
		}
		value, err := cabinet.UserImpulseResponse(i + 1)
		if err != nil {
			break
		}
		label := value.String()
		if name, err := slot.Name(); err == nil && name != "" {
			label += " · " + name
		}
		filename, _ := slot.Filename()
		options = append(options, CabOption{Value: value, Label: label, Group: "User IRs", Filename: filename})
	}
	return options
}
