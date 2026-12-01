package bankfile

import (
	"fmt"

	"github.com/Dava96/bir-200-core/system"
)

type DeviceSettings struct {
	MIDIMap map[int]int           `json:"midiMap"`
	Groups  []DeviceSettingsGroup `json:"groups"`
	EQ      *EQSettings           `json:"eq"`
}

type DeviceSettingsGroup struct {
	ID     string                `json:"id"`
	Title  string                `json:"title"`
	Fields []DeviceSettingsField `json:"fields"`
}

type SettingCondition struct {
	Key   string `json:"key"`
	Value int    `json:"value"`
}

type DeviceSettingsField struct {
	Unavailable bool                   `json:"unavailable"`
	VisibleWhen *SettingCondition      `json:"visibleWhen"`
	Key         string                 `json:"key"`
	Label       string                 `json:"label"`
	Value       int                    `json:"value"`
	Min         int                    `json:"min"`
	Max         int                    `json:"max"`
	Choices     []DeviceSettingsChoice `json:"choices"`
	Toggle      bool                   `json:"toggle"`
}

type DeviceSettingsChoice struct {
	Value int    `json:"value"`
	Label string `json:"label"`
}

type DeviceSettingsEdit struct {
	MIDIMap map[int]int    `json:"midiMap"`
	Values  map[string]int `json:"values"`
	EQ      *EQSettings    `json:"eq"`
}

type deviceField = settingField[system.Settings]

type settingField[S any] struct {
	DeviceSettingsField
	read  func(S) (int, error)
	write func(S, int) error
}

type deviceGroup struct {
	id     string
	title  string
	fields []deviceField
}

func deviceParameter(key, label string, parameter system.Parameter, min, max int, choices ...DeviceSettingsChoice) deviceField {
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

var outputTypes = []DeviceSettingsChoice{
	{system.OutputLine, "Line"},
	{system.OutputJC120Return, "JC-120 Return"},
	{system.OutputJC120Input, "JC-120 Input"},
	{system.OutputComboAmp1Return, "Combo Amp 1 Return"},
	{system.OutputComboAmp1Input, "Combo Amp 1 Input"},
	{system.OutputComboAmp2Return, "Combo Amp 2 Return"},
	{system.OutputComboAmp2Input, "Combo Amp 2 Input"},
	{system.OutputStackReturn, "Stack Return"},
	{system.OutputStackInput, "Stack Input"},
	{system.OutputBassAmpWithTweeter, "Bass Amp W/Tweeter"},
	{system.OutputBassAmp, "Bass Amp"},
}

const (
	deviceEQGroup     = "eq"
	memoryExtentTitle = "Memory Extent"
	memoryMinKey      = "memoryMin"
	memoryMaxKey      = "memoryMax"
)

var deviceGroups = append([]deviceGroup{
	{"input", "Input", inputFields()},
	{"output", "Output Select", []deviceField{
		deviceSwitch("outputsLinked", "A/B Link", system.OutputsLinked),
		deviceParameter("outputA", "Output A Type", system.OutputAType, system.OutputLine, system.MaxOutputType, outputTypes...),
		deviceParameter("outputB", "Output B Type", system.OutputBType, system.OutputLine, system.MaxOutputType, outputTypes...),
	}},
	{"phones", "Phones", []deviceField{
		deviceParameter("phonesVolume", "Headphone Volume", system.PhonesVolume, 0, system.MaxPhonesLevel),
		deviceSwitch("phonesSurround", "Headphone Surround", system.PhonesSurround),
		deviceParameter("phonesAmbience", "Headphone Ambience Level", system.PhonesAmbienceLevel, 0, system.MaxPhonesLevel),
	}},
	{deviceEQGroup, "Global EQ", nil},
	{"memory", memoryExtentTitle, []deviceField{
		deviceParameter(memoryMinKey, "Min Memory", system.MemoryRangeMin, 1, system.MaxMemory),
		deviceParameter(memoryMaxKey, "Max Memory", system.MemoryRangeMax, 1, system.MaxMemory),
	}},
	{"expression", "Expression Pedal Hold", []deviceField{
		deviceSwitch("expressionHold", "Hold expression pedal value", system.ExpressionHold),
	}},
	{"usb", "USB", []deviceField{
		deviceParameter("usbMode", "USB Mode", system.USBMode, system.USBVendor, system.USBGeneric,
			DeviceSettingsChoice{system.USBVendor, "Vendor"},
			DeviceSettingsChoice{system.USBGeneric, "Generic"}),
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
		deviceParameter("autoOff", "Auto Off", system.AutoOff, system.AutoOffDisabled, system.AutoOffTwentyMinutes,
			DeviceSettingsChoice{system.AutoOffDisabled, "Off"},
			DeviceSettingsChoice{system.AutoOffTenHours, "10 hours"},
			DeviceSettingsChoice{system.AutoOffTwentyMinutes, "20 minutes"}),
		deviceParameter("lcdContrast", "LCD Contrast", system.LCDContrast, 1, system.MaxContrast),
		deviceSwitch("panelLock", "Panel Lock", system.PanelLock),
	}},
	{"modules", "Global Module Switches", []deviceField{
		deviceSwitch("ampEnabled", "Amp On/Off", system.AmpEnabled),
		deviceSwitch("cabinetEnabled", "Cabinet On/Off", system.CabinetEnabled),
		deviceSwitch("ambienceEnabled", "Ambience On/Off", system.AmbienceEnabled),
	}},
	{"down", "Down footswitch", downControl.systemFields()},
	{"up", "Up footswitch", upControl.systemFields()},
	{"ctl1", "External footswitch 1", ctl1Control.systemFields()},
	{"ctl2", "External footswitch 2", ctl2Control.systemFields()},
	{expGroup, "Expression Pedal", systemExpressionFields()},
}, midiGroups...)

func inputFields() []deviceField {
	choices := []DeviceSettingsChoice{{system.InputFromMemory, "Memory"}}
	for profile := system.MinInputSetting; profile <= system.MaxInputSetting; profile++ {
		choices = append(choices, DeviceSettingsChoice{profile, fmt.Sprintf("Setting %d", profile)})
	}
	fields := []deviceField{deviceParameter("inputPreference", "Input Preference", system.InputPreference, system.InputFromMemory, system.MaxInputSetting, choices...)}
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
			if err == nil || isAssignmentGroup(group.id) {
				control := field.DeviceSettingsField
				control.Value = value
				control.Unavailable = err != nil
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
	minimum, minEdited := edit.Values[memoryMinKey]
	maximum, maxEdited := edit.Values[memoryMaxKey]
	pairedRange := minEdited && maxEdited
	if pairedRange {
		if err := settings.SetMemoryRange(minimum, maximum); err != nil {
			return fmt.Errorf("%s: %w", memoryExtentTitle, err)
		}
		remaining -= 2
	}
	for _, group := range deviceGroups {
		for _, field := range group.fields {
			if pairedRange && (field.Key == memoryMinKey || field.Key == memoryMaxKey) {
				continue
			}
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
