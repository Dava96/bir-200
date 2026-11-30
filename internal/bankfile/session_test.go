package bankfile

import (
	"bytes"
	"maps"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"testing"

	"github.com/Dava96/bir-200-core/ambience"
	"github.com/Dava96/bir-200-core/amp"
	"github.com/Dava96/bir-200-core/assignment"
	"github.com/Dava96/bir-200-core/backup"
	"github.com/Dava96/bir-200-core/bank"
	"github.com/Dava96/bir-200-core/cabinet"
	"github.com/Dava96/bir-200-core/eq"
	"github.com/Dava96/bir-200-core/expression"
	"github.com/Dava96/bir-200-core/externalctl"
	"github.com/Dava96/bir-200-core/noisesuppressor"
	"github.com/Dava96/bir-200-core/onboardfootswitch"
	"github.com/Dava96/bir-200-core/sendreturn"
	"github.com/Dava96/bir-200-core/system"
)

func TestSaveMovesWholePatchWithItsEditsAndReopens(t *testing.T) {
	s, _ := testSession(t)
	const marker = "UNKNOWN%BLOCK"
	first := s.file.UserPatch[0]
	first[marker] = []string{"FE"}
	second := maps.Clone(first)
	second[marker] = []string{"AB"}
	third := maps.Clone(first)
	third[marker] = []string{"CD"}
	s.file.UserPatch = append(s.file.UserPatch, second, third)
	original, err := s.file.Encode()
	if err != nil {
		t.Fatal(err)
	}
	const filePermissions = 0600
	if err := os.WriteFile(s.path, original, filePermissions); err != nil {
		t.Fatal(err)
	}
	editor := &Service{}
	if _, err := editor.open(s.path, false); err != nil {
		t.Fatal(err)
	}
	name := "Bright Lead #123"
	edits := []PatchEdit{{Memory: 1, Name: &name, Amp: &AmpSettings{Gain: amp.MaxGain}}}
	for _, order := range [][]int{{1, 1, 2}, {1, 2}} {
		result, err := editor.Save(edits, order, DeviceSettingsEdit{})
		if err != nil || result.Failure == "" || result.RecoveryPath != "" ||
			!bytes.Equal(readTestFile(t, s.path), original) {
			t.Fatalf("invalid order %v changed the backup: %+v, %v", order, result, err)
		}
	}
	invalidName := "É"
	result, err := editor.Save([]PatchEdit{{Memory: 1, Name: &invalidName}}, []int{2, 3, 1}, DeviceSettingsEdit{})
	if err != nil || result.Failure == "" || !bytes.Equal(readTestFile(t, s.path), original) {
		t.Fatalf("invalid name changed the backup: %+v, %v", result, err)
	}
	result, err = editor.Save(edits, []int{2, 3, 1}, DeviceSettingsEdit{})
	if err != nil || result.Failure != "" || result.Patches[2].Name != name {
		t.Fatalf("save failed: %+v, %v", result, err)
	}
	if !bytes.Equal(readTestFile(t, result.RecoveryPath), original) {
		t.Fatal("recovery copy changed")
	}
	reopened := &Service{}
	summary, err := reopened.open(s.path, false)
	if err != nil || summary.Patches[2].Name != name || summary.Patches[0].Name != "" {
		t.Fatalf("name did not follow patch after reopening: %+v, %v", summary, err)
	}
	view, err := reopened.Patch(3)
	if err != nil || view.Amp == nil || view.Amp.Gain != amp.MaxGain {
		t.Fatalf("gain did not follow patch after reopening: %+v, %v", view, err)
	}
	for index, want := range []string{"AB", "CD", "FE"} {
		if got := reopened.current.file.UserPatch[index][marker]; len(got) != 1 || got[0] != want {
			t.Fatalf("memory %d: preserved block = %v, want %s", index+1, got, want)
		}
	}
}

