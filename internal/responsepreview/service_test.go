package responsepreview

import (
	"math"
	"testing"

	"github.com/Dava96/bir-200-core/amp"
	"github.com/Dava96/bir-200-core/cabinet"
	"github.com/Dava96/bir-200-core/response/estimate"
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

func TestAmpChangesCompareOneControlWithItsReference(t *testing.T) {
	s := &Service{}
	settings := bankfile.AmpSettings{
		Model: int(amp.Natural), Gain: 90, Level: 75, Bass: 61, Middle: 50,
		Treble: 75, GainMode: int(amp.GainMiddle), SoloLevel: 50,
	}
	changes, err := s.AmpChanges(&settings)
	if err != nil {
		t.Fatal(err)
	}
	bass := changes["bass"]
	gain := changes["gain"]
	if bass.Reference != controlReference || gain.Reference != gainReference || len(bass.Trace.Points) == 0 {
		t.Fatalf("unexpected bass or gain comparison: bass reference %d, gain reference %d, bass points %d",
			bass.Reference, gain.Reference, len(bass.Trace.Points))
	}
	estimateAt := func(settings bankfile.AmpSettings) float64 {
		t.Helper()
		block, err := settings.Block()
		if err != nil {
			t.Fatal(err)
		}
		result, err := estimate.Patch(block, nil)
		if err != nil {
			t.Fatal(err)
		}
		db, ok := result.Amp.At(float64(bass.FrequencyHz))
		if !ok {
			t.Fatal("bass comparison frequency is unavailable")
		}
		return db
	}
	reference := settings
	reference.Bass = controlReference
	want := estimateAt(settings) - estimateAt(reference)
	if bass.DB == nil || math.Abs(*bass.DB-want) > 1e-9 {
		t.Fatalf("bass estimate = %v, want %g dB", bass.DB, want)
	}
	if level := changes["level"]; level.DB == nil || math.Abs(*level.DB-7.5) > .3 {
		t.Fatalf("expected the calibrated Level 75 offset, got %v", level.DB)
	}
	if solo := changes["soloLevel"]; solo.DB != nil || solo.Trace.Note != "Solo off" {
		t.Fatal("Solo level should be unavailable when Solo is off")
	}
	settings.Level = 0
	changes, err = s.AmpChanges(&settings)
	if err != nil || changes["level"].DB != nil || !changes["level"].Muted {
		t.Fatalf("expected the mute state, got %v, %v", changes["level"], err)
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
