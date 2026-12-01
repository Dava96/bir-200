package bankfile

import (
	"fmt"

	"github.com/Dava96/bir-200-core/midi"
	"github.com/Dava96/bir-200-core/system"
)

var midiThruChoices = []DeviceSettingsChoice{
	{0, "Off"}, {1, "USB"}, {2, "MIDI"}, {system.MaxThruMode, "USB + MIDI"},
}

var midiCCChoices = midiControlChangeChoices()

func midiControlChangeChoices() []DeviceSettingsChoice {
	const lowerCCEnd = 31
	const upperCCStart = 64
	const upperCCOffset = upperCCStart - lowerCCEnd - 1
	choices := []DeviceSettingsChoice{{0, "Off"}}
	for index := 1; index <= system.MaxCCIndex; index++ {
		number := index
		if index > lowerCCEnd {
			number += upperCCOffset
		}
		choices = append(choices, DeviceSettingsChoice{index, fmt.Sprintf("Control Change %d", number)})
	}
	return choices
}

func midiChannelChoices(transmit bool) []DeviceSettingsChoice {
	const channelCount = 16
	choices := make([]DeviceSettingsChoice, 0, system.MaxTransmitChannel)
	for channel := 1; channel <= channelCount; channel++ {
		choices = append(choices, DeviceSettingsChoice{channel, fmt.Sprintf("Channel %d", channel)})
	}
	if transmit {
		return append(choices, DeviceSettingsChoice{channelCount + 1, "Same as receive channel"},
			DeviceSettingsChoice{system.MaxTransmitChannel, "Off"})
	}
	return append(choices, DeviceSettingsChoice{system.MaxReceiveChannel, "Off"})
}

func midiCC(key, label string, parameter system.Parameter) deviceField {
	return deviceParameter(key, label, parameter, 0, system.MaxCCIndex, midiCCChoices...)
}

var midiGroups = []deviceGroup{
	{"midi", "MIDI", []deviceField{
		deviceParameter("midiReceiveChannel", "Receive channel", system.MIDIReceiveChannel, 1, system.MaxReceiveChannel, midiChannelChoices(false)...),
		deviceParameter("midiTransmitChannel", "Transmit channel", system.MIDITransmitChannel, 1, system.MaxTransmitChannel, midiChannelChoices(true)...),
		deviceSwitch("midiPCIn", "Receive program changes", system.ReceiveProgramChange),
		deviceSwitch("midiPCOut", "Transmit program changes", system.TransmitProgramChange),
		deviceSwitch("midiCCIn", "Receive control changes", system.ReceiveControlChange),
		deviceSwitch("midiCCOut", "Transmit control changes", system.TransmitControlChange),
		deviceParameter("midiThru", "MIDI Thru", system.MIDIThru, 0, system.MaxThruMode, midiThruChoices...),
		deviceParameter("usbThru", "USB Thru", system.USBThru, 0, system.MaxThruMode, midiThruChoices...),
	}},
	{"midi-cc", "Control change assignments", []deviceField{
		midiCC("midiDownCC", "Down footswitch", system.CCMemoryDownIndex),
		midiCC("midiUpCC", "Up footswitch", system.CCMemoryUpIndex),
		midiCC("midiAmpGainCC", "Amplifier Gain", system.CCAmpGainIndex),
		midiCC("midiAmpLevelCC", "Amplifier Level", system.CCAmpLevelIndex),
		midiCC("midiSoloSwitchCC", "Amplifier Solo switch", system.CCAmpSoloSwitchIndex),
		midiCC("midiSoloLevelCC", "Amplifier Solo level", system.CCAmpSoloLevelIndex),
		midiCC("midiCTL1CC", "External footswitch 1", system.CCExternalCTL1Index),
		midiCC("midiCTL2CC", "External footswitch 2", system.CCExternalCTL2Index),
		midiCC("midiExpCC", "Expression pedal", system.CCExpressionIndex),
		midiCC("midiBypassCC", "Bypass", system.CCBypassIndex),
	}},
}

func readMIDIMap(mapping midi.ProgramMap) map[int]int {
	var destinations map[int]int
	for program := midi.FirstProgram; program <= midi.LastProgram; program++ {
		if value, err := mapping.Destination(program); err == nil {
			if destinations == nil {
				destinations = make(map[int]int, midi.LastProgram)
			}
			destinations[program] = int(value)
		}
	}
	return destinations
}