func testSession(t *testing.T) (*session, []byte) {
	t.Helper()
	record := bank.EncodedBlocks{
		bank.NameKey:  strings.Fields(strings.Repeat("20 ", bank.NameSize)),
		bank.InputKey: {"01"},
		eq.PatchKey:   {"00"},
	}
	for key, width := range map[string]int{
		amp.Key: amp.BlockSize, cabinet.Key: cabinet.BlockSize,
		cabinet.KeyA: cabinet.ChannelSize, cabinet.KeyB: cabinet.ChannelSize,
		eq.PatchKeyA: eq.ChannelSize, eq.PatchKeyB: eq.ChannelSize,
		expression.Key: expression.BlockSize, ambience.Key: ambience.BlockSize,
		noisesuppressor.Key: noisesuppressor.BlockSize, sendreturn.Key: sendreturn.BlockSize,
		onboardfootswitch.DownKey: assignment.BlockSize, onboardfootswitch.UpKey: assignment.BlockSize,
		externalctl.CTL1Key: assignment.BlockSize, externalctl.CTL2Key: assignment.BlockSize,
	} {
		record[key] = strings.Fields(strings.Repeat("00 ", width))
	}
	file := &backup.File{Device: "IR-200", FormatRevision: "0000", UserPatch: []bank.EncodedBlocks{record}}
	original, err := file.Encode()
	if err != nil {
		t.Fatal(err)
	}
	original = append(original, '\n')
	path := filepath.Join(t.TempDir(), "bank.alb")
	const filePermissions = 0600
	if err := os.WriteFile(path, original, filePermissions); err != nil {
		t.Fatal(err)
	}
	return &session{path: path, file: file, contents: original}, original
}

func TestReadPatchReportsUnsupportedCabinetLink(t *testing.T) {
	s, _ := testSession(t)
	const unsupportedLink = "02"
	s.file.UserPatch[0][cabinet.Key][0] = unsupportedLink

	patch, err := s.file.Patch(1)
	if err != nil {
		t.Fatal(err)
	}
	view := readPatch(patch)
	if view.Cab != nil || !strings.Contains(view.CabError, "unknown A/B link value") {
		t.Fatalf("expected cabinet link error, got %v, %q", view.Cab, view.CabError)
	}
	if view.Amp == nil || view.AmpError != "" {
		t.Fatalf("expected amplifier to remain available, got %v, %q", view.Amp, view.AmpError)
	}
}

func TestSaveRetainsTheSessionOpeningSnapshot(t *testing.T) {
	s, original := testSession(t)
	edits := []PatchEdit{{Memory: 1, Amp: &AmpSettings{Gain: amp.MaxGain}}}
	if err := s.save(edits, nil, DeviceSettingsEdit{}); err != nil {
		t.Fatal(err)
	}
	recovery := s.recoveryPath
	edits[0].Amp.Gain = amp.MaxGain - 1
	if err := s.save(edits, nil, DeviceSettingsEdit{}); err != nil {
		t.Fatal(err)
	}
	if s.recoveryPath != recovery || !bytes.Equal(readTestFile(t, recovery), original) {
		t.Fatal("repeated saves changed the original recovery snapshot")
	}
	file, err := backup.Decode(readTestFile(t, s.path))
	if err != nil {
		t.Fatal(err)
	}
	patch, err := file.Patch(1)
	if err != nil {
		t.Fatal(err)
	}
	if gain, err := patch.Amp().Value(amp.Gain); err != nil || gain != edits[0].Amp.Gain {
		t.Fatalf("saved gain = %d, %v", gain, err)
	}
}

