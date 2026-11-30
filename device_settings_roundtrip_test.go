package main

import (
	"bytes"
	"encoding/json"
	"fmt"
	"maps"
	"os"
	"path/filepath"
	"slices"
	"testing"

	"github.com/Dava96/bir-200-core/backup"
	"github.com/Dava96/bir-200-core/eq"
	"github.com/Dava96/bir-200-core/system"
)

type settingsRoundTripControl struct {
	Tab     string `json:"tab"`
	Label   string `json:"label"`
	Kind    string `json:"kind"`
	Profile int    `json:"profile,omitempty"`
	Before  int    `json:"before"`
	After   int    `json:"after"`
}

type settingsRoundTripPlan struct {
	Controls        []settingsRoundTripControl `json:"controls"`
	EQALowGain      settingsRoundTripControl   `json:"eqALowGain"`
	EQBGraphicGain  settingsRoundTripControl   `json:"eqBGraphicGain"`
	EQAInactiveGain int                        `json:"eqAInactiveGain"`
	EQBInactiveGain int                        `json:"eqBInactiveGain"`
}

type settingsRoundTripSetting struct {
	control settingsRoundTripControl
	read    func(system.Settings) (int, error)
	write   func(system.Settings, int) error
}

func roundTripParameter(tab, label, kind string, parameter system.Parameter, before, after int) settingsRoundTripSetting {
	return settingsRoundTripSetting{
		control: settingsRoundTripControl{Tab: tab, Label: label, Kind: kind, Before: before, After: after},
		read:    func(s system.Settings) (int, error) { return s.Value(parameter) },
		write:   func(s system.Settings, value int) error { return s.Set(parameter, value) },
	}
}

func roundTripSwitch(tab, label string, setting system.Switch, before, after int) settingsRoundTripSetting {
	return settingsRoundTripSetting{
		control: settingsRoundTripControl{Tab: tab, Label: label, Kind: "switch", Before: before, After: after},
		read: func(s system.Settings) (int, error) {
			enabled, err := s.Enabled(setting)
			if enabled {
				return 1, err
			}
			return 0, err
		},
		write: func(s system.Settings, value int) error { return s.SetEnabled(setting, value == 1) },
	}
}

