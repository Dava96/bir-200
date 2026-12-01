package bankfile

import (
	"bytes"
	"path/filepath"
	"slices"
	"testing"

	"github.com/Dava96/bir-200-core/backup"
	"github.com/Dava96/bir-200-core/bank"
	"github.com/Dava96/bir-200-core/cabinet"
	"github.com/Dava96/bir-200-core/ir/wav"
)

func TestPatchSetExportsDraftsInOrderAndStagesUntilSave(t *testing.T) {
	s, original := testSession(t)
	const first, second = 1, 2
	patch, err := bank.FactoryPatch(second)
	if err != nil {
		t.Fatal(err)
	}
	record, err := patch.Encode()
	if err != nil {
		t.Fatal(err)
	}
	s.file.UserPatch[0] = record
	s.file.UserPatch = append(s.file.UserPatch, record)
	editor := &Service{current: s}
	firstName, secondName := "First draft", "Second draft"
	data, err := editor.encodePatchSet([]PatchEdit{
		{Memory: second, Name: &secondName},
		{Memory: first, Name: &firstName},
	}, nil, false)
	if err != nil {
		t.Fatal(err)
	}
	path := filepath.Join(t.TempDir(), "drafts"+patchSetExtension)
	if err := writePatchSet(path, data); err != nil {
		t.Fatal(err)
	}
	preview, err := editor.readPatchSet(path)
	if err != nil {
		t.Fatal(err)
	}
	if !slices.Equal(preview.Names, []string{secondName, firstName}) {
		t.Fatalf("patch set order and names: %v", preview.Names)
	}
	shared, err := editor.PreparePatchSet(nil)
	if err != nil {
		t.Fatal(err)
	}
	if len(shared) != len(preview.Names) || !bytes.Equal(readTestFile(t, s.path), original) {
		t.Fatal("preparing import changed the ALB or lost a patch")
	}
	result, err := editor.Save([]PatchEdit{
		{Memory: first, Replacement: shared[0].Text},
		{Memory: second, Replacement: shared[1].Text},
	}, nil, DeviceSettingsEdit{})
	if err != nil || result.Failure != "" {
		t.Fatalf("save imported patches: %v, %v", result.Failure, err)
	}
	reopened := &Service{}
	summary, err := reopened.open(s.path, false)
	if err != nil {
		t.Fatal(err)
	}
	if len(summary.Patches) != len(preview.Names) ||
		summary.Patches[0].Name != secondName || summary.Patches[1].Name != firstName {
		t.Fatalf("reopened patch names or order: %v", summary.Patches)
	}
}

func TestPreparePatchSetReservesUserIRsReferencedByStagedPatches(t *testing.T) {
	s, _ := testSession(t)
	const memory, preferredSlot = 1, 7
	patch, err := bank.FactoryPatch(memory)
	if err != nil {
		t.Fatal(err)
	}
	cab, err := readCab(patch.Cabinet())
	if err != nil {
		t.Fatal(err)
	}
	selection, err := cabinet.UserImpulseResponse(preferredSlot)
	if err != nil {
		t.Fatal(err)
	}
	cab.Linked, cab.A.Selection = true, selection
	if err := cab.apply(patch.Cabinet()); err != nil {
		t.Fatal(err)
	}
	source := &backup.File{}
	coefs := make([]byte, wav.CoefficientWordCount*wav.CoefficientWordBytes)
	if err := source.ImportImpulseResponseCoefficients(preferredSlot, "Portable IR", "portable.wav", coefs); err != nil {
		t.Fatal(err)
	}
	bundle, err := source.BundlePatch(patch)
	if err != nil {
		t.Fatal(err)
	}
	s.patchSet = &backup.PatchSet{Patches: []backup.PatchSetEntry{{Patch: bundle.Patch, UserIRs: bundle.UserIRs}}}
	editor := &Service{current: s}
	staged, err := newSharedPatch(patch, nil)
	if err != nil {
		t.Fatal(err)
	}
	prepared, err := editor.PreparePatchSet([]PatchEdit{{Memory: memory, Replacement: staged.Text}})
	if err != nil {
		t.Fatal(err)
	}
	if len(prepared) != 1 || len(prepared[0].IRs) != 1 || prepared[0].IRs[0].Value == selection {
		t.Fatalf("import reused a slot held by a staged settings-only patch: %+v", prepared)
	}
	if len(s.file.ImpulseResponseData) != 0 {
		t.Fatal("preparing the import added a user IR to the backup")
	}
}
