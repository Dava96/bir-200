package bankfile

import (
	"bytes"
	"encoding/json"
	"maps"
	"os"
	"slices"
	"strings"
	"testing"

	"github.com/Dava96/bir-200-core/assignment"
	"github.com/Dava96/bir-200-core/backup"
	"github.com/Dava96/bir-200-core/bank"
	"github.com/Dava96/bir-200-core/cabinet"
	"github.com/Dava96/bir-200-core/ir/wav"
)

func TestSharedPatchReplacesExistingMemoryWithDraftAndPreservedBlocks(t *testing.T) {
	s, _ := testSession(t)
	const source = 1
	const destination = 2
	const marker = "UNKNOWN%BLOCK"
	start, err := bank.FactoryPatch(source)
	if err != nil {
		t.Fatal(err)
	}
	record, err := start.Encode()
	if err != nil {
		t.Fatal(err)
	}
	record[marker] = []string{"FE"}
	s.file.UserPatch = []bank.EncodedBlocks{record, maps.Clone(record)}
	s.contents, err = s.file.Encode()
	if err != nil {
		t.Fatal(err)
	}
	const filePermissions = 0600
	if err := os.WriteFile(s.path, s.contents, filePermissions); err != nil {
		t.Fatal(err)
	}
	editor := &Service{current: s}
	draftName := "Shared draft"
	shared, err := editor.SharePatch(PatchEdit{Memory: source, Name: &draftName})
	if err != nil || shared.View.Name != draftName {
		t.Fatalf("share patch: %v, %v", shared, err)
	}
	header, _, ok := strings.Cut(shared.Text, "\n")
	if !ok || header != "BIR-200 Patch: Shared draft" {
		t.Fatalf("clipboard header = %q", header)
	}
	original := bytes.Clone(s.contents)
	result, err := editor.Save([]PatchEdit{{Memory: destination, Replacement: "bad clipboard"}}, nil, DeviceSettingsEdit{})
	if err != nil || result.Failure == "" || !bytes.Equal(readTestFile(t, s.path), original) {
		t.Fatalf("invalid replacement changed the file: %+v, %v", result, err)
	}

	invalid := maps.Clone(record)
	invalid[bank.InputKey] = []string{"FF"}
	data, err := json.Marshal(invalid)
	if err != nil {
		t.Fatal(err)
	}
	invalidText := header + "\n" + string(data)
	const invalidInputMessage = "BIR-200 couldn't paste this patch. It uses input profile 255, but the IR-200 supports profiles 1 to 10. Copy the patch again from the BIR-200 patch list, or ask the sender for a fresh copy."
	if patch, err := editor.ReadSharedPatch(invalidText, nil); patch != nil || err == nil || err.Error() != invalidInputMessage {
		t.Fatalf("invalid clipboard preview: %v, %v", patch, err)
	}
	result, err = editor.Save([]PatchEdit{{Memory: destination, Replacement: invalidText}}, nil, DeviceSettingsEdit{})
	if err != nil || !strings.Contains(result.Failure, invalidInputMessage) || !bytes.Equal(readTestFile(t, s.path), original) {
		t.Fatalf("out-of-range replacement changed the file: %+v, %v", result, err)
	}

	result, err = editor.Save([]PatchEdit{{Memory: destination, Replacement: shared.Text}}, nil, DeviceSettingsEdit{})
	if err != nil || result.Failure != "" || len(result.Patches) != destination || result.Patches[destination-1].Name != draftName {
		t.Fatalf("save replacement: %+v, %v", result, err)
	}
	reopened := &Service{}
	if _, err := reopened.open(s.path, false); err != nil {
		t.Fatal(err)
	}
	want := maps.Clone(record)
	updated, err := bank.DecodePatch(want)
	if err != nil {
		t.Fatal(err)
	}
	if err := updated.SetName(draftName); err != nil {
		t.Fatal(err)
	}
	want, err = updated.Encode()
	if err != nil {
		t.Fatal(err)
	}
	patches := reopened.current.file.UserPatch
	if !maps.EqualFunc(patches[source-1], record, slices.Equal) ||
		!maps.EqualFunc(patches[destination-1], want, slices.Equal) ||
		!bytes.Equal(readTestFile(t, result.RecoveryPath), original) {
		t.Fatal("unexpected patch blocks or recovery contents after replacement")
	}
}

func TestFactoryPatchUsesDisplayedMemory(t *testing.T) {
	const displayedMemory = assignment.MemoryCount
	editor := &Service{}
	reset, err := editor.FactoryPatch(displayedMemory)
	if err != nil || reset.View.Name != "X-DRIVE BASS" {
		t.Fatalf("factory patch: %v, %v", reset, err)
	}
	if _, err := editor.FactoryPatch(assignment.MemoryCount + 1); err == nil {
		t.Fatal("factory patch accepted an out-of-range memory")
	}
}

