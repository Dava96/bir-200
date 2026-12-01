package main

import (
	"os"
	"testing"

	"github.com/Dava96/bir-200-core/backup"
	"github.com/Dava96/bir-200-core/cabinet"
	"github.com/Dava96/bir-200-core/ir/wav"
)

func TestPrepareBombadilPatchMenu(t *testing.T) {
	path := os.Getenv("BIR200_BOMBADIL_PATCH_MENU_ALB")
	if path == "" {
		t.Skip("no disposable patch menu fixture")
	}
	data, err := os.ReadFile(path)
	if err != nil {
		t.Fatal(err)
	}
	file, err := backup.Decode(data)
	if err != nil {
		t.Fatal(err)
	}
	const (
		activeMemory   = 1
		inactiveMemory = 2
		slot           = 7
		permissions    = 0600
	)
	coefficients := make([]byte, wav.CoefficientWordCount*wav.CoefficientWordBytes)
	if err := file.ImportImpulseResponseCoefficients(slot, "Bombadil IR", "bombadil.wav", coefficients); err != nil {
		t.Fatal(err)
	}
	selection, err := cabinet.UserImpulseResponse(slot)
	if err != nil {
		t.Fatal(err)
	}
	for memory, a := range map[int]cabinet.Selection{activeMemory: selection, inactiveMemory: cabinet.Thru} {
		patch, err := file.Patch(memory)
		if err != nil {
			t.Fatal(err)
		}
		cab := patch.Cabinet()
		cab.SetLinked(true)
		if err := cab.SetSelection(cabinet.A, a); err != nil {
			t.Fatal(err)
		}
		if err := cab.SetSelection(cabinet.B, selection); err != nil {
			t.Fatal(err)
		}
		if err := file.SetPatch(memory, patch); err != nil {
			t.Fatal(err)
		}
	}
	data, err = file.Encode()
	if err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(path, data, permissions); err != nil {
		t.Fatal(err)
	}
}
