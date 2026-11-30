package main

import (
	"bytes"
	"encoding/json"
	"os"
	"path/filepath"
	"testing"

	"github.com/Dava96/bir-200-core/system"
)

type mixedBombadilPlan struct {
	OriginalName   string `json:"originalName"`
	EditedName     string `json:"editedName"`
	OtherName      string `json:"otherName"`
	OriginalVolume int    `json:"originalVolume"`
	EditedVolume   int    `json:"editedVolume"`
	Memory         int    `json:"memory"`
	OtherMemory    int    `json:"otherMemory"`
}

func TestBombadilMixedALB(t *testing.T) {
	dir := os.Getenv("BIR200_BOMBADIL_MIXED_DIR")
	if dir == "" {
		t.Skip("run through frontend/bombadil/run.mjs --mixed")
	}
	const (
		memory       = 1
		otherMemory  = 2
		editedVolume = 67
	)
	baselinePath := filepath.Join(dir, "baseline.alb")
	expected := decodeRoundTrip(t, baselinePath)
	patch, err := expected.Patch(memory)
	requireRoundTrip(t, err)
	other, err := expected.Patch(otherMemory)
	requireRoundTrip(t, err)
	name, err := patch.Name()
	requireRoundTrip(t, err)
	otherName, err := other.Name()
	requireRoundTrip(t, err)
	volume, err := expected.System.Value(system.PhonesVolume)
	requireRoundTrip(t, err)
	plan := mixedBombadilPlan{
		Memory: memory, OtherMemory: otherMemory, OriginalName: name, OtherName: otherName,
		EditedName: "Mixed Edit", OriginalVolume: volume, EditedVolume: editedVolume,
	}
	if name == plan.EditedName {
		plan.EditedName = "Mixed Draft"
	}
	if volume == plan.EditedVolume {
		plan.EditedVolume++
	}
	requireRoundTrip(t, patch.SetName(plan.EditedName))
	requireRoundTrip(t, expected.SetPatch(memory, patch))
	requireRoundTrip(t, expected.System.Set(system.PhonesVolume, plan.EditedVolume))
	if os.Getenv("BIR200_BOMBADIL_PREPARE") == "1" {
		encoded, err := json.MarshalIndent(plan, "", "  ")
		requireRoundTrip(t, err)
		const fileMode = 0o600
		requireRoundTrip(t, os.WriteFile(filepath.Join(dir, "specs", "mixed-plan.json"), encoded, fileMode))
		return
	}

	savedPath := filepath.Join(dir, "settings.alb")
	saved := decodeRoundTrip(t, savedPath)
	savedPatch, err := saved.Patch(memory)
	requireRoundTrip(t, err)
	savedName, err := savedPatch.Name()
	requireRoundTrip(t, err)
	savedVolume, err := saved.System.Value(system.PhonesVolume)
	requireRoundTrip(t, err)
	if savedName != plan.EditedName || savedVolume != plan.EditedVolume {
		t.Fatalf("saved patch name and volume = %q and %d, want %q and %d", savedName, savedVolume, plan.EditedName, plan.EditedVolume)
	}
	want, err := expected.Encode()
	requireRoundTrip(t, err)
	got, err := os.ReadFile(savedPath)
	requireRoundTrip(t, err)
	if !bytes.Equal(got, want) {
		t.Error("saved ALB differs from the core ALB with only the intended two edits")
	}
	recovery, err := filepath.Glob(filepath.Join(dir, "settings.recovery-*.alb"))
	requireRoundTrip(t, err)
	if len(recovery) != 1 {
		t.Fatalf("found %d recovery copies, want 1", len(recovery))
	}
	original, err := os.ReadFile(baselinePath)
	requireRoundTrip(t, err)
	copyBytes, err := os.ReadFile(recovery[0])
	requireRoundTrip(t, err)
	if !bytes.Equal(copyBytes, original) {
		t.Error("recovery copy differs from the baseline")
	}
	t.Logf("Core verified memory %03d name, headphone volume, complete saved ALB and recovery copy", memory)
}
