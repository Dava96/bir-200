package bankfile

import (
	"fmt"

	"github.com/Dava96/bir-200-core/system"
)

type DeviceSettings struct {
	Groups []DeviceSettingsGroup `json:"groups"`
	EQ     *EQSettings           `json:"eq"`
}

type DeviceSettingsGroup struct {
	ID     string                `json:"id"`
	Title  string                `json:"title"`
	Fields []DeviceSettingsField `json:"fields"`
}

type DeviceSettingsField struct {
	Key     string   `json:"key"`
	Label   string   `json:"label"`
	Value   int      `json:"value"`
	Min     int      `json:"min"`
	Max     int      `json:"max"`
	Choices []string `json:"choices"`
	Toggle  bool     `json:"toggle"`
}

type DeviceSettingsEdit struct {
	Values map[string]int `json:"values"`
	EQ     *EQSettings    `json:"eq"`
}

type deviceField struct {
	DeviceSettingsField
	read  func(system.Settings) (int, error)
	write func(system.Settings, int) error
}

type deviceGroup struct {
	id     string
	title  string
	fields []deviceField
}

func deviceParameter(key, label string, parameter system.Parameter, min, max int, choices ...string) deviceField {
	return deviceField{
		DeviceSettingsField: DeviceSettingsField{Key: key, Label: label, Min: min, Max: max, Choices: choices},
		read:                func(s system.Settings) (int, error) { return s.Value(parameter) },
		write:               func(s system.Settings, value int) error { return s.Set(parameter, value) },
	}
}

func deviceSwitch(key, label string, setting system.Switch) deviceField {
	return deviceField{
		DeviceSettingsField: DeviceSettingsField{Key: key, Label: label, Toggle: true},
		read: func(s system.Settings) (int, error) {
			enabled, err := s.Enabled(setting)
			if enabled {
				return 1, err
			}
			return 0, err
		},
		write: func(s system.Settings, value int) error {
			if value != 0 && value != 1 {
				return fmt.Errorf("invalid switch value %d", value)
			}
			return s.SetEnabled(setting, value == 1)
		},
	}
}

var outputTypes = []string{
	"Line", "JC-120 Return", "JC-120 Input", "Combo Amp 1 Return", "Combo Amp 1 Input",
	"Combo Amp 2 Return", "Combo Amp 2 Input", "Stack Return", "Stack Input", "Bass Amp W/Tweeter", "Bass Amp",
}

const deviceEQGroup = "eq"

var deviceGroups = []deviceGroup{
	{"input", "Input", inputFields()},
	{"output", "Output Select", []deviceField{
		deviceSwitch("outputsLinked", "A/B Link", system.OutputsLinked),
		deviceParameter("outputA", "Output A Type", system.OutputAType, 0, system.MaxOutputType, outputTypes...),
		deviceParameter("outputB", "Output B Type", system.OutputBType, 0, system.MaxOutputType, outputTypes...),
	}},
	{"phones", "Phones", []deviceField{
		deviceParameter("phonesVolume", "Headphone Volume", system.PhonesVolume, 0, system.MaxPhonesLevel),
		deviceSwitch("phonesSurround", "Headphone Surround", system.PhonesSurround),
		deviceParameter("phonesAmbience", "Headphone Ambience Level", system.PhonesAmbienceLevel, 0, system.MaxPhonesLevel),
	}},
	{deviceEQGroup, "Global EQ", nil},
	{"memory", "Memory Extent", []deviceField{
		deviceParameter("memoryMin", "Min Memory", system.MemoryRangeMin, 1, system.MaxMemory),
		deviceParameter("memoryMax", "Max Memory", system.MemoryRangeMax, 1, system.MaxMemory),
	}},
	{"expression", "Expression Pedal Hold", []deviceField{
		deviceSwitch("expressionHold", "EXP PDL Hold", system.ExpressionHold),
	}},
	{"usb", "USB", []deviceField{
		deviceParameter("usbMode", "USB Mode", system.USBMode, system.USBVendor, system.USBGeneric, "Vendor", "Generic"),
	}},
	{"usb-vendor", "USB Vendor", []deviceField{
		deviceParameter("vendorDryOut", "Dry Out Level", system.VendorDryOutLevel, 0, system.MaxUSBLevel),
		deviceParameter("vendorEffectsIn", "EFX In Level", system.VendorEffectsInLevel, 0, system.MaxUSBLevel),
		deviceParameter("vendorEffectsOut", "Vendor EFX Out Level", system.VendorEffectsOutLevel, 0, system.MaxUSBLevel),
		deviceParameter("vendorMixIn", "Vendor Mix In Level", system.VendorMixInLevel, 0, system.MaxUSBLevel),
		deviceSwitch("vendorLoopback", "Vendor Loopback Switch", system.VendorLoopback),
		deviceParameter("vendorLoopbackLevel", "Vendor Loopback Level", system.VendorLoopbackLevel, 0, system.MaxUSBLevel),
	}},
	{"usb-generic", "USB Generic", []deviceField{
		deviceParameter("genericEffectsOut", "Generic EFX Out Level", system.GenericEffectsOutLevel, 0, system.MaxUSBLevel),
		deviceParameter("genericMixIn", "Generic Mix In Level", system.GenericMixInLevel, 0, system.MaxUSBLevel),
		deviceSwitch("genericLoopback", "Generic Loopback Switch", system.GenericLoopback),
		deviceParameter("genericLoopbackLevel", "Generic Loopback Level", system.GenericLoopbackLevel, 0, system.MaxUSBLevel),
	}},
	{"other", "Other", []deviceField{
		deviceParameter("autoOff", "Auto Off", system.AutoOff, system.AutoOffDisabled, system.AutoOffTwentyMinutes, "Off", "10 hours", "20 minutes"),
		deviceParameter("lcdContrast", "LCD Contrast", system.LCDContrast, 1, system.MaxContrast),
		deviceSwitch("panelLock", "Panel Lock", system.PanelLock),
	}},
	{"modules", "Global Module Switches", []deviceField{
		deviceSwitch("ampEnabled", "Amp On/Off", system.AmpEnabled),
		deviceSwitch("cabinetEnabled", "Cabinet On/Off", system.CabinetEnabled),
		deviceSwitch("ambienceEnabled", "Ambience On/Off", system.AmbienceEnabled),
	}},
}