func roundTripSettings() []settingsRoundTripSetting {
	const (
		number  = "number"
		choice  = "choice"
		input   = "Input"
		output  = "Output Select"
		phones  = "Phones"
		memory  = "Memory Extent"
		usb     = "USB"
		other   = "Other"
		modules = "Modules"
	)
	settings := []settingsRoundTripSetting{
		roundTripParameter(input, "Input Preference", choice, system.InputPreference, 0, system.MaxInputSetting),
		roundTripParameter(output, "Output A Type", choice, system.OutputAType, 1, 6),
		roundTripParameter(output, "Output B Type", choice, system.OutputBType, 2, 8),
		roundTripSwitch(output, "A/B Link", system.OutputsLinked, 0, 1),
		roundTripParameter(phones, "Headphone Volume", number, system.PhonesVolume, 24, 67),
		roundTripSwitch(phones, "Headphone Surround", system.PhonesSurround, 0, 1),
		roundTripParameter(phones, "Headphone Ambience Level", number, system.PhonesAmbienceLevel, 72, 45),
		roundTripParameter(memory, "Min Memory", number, system.MemoryRangeMin, 1, 3),
		roundTripParameter(memory, "Max Memory", number, system.MemoryRangeMax, system.MaxMemory, 111),
		roundTripSwitch("EXP Hold", "EXP PDL Hold", system.ExpressionHold, 1, 0),
		roundTripParameter(usb, "USB Mode", choice, system.USBMode, system.USBVendor, system.USBGeneric),
		roundTripParameter(usb, "Dry Out Level", number, system.VendorDryOutLevel, 11, 130),
		roundTripParameter(usb, "EFX In Level", number, system.VendorEffectsInLevel, 132, 22),
		roundTripParameter(usb, "Vendor EFX Out Level", number, system.VendorEffectsOutLevel, 33, 145),
		roundTripParameter(usb, "Vendor Mix In Level", number, system.VendorMixInLevel, 149, 44),
		roundTripSwitch(usb, "Vendor Loopback Switch", system.VendorLoopback, 0, 1),
		roundTripParameter(usb, "Vendor Loopback Level", number, system.VendorLoopbackLevel, 55, 158),
		roundTripParameter(usb, "Generic EFX Out Level", number, system.GenericEffectsOutLevel, 66, 169),
		roundTripParameter(usb, "Generic Mix In Level", number, system.GenericMixInLevel, 170, 77),
		roundTripSwitch(usb, "Generic Loopback Switch", system.GenericLoopback, 1, 0),
		roundTripParameter(usb, "Generic Loopback Level", number, system.GenericLoopbackLevel, 88, 193),
		roundTripParameter(other, "Auto Off", choice, system.AutoOff, system.AutoOffTenHours, system.AutoOffTwentyMinutes),
		roundTripParameter(other, "LCD Contrast", number, system.LCDContrast, 4, 12),
		roundTripSwitch(other, "Panel Lock", system.PanelLock, 0, 1),
		roundTripSwitch(modules, "Amp On/Off", system.AmpEnabled, 1, 0),
		roundTripSwitch(modules, "Cabinet On/Off", system.CabinetEnabled, 0, 1),
		roundTripSwitch(modules, "Ambience On/Off", system.AmbienceEnabled, 1, 0),
	}
	for profile := system.MinInputSetting; profile <= system.MaxInputSetting; profile++ {
		settings = append(settings, settingsRoundTripSetting{
			control: settingsRoundTripControl{
				Tab: input, Label: fmt.Sprintf("Setting %d Level (dB)", profile), Kind: number,
				Profile: profile, Before: -profile, After: profile,
			},
			read: func(s system.Settings) (int, error) {
				value, err := s.InputLevel(profile)
				return int(value), err
			},
			write: func(s system.Settings, value int) error { return s.SetInputLevel(profile, value) },
		})
	}
	return settings
}

func mustRoundTripValue[T any](t *testing.T, value T, err error) T {
	t.Helper()
	requireRoundTrip(t, err)
	return value
}

func requireRoundTrip(t *testing.T, err error) {
	t.Helper()
	if err != nil {
		t.Fatal(err)
	}
}

func decodeRoundTrip(t *testing.T, path string) *backup.File {
	t.Helper()
	data, err := os.ReadFile(path)
	requireRoundTrip(t, err)
	file, err := backup.Decode(data)
	return mustRoundTripValue(t, file, err)
}

func roundTripEQ(t *testing.T, settings system.Settings, plan settingsRoundTripPlan, after bool) {
	t.Helper()
	block, err := settings.Equalizer()
	requireRoundTrip(t, err)
	requireRoundTrip(t, block.SetLinked(after))
	requireRoundTrip(t, block.SetEnabled(eq.A, after))
	requireRoundTrip(t, block.SetEnabled(eq.B, !after))
	requireRoundTrip(t, block.Set(eq.A, eq.Mode, eq.Parametric))
	requireRoundTrip(t, block.Set(eq.A, eq.Band1kHz, float64(plan.EQAInactiveGain)))
	requireRoundTrip(t, block.Set(eq.B, eq.LowGain, float64(plan.EQBInactiveGain)))
	mode := float64(eq.Parametric)
	aGain, bGain := plan.EQALowGain.Before, plan.EQBGraphicGain.Before
	if after {
		mode = eq.Graphic
		aGain, bGain = plan.EQALowGain.After, plan.EQBGraphicGain.After
	}
	requireRoundTrip(t, block.Set(eq.B, eq.Mode, mode))
	requireRoundTrip(t, block.Set(eq.A, eq.LowGain, float64(aGain)))
	requireRoundTrip(t, block.Set(eq.B, eq.Band1kHz, float64(bGain)))
	requireRoundTrip(t, settings.SetEqualizer(block))
}

