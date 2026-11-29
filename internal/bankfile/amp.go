package bankfile

import "github.com/Dava96/bir-200-core/amp"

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

func (a *AmpSettings) Block() (*amp.Block, error) {
	if a == nil {
		return nil, nil
	}
	var block amp.Block
	if err := a.apply(&block); err != nil {
		return nil, err
	}
	return &block, nil
}
