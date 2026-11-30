package responsepreview

import (
	"github.com/Dava96/bir-200-core/amp"
	"github.com/Dava96/bir-200-core/response"
	"github.com/Dava96/bir-200-core/response/estimate"
	"github.com/Dava96/bir-200/internal/bankfile"
)

const (
	gainReference    = 60
	controlReference = 50
	gainProbeHz      = 1000
	bassProbeHz      = 100
	middleProbeHz    = 500
	trebleProbeHz    = 4000
	levelBandMinHz   = 100
	levelBandMaxHz   = 4000
)

type AmpChange struct {
	Trace       Trace    `json:"trace"`
	DB          *float64 `json:"db"`
	FrequencyHz int      `json:"frequencyHz"`
	Reference   int      `json:"reference"`
	Muted       bool     `json:"muted"`
}

type ampReadout struct {
	key       string
	parameter amp.Parameter
	reference int
	frequency int
}

var ampReadouts = [...]ampReadout{
	{"gain", amp.Gain, gainReference, gainProbeHz},
	{"level", amp.Level, controlReference, 0},
	{"bass", amp.Bass, controlReference, bassProbeHz},
	{"middle", amp.Middle, controlReference, middleProbeHz},
	{"treble", amp.Treble, controlReference, trebleProbeHz},
	{"soloLevel", amp.SoloLevel, controlReference, 0},
}

func (s *Service) AmpChanges(settings *bankfile.AmpSettings) (map[string]AmpChange, error) {
	block, err := settings.Block()
	if err != nil || block == nil {
		return nil, err
	}
	result, err := estimate.Patch(block, nil)
	if err != nil {
		return nil, err
	}
	changes := make(map[string]AmpChange, len(ampReadouts))
	for _, control := range ampReadouts {
		change, err := control.measure(settings, block, result.Amp)
		if err != nil {
			return nil, err
		}
		changes[control.key] = change
	}
	return changes, nil
}

func (control ampReadout) measure(settings *bankfile.AmpSettings, block *amp.Block, current response.Curve) (AmpChange, error) {
	change := AmpChange{Reference: control.reference, FrequencyHz: control.frequency}
	switch {
	case settings.Model == int(amp.Thru):
		change.Trace.Note = "Amp bypassed"
	case settings.Level == 0:
		change.Trace.Note = "Amp muted"
		change.Muted = true
	case settings.Gain == 0 && settings.Model != int(amp.ConcertBass):
		change.Trace.Note = "Response unavailable at Gain 0"
	case control.parameter == amp.SoloLevel && !settings.Solo:
		change.Trace.Note = "Solo off"
	default:
		reference := *block
		if err := reference.Set(control.parameter, control.reference); err != nil {
			return AmpChange{}, err
		}
		estimated, err := estimate.Patch(&reference, nil)
		if err != nil {
			return AmpChange{}, err
		}
		curve := current.Relative(estimated.Amp)
		change.Trace = traceFrom(curve, "Change unavailable")
		if control.frequency == 0 {
			comparison, err := response.Compare(current, estimated.Amp, levelBandMinHz, levelBandMaxHz, 1)
			if err == nil {
				change.DB = &comparison.MedianOffsetDB
			}
		} else if db, valid := curve.At(float64(control.frequency)); valid {
			change.DB = &db
		}
	}
	return change, nil
}
