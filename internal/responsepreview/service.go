package responsepreview

import (
	"fmt"
	"math"

	"github.com/Dava96/bir-200-core/cabinet"
	"github.com/Dava96/bir-200-core/response"
	"github.com/Dava96/bir-200/internal/bankfile"
)

const (
	decibelBase        = 10
	cabinetSampleWidth = 2
	minHz              = 20
	maxHz              = 20000
	degreesPerHalfTurn = 180
	amplitudeDB        = 20
	minAmplitude       = 0.00001
	mixFullScale       = 100
)

type Service struct{}

type Point struct {
	Hz float64  `json:"hz"`
	DB *float64 `json:"db"`
}

type Trace struct {
	Points []Point `json:"points"`
	Note   string  `json:"note"`
}

type Preview struct {
	Amp   Trace `json:"amp"`
	CabA  Trace `json:"cabA"`
	CabB  Trace `json:"cabB"`
	PathA Trace `json:"pathA"`
	PathB Trace `json:"pathB"`
}

func flatCurve() response.Curve {
	return response.Curve{{Hz: minHz, Usable: true}, {Hz: maxHz, Usable: true}}
}

func (s *Service) Estimate(amp *bankfile.AmpSettings, cab *bankfile.CabSettings) (Preview, error) {
	data, err := loadCalibration()
	if err != nil {
		return Preview{}, fmt.Errorf("load response calibration: %w", err)
	}
	amplifier := data.amplifier(amp)
	var a, b bankfile.CabChannel
	if cab != nil {
		a, b = cab.A, cab.B
	}
	ca, cb := data.cabinet(a, cab != nil), data.cabinet(b, cab != nil)
	ampNote := ""
	if len(amplifier) == 0 {
		ampNote = "Amp response unavailable"
	}
	return Preview{
		Amp: traceFrom(amplifier, ampNote), CabA: traceFrom(ca, cabinetNote(a, cab != nil)), CabB: traceFrom(cb, cabinetNote(b, cab != nil)),
		PathA: traceFrom(cascade(amplifier, ca), "Path A response unavailable"),
		PathB: traceFrom(cascade(amplifier, cb), "Path B response unavailable"),
	}, nil
}

func cascade(first, second response.Curve) response.Curve {
	if len(first) == 0 || len(second) == 0 {
		return nil
	}
	return first.Cascade(second)
}

func cabinetNote(c bankfile.CabChannel, present bool) string {
	if !present {
		return "Cabinet response unavailable"
	}
	if c.Selection >= cabinet.FirstUserImpulseResponse {
		return "Response unavailable for this user IR"
	}
	return ""
}

func mixedCabinet(db, phase float64, c bankfile.CabChannel) float64 {
	wet := math.Pow(decibelBase, db/amplitudeDB) * float64(c.MicLevel) / mixFullScale
	dry := float64(c.DirectMix) / mixFullScale
	sine, cosine := math.Sincos(phase * math.Pi / degreesPerHalfTurn)
	return amplitudeDB * math.Log10(max(minAmplitude, math.Hypot(dry+wet*cosine, wet*sine)))
}

func (data *calibration) cabinet(c bankfile.CabChannel, present bool) response.Curve {
	if !present {
		return nil
	}
	if c.Selection == cabinet.Thru {
		return flatCurve()
	}
	packed := data.Cab[int(c.Selection)]
	if len(packed) == 0 {
		return nil
	}
	if c.MicLevel == 0 {
		db := amplitudeDB * math.Log10(max(minAmplitude, float64(c.DirectMix)/mixFullScale))
		return response.Curve{{Hz: minHz, DB: db, Usable: true}, {Hz: maxHz, DB: db, Usable: true}}
	}
	return curveFor(data.CabHz, func(i int) (float64, bool) {
		db, valid := packedAt(packed, i*cabinetSampleWidth)
		if !valid {
			return 0, false
		}
		if c.DirectMix == 0 {
			return db + amplitudeDB*math.Log10(float64(c.MicLevel)/mixFullScale), true
		}
		phase, valid := packedAt(packed, i*cabinetSampleWidth+1)
		return mixedCabinet(db, phase, c), valid
	})
}