func TestSaveRejectsInvalidEditsWithoutWriting(t *testing.T) {
	const unsupportedFrequency = 22
	cases := []struct {
		domain string
		edit   PatchEdit
	}{
		{"amplifier", PatchEdit{Amp: &AmpSettings{Gain: amp.MaxGain + 1}}},
		{"cabinet", PatchEdit{Cab: &CabSettings{B: CabChannel{MicLevel: cabinet.MaxLevel + 1}}}},
		{"noise suppressor", PatchEdit{Noise: &NoiseSettings{Release: noisesuppressor.MaxValue + 1}}},
		{"send/return", PatchEdit{Loop: &LoopSettings{ReturnLevel: sendreturn.MaxLevel + 1}}},
		{"equalizer", PatchEdit{EQ: &EQSettings{B: EQChannel{Values: map[string]float64{"lowMidFrequency": unsupportedFrequency}}}}},
		{"ambience", PatchEdit{Ambience: &AmbienceSettings{TimeMS: int((ambience.MinTime + ambience.TimeStep/2).Milliseconds())}}},
	}
	for _, tc := range cases {
		t.Run(tc.domain, func(t *testing.T) {
			assertSaveRejectsInvalidEdit(t, tc.domain, tc.edit)
		})
	}
}

func assertSaveRejectsInvalidEdit(t *testing.T, domain string, edit PatchEdit) {
	t.Helper()
	s, original := testSession(t)
	editor := &Service{current: s}
	const memory = 1
	edit.Memory = memory
	result, err := editor.Save([]PatchEdit{
		{Memory: memory, Amp: &AmpSettings{Gain: amp.MaxGain}}, edit,
	}, nil, DeviceSettingsEdit{})
	if err != nil || !strings.Contains(result.Failure, domain+":") {
		t.Fatalf("expected a %s save failure, got %+v, %v", domain, result, err)
	}
	if result.RecoveryPath != "" || !bytes.Equal(readTestFile(t, s.path), original) {
		t.Fatal("invalid edit changed a file")
	}
	patch, err := editor.Patch(memory)
	if err != nil {
		t.Fatal(err)
	}
	if patch.Amp == nil || patch.Amp.Gain != 0 {
		t.Fatalf("invalid batch changed in-memory amplifier settings: %+v", patch.Amp)
	}
}

func TestServiceOpensRecoveryCopyReadOnly(t *testing.T) {
	s, original := testSession(t)
	editor := &Service{current: s}
	edits := []PatchEdit{{Memory: 1, Amp: &AmpSettings{Gain: amp.MaxGain}}}
	result, err := editor.Save(edits, nil, DeviceSettingsEdit{})
	if err != nil || result.Failure != "" {
		t.Fatalf("save failed: %v, %s", err, result.Failure)
	}
	if filepath.Dir(result.RecoveryPath) != filepath.Dir(s.path) ||
		!bytes.Equal(readTestFile(t, result.RecoveryPath), original) {
		t.Fatal("the recovery copy should contain the opening bytes beside the edited file")
	}
	saved := readTestFile(t, s.path)
	recovered, err := editor.OpenRecovery()
	if err != nil {
		t.Fatal(err)
	}
	resolvedRecoveryPath, err := filepath.EvalSymlinks(result.RecoveryPath)
	if err != nil {
		t.Fatal(err)
	}
	if !recovered.ReadOnly || recovered.Path != resolvedRecoveryPath {
		t.Fatalf("unexpected recovery session: %s, read-only=%t", recovered.Path, recovered.ReadOnly)
	}
	view, err := editor.Patch(1)
	if err != nil || view.Amp == nil || view.Amp.Gain != 0 {
		t.Fatalf("recovery did not reopen the original patch: %v, %v", view, err)
	}
	if _, err := editor.Save(edits, nil, DeviceSettingsEdit{}); err == nil {
		t.Fatal("saved to a read-only recovery session")
	}
	if !bytes.Equal(readTestFile(t, result.RecoveryPath), original) ||
		!bytes.Equal(readTestFile(t, s.path), saved) {
		t.Fatal("read-only recovery changed a file")
	}
}

