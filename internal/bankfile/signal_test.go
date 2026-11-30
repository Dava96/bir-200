package bankfile

import (
	"bytes"
	"reflect"
	"testing"

	"github.com/Dava96/bir-200-core/ambience"
	"github.com/Dava96/bir-200-core/backup"
	"github.com/Dava96/bir-200-core/cabinet"
	"github.com/Dava96/bir-200-core/sendreturn"
)

func TestSaveSignalChainDraft(t *testing.T) {
	s, _ := testSession(t)
	patch, err := s.file.Patch(1)
	if err != nil {
		t.Fatal(err)
	}
	original := readPatch(patch)
	const (
		threshold   = 42
		effectLevel = 34
		graphicGain = -7
	)
	edits := PatchEdit{
		Memory: 1,
		Cab: &CabSettings{
			A: CabChannel{Selection: cabinet.FirstFactory},
			B: original.Cab.B, Linked: true, OutputMode: cabinet.Stereo,
		},
		EQ: &EQSettings{A: original.EQ.A, B: original.EQ.B, Linked: true},
		Loop: &LoopSettings{
			Enabled: true, Position: sendreturn.PostEQ, Mode: sendreturn.DirectMixStereo,
			SendLevel: sendreturn.MaxLevel, ReturnLevel: sendreturn.MaxLevel,
		},
		Noise: &NoiseSettings{Threshold: threshold},
		Ambience: &AmbienceSettings{
			Mode: ambience.DualMono, Type: ambience.Hall,
			TimeMS: int(ambience.MinTime.Milliseconds()), EffectLevel: effectLevel,
		},
	}
	edits.EQ.A.Graphic = true
	edits.EQ.A.Values["band31Hz5"] = graphicGain
	if err := s.save([]PatchEdit{edits}, nil, DeviceSettingsEdit{}); err != nil {
		t.Fatal(err)
	}
	saved, err := backup.Decode(readTestFile(t, s.path))
	if err != nil {
		t.Fatal(err)
	}
	patch, err = saved.Patch(1)
	if err != nil {
		t.Fatal(err)
	}
	view := readPatch(patch)
	if !reflect.DeepEqual(view.Cab, edits.Cab) || !reflect.DeepEqual(view.EQ, edits.EQ) ||
		!reflect.DeepEqual(view.Loop, edits.Loop) || !reflect.DeepEqual(view.Noise, edits.Noise) ||
		!reflect.DeepEqual(view.Ambience, edits.Ambience) {
		t.Fatalf("saved patch sections do not match the draft: %+v", view)
	}
	if view.Cab.B != original.Cab.B || !reflect.DeepEqual(view.EQ.B, original.EQ.B) {
		t.Fatal("editing linked channel A changed the stored channel B")
	}
}

func TestSaveRejectsInvalidAmbienceTime(t *testing.T) {
	minimum := int(ambience.MinTime.Milliseconds())
	maximum := int(ambience.MaxTime.Milliseconds())
	step := int(ambience.TimeStep.Milliseconds())
	for _, timeMS := range []int{minimum - step, maximum + step, minimum + step/2} {
		s, original := testSession(t)
		err := s.save([]PatchEdit{{Memory: 1, Ambience: &AmbienceSettings{TimeMS: timeMS}}}, nil, DeviceSettingsEdit{})
		if err == nil {
			t.Fatalf("saved invalid ambience time %d ms", timeMS)
		}
		if s.recoveryPath != "" || !bytes.Equal(readTestFile(t, s.path), original) {
			t.Fatalf("invalid ambience time %d ms changed the backup", timeMS)
		}
	}
}