func TestCopyWithUserIRsUsesTheCabinetDraft(t *testing.T) {
	s, _ := testSession(t)
	const (
		memory = 1
		slot   = 7
	)
	patch, err := bank.FactoryPatch(memory)
	if err != nil {
		t.Fatal(err)
	}
	if err := s.file.SetPatch(memory, patch); err != nil {
		t.Fatal(err)
	}
	editor := &Service{current: s}
	selection, err := cabinet.UserImpulseResponse(slot)
	if err != nil {
		t.Fatal(err)
	}
	cab, err := readCab(patch.Cabinet())
	if err != nil {
		t.Fatal(err)
	}
	cab.Linked = true
	cab.A.Selection = selection
	edit := PatchEdit{Memory: memory, Cab: cab}
	if editor.CopyWithUserIRsAvailable(edit) {
		t.Fatal("empty IR slot made a draft eligible")
	}
	coefficients := make([]byte, wav.CoefficientWordCount*wav.CoefficientWordBytes)
	if err := s.file.ImportImpulseResponseCoefficients(slot, "Draft IR", "draft.wav", coefficients); err != nil {
		t.Fatal(err)
	}
	if editor.CopyWithUserIRsAvailable(PatchEdit{Memory: memory}) || !editor.CopyWithUserIRsAvailable(edit) {
		t.Fatal("eligibility did not follow the draft")
	}
	copied, err := editor.SharePatchWithUserIRs(edit)
	if err != nil {
		t.Fatal(err)
	}
	paste, err := editor.ReadSharedPatch(copied.Text, nil)
	if err != nil || paste.NewIRCount != 0 || len(paste.IRs) != 1 || paste.IRs[0].Value != selection {
		t.Fatalf("expected the existing IR to be reused: %v, %v", paste, err)
	}
	if got, err := patch.Cabinet().Selection(cabinet.A); err != nil || got == selection {
		t.Fatal("preparing the copy changed the original patch")
	}
}

func TestCorruptedSharedIRCannotBePastedOrSaved(t *testing.T) {
	const memory, slot = 1, 7
	source := &backup.File{}
	coefficients := make([]byte, wav.CoefficientWordCount*wav.CoefficientWordBytes)
	if err := source.ImportImpulseResponseCoefficients(slot, "Shared IR", "shared.wav", coefficients); err != nil {
		t.Fatal(err)
	}
	patch, err := bank.FactoryPatch(memory)
	if err != nil {
		t.Fatal(err)
	}
	selection, err := cabinet.UserImpulseResponse(slot)
	if err != nil {
		t.Fatal(err)
	}
	patch.Cabinet().SetLinked(true)
	if err := patch.Cabinet().SetSelection(cabinet.A, selection); err != nil {
		t.Fatal(err)
	}
	bundle, err := source.BundlePatch(patch)
	if err != nil {
		t.Fatal(err)
	}
	shared, err := newSharedPatch(patch, bundle)
	if err != nil {
		t.Fatal(err)
	}

	destination, original := testSession(t)
	editor := &Service{current: destination}
	preview, err := editor.ReadSharedPatch(shared.Text, nil)
	if err != nil || preview.NewIRCount != 1 {
		t.Fatalf("valid bundle should plan one new IR import: %v", err)
	}

	header, _, _ := strings.Cut(shared.Text, "\n")
	entry := &bundle.UserIRs[0]
	entry.Coefficients = entry.Coefficients[:len(entry.Coefficients)-1]
	corrupted, err := json.Marshal(bundle)
	if err != nil {
		t.Fatal(err)
	}
	text := header + "\n" + string(corrupted)
	const irError = "user IR slot 7"
	if preview, err := editor.ReadSharedPatch(text, nil); preview != nil || err == nil || !strings.Contains(err.Error(), irError) {
		t.Fatalf("expected an IR validation error before staging: %v", err)
	}
	result, err := editor.Save([]PatchEdit{{Memory: memory, Replacement: text}}, nil, DeviceSettingsEdit{})
	if err != nil || !strings.Contains(result.Failure, irError) || result.RecoveryPath != "" {
		t.Fatalf("expected an IR validation error before saving: %+v, %v", result, err)
	}
	if !bytes.Equal(readTestFile(t, destination.path), original) || len(destination.file.ImpulseResponseData) != 0 {
		t.Fatal("rejected paste changed the destination backup")
	}
}