func TestServiceSavePreservesExternalChanges(t *testing.T) {
	s, original := testSession(t)
	editor := &Service{current: s}
	external := append(bytes.Clone(original), '\n')
	const filePermissions = 0600
	if err := os.WriteFile(s.path, external, filePermissions); err != nil {
		t.Fatal(err)
	}
	result, err := editor.Save([]PatchEdit{{Memory: 1, Amp: &AmpSettings{Gain: amp.MaxGain}}}, nil, DeviceSettingsEdit{})
	if err != nil || !strings.Contains(result.Failure, "Reopen it before saving") {
		t.Fatalf("expected a reopen message after an external change: %v, %s", err, result.Failure)
	}
	if result.RecoveryPath != "" {
		t.Fatal("the rejected save should leave the recovery path empty")
	}
	if !bytes.Equal(readTestFile(t, s.path), external) {
		t.Fatal("the rejected save overwrote an external change")
	}
}

func TestOpeningBackupRequiresCloseApproval(t *testing.T) {
	s, _ := testSession(t)
	editor := &Service{}
	if CloseNeedsApproval(editor) {
		t.Fatal("empty editor should close without approval")
	}
	if _, err := editor.open(s.path, false); err != nil {
		t.Fatal(err)
	}
	if !CloseNeedsApproval(editor) {
		t.Fatal("the renderer must approve closing after opening a backup")
	}
	edits := []PatchEdit{{Memory: 1, Amp: &AmpSettings{Gain: amp.MaxGain}}}
	result, err := editor.Save(edits, nil, DeviceSettingsEdit{})
	if err != nil || result.Failure != "" {
		t.Fatalf("save failed: %v, %s", err, result.Failure)
	}
	if !CloseNeedsApproval(editor) {
		t.Fatal("saving must keep the close guard active for later edits")
	}
}

func readTestFile(t *testing.T, path string) []byte {
	t.Helper()
	data, err := os.ReadFile(path)
	if err != nil {
		t.Fatal(err)
	}
	return data
}

func TestDeviceSettingsSaveIsAtomicWithPatchEdits(t *testing.T) {
	s, _ := testSession(t)
	const phones = "SYSTEM%PHONES"
	const trailing = "aa"
	const volume = 44
	const updatedVolume = 48
	s.file.System = system.Settings{phones: {"2C", "00", "00", trailing}}
	original, err := s.file.Encode()
	if err != nil {
		t.Fatal(err)
	}
	const filePermissions = 0600
	if err := os.WriteFile(s.path, original, filePermissions); err != nil {
		t.Fatal(err)
	}
	editor := &Service{}
	if _, err := editor.open(s.path, false); err != nil {
		t.Fatal(err)
	}

	const memory = 1
	device := DeviceSettingsEdit{Values: map[string]int{"phonesVolume": updatedVolume}}
	badName := "É"
	result, err := editor.Save([]PatchEdit{{Memory: memory, Name: &badName}}, nil, device)
	if err != nil || result.Failure == "" || result.RecoveryPath != "" ||
		!bytes.Equal(readTestFile(t, s.path), original) {
		t.Fatalf("invalid batch changed backup or recovery: %+v, %v", result, err)
	}
	if got, err := editor.current.file.System.Value(system.PhonesVolume); err != nil || got != volume {
		t.Fatalf("failed batch changed in-memory headphone volume to %d: %v", got, err)
	}

	name := "Bright Lead"
	result, err = editor.Save([]PatchEdit{{Memory: memory, Name: &name}}, nil, device)
	if err != nil || result.Failure != "" || !bytes.Equal(readTestFile(t, result.RecoveryPath), original) {
		t.Fatalf("valid batch failed: %+v, %v", result, err)
	}
	reopened := &Service{}
	summary, err := reopened.open(s.path, false)
	if err != nil || summary.Patches[0].Name != name {
		t.Fatalf("saved patch did not reopen: %+v, %v", summary, err)
	}
	if got, err := reopened.current.file.System.Value(system.PhonesVolume); err != nil || got != updatedVolume {
		t.Fatalf("saved headphone volume did not reopen: %d, %v", got, err)
	}
	originalBlock := s.file.System[phones]
	savedBlock := reopened.current.file.System[phones]
	if !slices.Equal(savedBlock[1:], originalBlock[1:]) {
		t.Fatalf("untouched phone settings changed: %v to %v", originalBlock, savedBlock)
	}
}
