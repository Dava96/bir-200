package bankfile

import (
	"fmt"
	"time"

	"github.com/Dava96/bir-200-core/ambience"
	"github.com/Dava96/bir-200-core/cabinet"
	"github.com/Dava96/bir-200-core/eq"
	"github.com/Dava96/bir-200-core/noisesuppressor"
	"github.com/Dava96/bir-200-core/sendreturn"
	"github.com/Dava96/bir-200-core/signalchain"
)

type SignalOptions struct {
	Routing        []RoutingOption `json:"routing"`
	EQGainMin      int             `json:"eqGainMin"`
	EQGainMax      int             `json:"eqGainMax"`
	NoiseMax       int             `json:"noiseMax"`
	LoopLevelMax   int             `json:"loopLevelMax"`
	LoopAdjustMax  int             `json:"loopAdjustMax"`
	CabAdjustMax   int             `json:"cabAdjustMax"`
	AmbienceMin    int             `json:"ambienceMin"`
	AmbienceMax    int             `json:"ambienceMax"`
	AmbienceStep   int             `json:"ambienceStep"`
	ToneMin        int             `json:"toneMin"`
	ToneMax        int             `json:"toneMax"`
	EffectLevelMax int             `json:"effectLevelMax"`
	EQFrequencies  []eq.Frequency  `json:"eqFrequencies"`
	EQQFactors     []eq.QFactor    `json:"eqQFactors"`
}

func signalOptions() SignalOptions {
	return SignalOptions{
		Routing: signalRouting, EQGainMin: eq.MinGainDB, EQGainMax: eq.MaxGainDB,
		NoiseMax: noisesuppressor.MaxValue, LoopLevelMax: sendreturn.MaxLevel,
		LoopAdjustMax: sendreturn.MaxAdjust, CabAdjustMax: cabinet.MaxAdjust,
		AmbienceMin: int(ambience.MinTime.Milliseconds()), AmbienceMax: int(ambience.MaxTime.Milliseconds()),
		AmbienceStep: int(ambience.TimeStep.Milliseconds()), ToneMin: ambience.MinTone,
		ToneMax: ambience.MaxTone, EffectLevelMax: ambience.MaxLevel,
		EQFrequencies: eq.Frequencies(), EQQFactors: eq.QFactors(),
	}
}

type RoutingOption struct {
	Settings signalchain.Settings `json:"settings"`
	Route    signalchain.Route    `json:"route"`
}

var signalRouting = routingOptions()

func routingOptions() []RoutingOption {
	var options []RoutingOption
	for _, output := range [...]cabinet.OutputMode{cabinet.MonoMix, cabinet.Stereo} {
		for _, position := range [...]sendreturn.Position{sendreturn.PreCab, sendreturn.PostEQ} {
			for _, mode := range [...]sendreturn.SignalMode{sendreturn.NormalMono, sendreturn.NormalStereo, sendreturn.DirectMixMono, sendreturn.DirectMixStereo} {
				for _, enabled := range [...]bool{false, true} {
					for _, reverb := range [...]ambience.Mode{ambience.Stereo, ambience.DualMono} {
						settings := signalchain.Settings{
							CabinetOutput: output, LoopPosition: position, LoopMode: mode,
							LoopEnabled: enabled, AmbienceMode: reverb,
						}
						route, err := signalchain.Resolve(settings)
						if err != nil {
							panic(err)
						}
						options = append(options, RoutingOption{Settings: settings, Route: route})
					}
				}
			}
		}
	}
	return options
}

type NoiseSettings struct {
	Threshold int `json:"threshold"`
	Release   int `json:"release"`
}

func readNoise(block *noisesuppressor.Block) (*NoiseSettings, error) {
	threshold, err := block.Value(noisesuppressor.Threshold)
	if err != nil {
		return nil, err
	}
	release, err := block.Value(noisesuppressor.Release)
	if err != nil {
		return nil, err
	}
	return &NoiseSettings{Threshold: threshold, Release: release}, nil
}

func (s NoiseSettings) apply(block *noisesuppressor.Block) error {
	if err := block.Set(noisesuppressor.Threshold, s.Threshold); err != nil {
		return err
	}
	return block.Set(noisesuppressor.Release, s.Release)
}

type LoopSettings struct {
	Enabled     bool                  `json:"enabled"`
	Position    sendreturn.Position   `json:"position"`
	Mode        sendreturn.SignalMode `json:"mode"`
	SendLevel   int                   `json:"sendLevel"`
	ReturnLevel int                   `json:"returnLevel"`
	Adjust      int                   `json:"adjust"`
}

func readLoop(block *sendreturn.Block) (*LoopSettings, error) {
	enabled, err := block.Enabled()
	if err != nil {
		return nil, err
	}
	position, err := block.Position()
	if err != nil {
		return nil, err
	}
	mode, err := block.SignalMode()
	if err != nil {
		return nil, err
	}
	sendLevel, err := block.Value(sendreturn.SendLevel)
	if err != nil {
		return nil, err
	}
	returnLevel, err := block.Value(sendreturn.ReturnLevel)
	if err != nil {
		return nil, err
	}
	adjust, err := block.Value(sendreturn.Adjust)
	if err != nil {
		return nil, err
	}
	return &LoopSettings{
		Enabled: enabled, Position: position, Mode: mode, SendLevel: sendLevel, ReturnLevel: returnLevel, Adjust: adjust,
	}, nil
}

func (s LoopSettings) apply(block *sendreturn.Block) error {
	if err := block.SetEnabled(s.Enabled); err != nil {
		return err
	}
	if err := block.SetPosition(s.Position); err != nil {
		return err
	}
	if err := block.SetSignalMode(s.Mode); err != nil {
		return err
	}
	if err := block.Set(sendreturn.SendLevel, s.SendLevel); err != nil {
		return err
	}
	if err := block.Set(sendreturn.ReturnLevel, s.ReturnLevel); err != nil {
		return err
	}
	return block.Set(sendreturn.Adjust, s.Adjust)
}

type AmbienceSettings struct {
	Mode        ambience.Mode       `json:"mode"`
	Type        ambience.ReverbType `json:"type"`
	TimeMS      int                 `json:"timeMs"`
	Tone        int                 `json:"tone"`
	EffectLevel int                 `json:"effectLevel"`
}

func readAmbience(block *ambience.Block) (*AmbienceSettings, error) {
	mode, err := block.Mode()
	if err != nil {
		return nil, err
	}
	kind, err := block.Type()
	if err != nil {
		return nil, err
	}
	duration, err := block.Time()
	if err != nil {
		return nil, err
	}
	tone, err := block.Tone()
	if err != nil {
		return nil, err
	}
	level, err := block.EffectLevel()
	if err != nil {
		return nil, err
	}
	return &AmbienceSettings{Mode: mode, Type: kind, TimeMS: int(duration.Milliseconds()), Tone: int(tone), EffectLevel: int(level)}, nil
}

func (s AmbienceSettings) apply(block *ambience.Block) error {
	if err := block.SetMode(s.Mode); err != nil {
		return err
	}
	if err := block.SetType(s.Type); err != nil {
		return err
	}
	if s.TimeMS < int(ambience.MinTime.Milliseconds()) || s.TimeMS > int(ambience.MaxTime.Milliseconds()) {
		return fmt.Errorf("ambience time %d ms is outside the supported range", s.TimeMS)
	}
	if err := block.SetTime(time.Duration(s.TimeMS) * time.Millisecond); err != nil {
		return err
	}
	if err := block.SetTone(s.Tone); err != nil {
		return err
	}
	return block.SetEffectLevel(s.EffectLevel)
}
