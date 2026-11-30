package bankfile

import (
	"fmt"

	"github.com/Dava96/bir-200-core/eq"
)

type EQSettings struct {
	A      EQChannel `json:"a"`
	B      EQChannel `json:"b"`
	Linked bool      `json:"linked"`
}

type EQChannel struct {
	Enabled bool               `json:"enabled"`
	Graphic bool               `json:"graphic"`
	Values  map[string]float64 `json:"values"`
}

var eqParameters = map[string]eq.Parameter{
	"lowGain": eq.LowGain, "highGain": eq.HighGain, "parametricLevel": eq.ParametricLevel,
	"lowMidFrequency": eq.LowMidFrequency, "lowMidQ": eq.LowMidQ, "lowMidGain": eq.LowMidGain,
	"highMidFrequency": eq.HighMidFrequency, "highMidQ": eq.HighMidQ, "highMidGain": eq.HighMidGain,
	"graphicLevel": eq.GraphicLevel,
	"band31Hz5":    eq.Band31Hz5, "band63Hz": eq.Band63Hz, "band125Hz": eq.Band125Hz,
	"band250Hz": eq.Band250Hz, "band500Hz": eq.Band500Hz, "band1kHz": eq.Band1kHz,
	"band2kHz": eq.Band2kHz, "band4kHz": eq.Band4kHz, "band8kHz": eq.Band8kHz, "band16kHz": eq.Band16kHz,
}

func readEQ(block *eq.Block) (*EQSettings, error) {
	linked, err := block.Linked()
	if err != nil {
		return nil, err
	}
	a, err := readEQChannel(block, eq.A)
	if err != nil {
		return nil, fmt.Errorf("channel A: %w", err)
	}
	b, err := readEQChannel(block, eq.B)
	if err != nil {
		return nil, fmt.Errorf("channel B: %w", err)
	}
	return &EQSettings{A: a, B: b, Linked: linked}, nil
}

func readEQChannel(block *eq.Block, channel eq.Channel) (EQChannel, error) {
	enabled, err := block.Enabled(channel)
	if err != nil {
		return EQChannel{}, err
	}
	mode, err := block.Value(channel, eq.Mode)
	if err != nil {
		return EQChannel{}, err
	}
	values := make(map[string]float64, len(eqParameters))
	for name, parameter := range eqParameters {
		value, err := block.Value(channel, parameter)
		if err != nil {
			return EQChannel{}, fmt.Errorf("%s: %w", name, err)
		}
		values[name] = value
	}
	return EQChannel{Enabled: enabled, Graphic: mode == eq.Graphic, Values: values}, nil
}

func (s EQSettings) apply(block *eq.Block) error {
	if err := block.SetLinked(s.Linked); err != nil {
		return err
	}
	if err := s.A.apply(block, eq.A); err != nil {
		return fmt.Errorf("channel A: %w", err)
	}
	if err := s.B.apply(block, eq.B); err != nil {
		return fmt.Errorf("channel B: %w", err)
	}
	return nil
}

func (s EQChannel) apply(block *eq.Block, channel eq.Channel) error {
	if err := block.SetEnabled(channel, s.Enabled); err != nil {
		return err
	}
	mode := float64(eq.Parametric)
	if s.Graphic {
		mode = eq.Graphic
	}
	if err := block.Set(channel, eq.Mode, mode); err != nil {
		return err
	}
	for name, value := range s.Values {
		parameter, ok := eqParameters[name]
		if !ok {
			return fmt.Errorf("unknown EQ parameter %q", name)
		}
		if err := block.Set(channel, parameter, value); err != nil {
			return fmt.Errorf("%s: %w", name, err)
		}
	}
	return nil
}