func verifyRoundTripEQ(t *testing.T, settings system.Settings, plan settingsRoundTripPlan) {
	t.Helper()
	block, err := settings.Equalizer()
	requireRoundTrip(t, err)
	linked, err := block.Linked()
	if !mustRoundTripValue(t, linked, err) {
		t.Error("global EQ was saved unlinked")
	}
	for _, check := range []struct {
		channel   eq.Channel
		parameter eq.Parameter
		want      float64
	}{
		{eq.A, eq.Enabled, 1},
		{eq.B, eq.Enabled, 0},
		{eq.A, eq.Mode, eq.Parametric},
		{eq.B, eq.Mode, eq.Graphic},
		{eq.A, eq.LowGain, float64(plan.EQALowGain.After)},
		{eq.B, eq.Band1kHz, float64(plan.EQBGraphicGain.After)},
		{eq.A, eq.Band1kHz, float64(plan.EQAInactiveGain)},
		{eq.B, eq.LowGain, float64(plan.EQBInactiveGain)},
	} {
		value, err := block.Value(check.channel, check.parameter)
		if got := mustRoundTripValue(t, value, err); got != check.want {
			t.Errorf("global EQ channel %d parameter %d: got %g, want %g", check.channel, check.parameter, got, check.want)
		}
	}
}

func TestDeviceSettingsRoundTripALB(t *testing.T) {
	dir := os.Getenv("BIR200_SETTINGS_ROUNDTRIP_DIR")
	if dir == "" {
		t.Skip("run through frontend/roundtrip/run.mjs")
	}
	const fileMode = 0o600
	baselinePath := filepath.Join(dir, "baseline.alb")
	editedPath := filepath.Join(dir, "device-settings.alb")
	settings := roundTripSettings()
	plan := settingsRoundTripPlan{
		EQALowGain:      settingsRoundTripControl{Label: "Low gain (dB) value", Before: -3, After: 6},
		EQBGraphicGain:  settingsRoundTripControl{Label: "1 kHz (dB) value", Before: 2, After: -7},
		EQAInactiveGain: 4,
		EQBInactiveGain: -5,
	}
	for _, setting := range settings {
		plan.Controls = append(plan.Controls, setting.control)
	}
	if seed := os.Getenv("BIR200_SETTINGS_ROUNDTRIP_SEED"); seed != "" {
		file := decodeRoundTrip(t, seed)
		for _, setting := range settings {
			requireRoundTrip(t, setting.write(file.System, setting.control.Before))
		}
		roundTripEQ(t, file.System, plan, false)
		encoded, err := file.Encode()
		requireRoundTrip(t, err)
		requireRoundTrip(t, os.WriteFile(baselinePath, encoded, fileMode))
		requireRoundTrip(t, os.WriteFile(editedPath, encoded, fileMode))
		jsonPlan, err := json.MarshalIndent(plan, "", "  ")
		requireRoundTrip(t, err)
		requireRoundTrip(t, os.WriteFile(filepath.Join(dir, "plan.json"), jsonPlan, fileMode))
		return
	}

	baseline := decodeRoundTrip(t, baselinePath)
	expected := decodeRoundTrip(t, baselinePath)
	actual := decodeRoundTrip(t, editedPath)
	for _, setting := range settings {
		requireRoundTrip(t, setting.write(expected.System, setting.control.After))
		value, err := setting.read(actual.System)
		if got := mustRoundTripValue(t, value, err); got != setting.control.After {
			t.Errorf("%s: got %d, want %d", setting.control.Label, got, setting.control.After)
		}
	}
	roundTripEQ(t, expected.System, plan, true)
	verifyRoundTripEQ(t, actual.System, plan)
	for _, key := range slices.Sorted(maps.Keys(expected.System)) {
		for offset, old := range baseline.System[key] {
			if next := expected.System[key][offset]; old != next {
				t.Logf("%s[%d]: %s -> %s", key, offset, old, next)
			}
		}
	}
	wantBytes, err := expected.Encode()
	requireRoundTrip(t, err)
	gotBytes, err := actual.Encode()
	requireRoundTrip(t, err)
	if !bytes.Equal(gotBytes, wantBytes) {
		t.Error("saved ALB differs from the baseline with only the intended settings applied")
	}
}
