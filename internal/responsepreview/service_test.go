package responsepreview

import (
	"math"
	"testing"

	"github.com/Dava96/bir-200-core/amp"
	"github.com/Dava96/bir-200-core/cabinet"
	"github.com/Dava96/bir-200/internal/bankfile"
)

func TestEstimateUsesTheDraftAndCalibration(t *testing.T) {
	s := &Service{}
	settings := bankfile.AmpSettings{Model: int(amp.Natural), Gain: 60, Level: 50, Bass: 50, Middle: 50, Treble: 50, GainMode: int(amp.GainMiddle), SoloLevel: 50}
	cab := bankfile.CabSettings{A: bankfile.CabChannel{Selection: cabinet.FirstFactory, MicLevel: 100}, B: bankfile.CabChannel{Selection: cabinet.Thru, MicLevel: 100}}
	first, err := s.Estimate(&settings, &cab)
	if err != nil {
		t.Fatal(err)
	}
	at := func(trace Trace, target float64) float64 {
		t.Helper()
		for _, p := range trace.Points {
			if math.Abs(p.Hz-target) < .001 && p.DB != nil {
				return *p.DB
			}
		}
		t.Fatalf("missing calibrated %g Hz point", target)
		return 0
	}
	const probe = 1001.2939
	initial := at(first.Amp, probe)
	if math.Abs(at(first.PathB, probe)-initial) > .001 {
		t.Fatal("THRU changed the amp response")
	}
	settings.Gain = 90
	settings.Bass = 87
	settings.Middle = 24
	settings.Solo = true
	cab.A.Selection++
	second, err := s.Estimate(&settings, &cab)
	if err != nil {
		t.Fatal(err)
	}
	if math.Abs(at(second.Amp, probe)-initial) < .1 {
		t.Fatal("amp remained unchanged after the draft changed")
	}
	if len(first.CabA.Points) == 0 || len(second.CabA.Points) == 0 {
		t.Fatal("factory cabinet calibration missing")
	}
	if len(second.PathA.Points) == 0 {
		t.Fatal("failed to build the combined path")
	}
}

func TestUserIRDoesNotGetAnInventedCurve(t *testing.T) {
	s := &Service{}
	cab := &bankfile.CabSettings{A: bankfile.CabChannel{Selection: cabinet.FirstUserImpulseResponse, MicLevel: 100}}
	result, err := s.Estimate(&bankfile.AmpSettings{Model: int(amp.Thru)}, cab)
	if err != nil {
		t.Fatal(err)
	}
	if len(result.CabA.Points) != 0 || len(result.PathA.Points) != 0 || result.CabA.Note == "" {
		t.Fatal("user IR should have an explicitly unavailable response")
	}
}