func inputFields() []deviceField {
	choices := []string{"Memory"}
	for profile := system.MinInputSetting; profile <= system.MaxInputSetting; profile++ {
		choices = append(choices, fmt.Sprintf("Setting %d", profile))
	}
	fields := []deviceField{deviceParameter("inputPreference", "Input Preference", system.InputPreference, 0, system.MaxInputSetting, choices...)}
	for profile := system.MinInputSetting; profile <= system.MaxInputSetting; profile++ {
		fields = append(fields, deviceField{
			DeviceSettingsField: DeviceSettingsField{
				Key: fmt.Sprintf("input%d", profile), Label: fmt.Sprintf("Setting %d Level (dB)", profile),
				Min: system.MinInputGain, Max: system.MaxInputGain,
			},
			read: func(s system.Settings) (int, error) {
				level, err := s.InputLevel(profile)
				return int(level), err
			},
			write: func(s system.Settings, value int) error { return s.SetInputLevel(profile, value) },
		})
	}
	return fields
}

func readDeviceSettings(settings system.Settings) DeviceSettings {
	view := DeviceSettings{}
	if block, err := settings.Equalizer(); err == nil {
		view.EQ, _ = readEQ(&block)
	}
	for _, group := range deviceGroups {
		entry := DeviceSettingsGroup{ID: group.id, Title: group.title}
		for _, field := range group.fields {
			value, err := field.read(settings)
			if err == nil {
				control := field.DeviceSettingsField
				control.Value = value
				entry.Fields = append(entry.Fields, control)
			}
		}
		if len(entry.Fields) != 0 || (group.id == deviceEQGroup && view.EQ != nil) {
			view.Groups = append(view.Groups, entry)
		}
	}
	return view
}

func (edit DeviceSettingsEdit) apply(settings system.Settings) error {
	remaining := len(edit.Values)
	for _, group := range deviceGroups {
		for _, field := range group.fields {
			value, ok := edit.Values[field.Key]
			if !ok {
				continue
			}
			if err := field.write(settings, value); err != nil {
				return fmt.Errorf("%s: %w", field.Label, err)
			}
			remaining--
		}
	}
	if remaining != 0 {
		return fmt.Errorf("unknown device setting")
	}
	if edit.EQ == nil {
		return nil
	}
	block, err := settings.Equalizer()
	if err != nil {
		return err
	}
	if err := edit.EQ.apply(&block); err != nil {
		return err
	}
	return settings.SetEqualizer(block)
}
