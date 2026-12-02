package bankfile

import (
	"bytes"
	"context"
	"path/filepath"
	"slices"
	"testing"

	"github.com/Dava96/bir-200-core/backup"
	"github.com/Dava96/bir-200-core/bank"
	"github.com/Dava96/bir-200-core/cabinet"
	"github.com/Dava96/bir-200-core/ir"
	"github.com/Dava96/bir-200-core/ir/wav"
	"github.com/Dava96/bir-200-core/pedal"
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
	data, err := editor.encodePatchSet(t.Context(), []PatchEdit{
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
	shared, err := editor.PreparePatchSet(t.Context(), nil)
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

type patchSetDevicePort struct {
	*memoryTestPort
	irReads int
}

func (p *patchSetDevicePort) ReadUserIRs(context.Context) ([]ir.Slot, error) {
	p.irReads++
	return p.file.ImpulseResponseData, nil
}

func TestDevicePatchSetLoadsUserIRsAndStagesUntilWrite(t *testing.T) {
	s, _ := testSession(t)
	const first, second, sourceSlot = 1, 2, 7
	patch, err := bank.FactoryPatch(first)
	if err != nil {
		t.Fatal(err)
	}
	cab, err := readCab(patch.Cabinet())
	if err != nil {
		t.Fatal(err)
	}
	selection, err := cabinet.UserImpulseResponse(sourceSlot)
	if err != nil {
		t.Fatal(err)
	}
	cab.Linked, cab.A.Selection = true, selection
	if err := cab.apply(patch.Cabinet()); err != nil {
		t.Fatal(err)
	}
	record, err := patch.Encode()
	if err != nil {
		t.Fatal(err)
	}
	s.file.UserPatch = []bank.EncodedBlocks{record, record}
	stored := *s.file
	coefs := make([]byte, wav.CoefficientWordCount*wav.CoefficientWordBytes)
	if err := stored.ImportImpulseResponseCoefficients(sourceSlot, "Portable IR", "portable.wav", coefs); err != nil {
		t.Fatal(err)
	}
	port := &patchSetDevicePort{memoryTestPort: &memoryTestPort{file: &stored}}
	s.device = &deviceSession{port: port}
	s.irMetadata = make([]pedal.UserIRMetadata, len(stored.ImpulseResponseData))
	for index, slot := range stored.ImpulseResponseData {
		s.irMetadata[index] = irMetadata(slot)
	}
	editor := &Service{current: s}
	firstName, secondName := "First USB draft", "Second USB draft"
	edits := []PatchEdit{{Memory: first, Name: &firstName}, {Memory: second, Name: &secondName}}
	if _, err := editor.encodePatchSet(t.Context(), edits, nil, false); err != nil || port.irReads != 0 {
		t.Fatalf("settings-only export: %v, IR table reads %d", err, port.irReads)
	}
	data, err := editor.encodePatchSet(t.Context(), edits, nil, true)
	if err != nil || port.irReads != 1 || port.writes != 0 {
		t.Fatalf("export: %v, IR table reads %d, writes %d", err, port.irReads, port.writes)
	}
	path := filepath.Join(t.TempDir(), "usb"+patchSetExtension)
	if err := writePatchSet(path, data); err != nil {
		t.Fatal(err)
	}
	s.file.ImpulseResponseData = nil
	preview, err := editor.readPatchSet(path)
	if err != nil || !preview.IncludesUserIRs || !slices.Equal(preview.Names, []string{firstName, secondName}) {
		t.Fatalf("USB import preview: %+v, %v", preview, err)
	}
	shared, err := editor.PreparePatchSet(t.Context(), nil)
	if err != nil || len(shared) != len(edits) || port.irReads != 2 || port.writes != 0 {
		t.Fatalf("stage USB import: %v, IR table reads %d, writes %d", err, port.irReads, port.writes)
	}
	result, err := editor.Save([]PatchEdit{
		{Memory: first, Replacement: shared[0].Text},
		{Memory: second, Replacement: shared[1].Text},
	}, nil, DeviceSettingsEdit{})
	if err != nil || result.Failure != "" || port.writes != 1 || port.irReads != 2 {
		t.Fatalf("write staged patches: %+v, %v, writes %d", result, err, port.writes)
	}
	if result.Patches[0].Name != firstName || result.Patches[1].Name != secondName {
		t.Fatalf("unexpected written patches: %v", result.Patches)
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
	prepared, err := editor.PreparePatchSet(t.Context(), []PatchEdit{{Memory: memory, Replacement: staged.Text}})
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
