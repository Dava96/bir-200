package bankfile

import (
	"fmt"

	"github.com/Dava96/bir-200-core/midi"
	"github.com/Dava96/bir-200-core/system"
)

var midiThruChoices = []DeviceSettingsChoice{
	{midi.ThruOff, "Off"}, {midi.ThruUSB, "USB"}, {midi.ThruMIDI, "MIDI"}, {midi.ThruBoth, "USB + MIDI"},
}

var midiCCChoices = midiControlChangeChoices()

func midiControlChangeChoices() []DeviceSettingsChoice {
	choices := []DeviceSettingsChoice{{midi.ControlChangeOff, "Off"}}
	for index := midi.ControlChangeOff + 1; index <= midi.MaxControlChangeIndex; index++ {
		if number, assigned := midi.ControlChangeNumber(index); assigned {
			choices = append(choices, DeviceSettingsChoice{index, fmt.Sprintf("Control Change %d", number)})
		}
	}
	return choices
}

func midiChannelChoices(transmit bool) []DeviceSettingsChoice {
	choices := make([]DeviceSettingsChoice, 0, system.MaxTransmitChannel)
	for channel := midi.FirstChannel; channel <= midi.LastChannel; channel++ {
		choices = append(choices, DeviceSettingsChoice{channel, fmt.Sprintf("Channel %d", channel)})
	}
	if transmit {
		return append(choices, DeviceSettingsChoice{midi.TransmitSameAsReceive, "Same as receive channel"},
			DeviceSettingsChoice{midi.TransmitOff, "Off"})
	}
	return append(choices, DeviceSettingsChoice{midi.ReceiveOff, "Off"})
}

func midiCC(key, label string, parameter system.Parameter) deviceField {
	return deviceParameter(key, label, parameter, midi.ControlChangeOff, midi.MaxControlChangeIndex, midiCCChoices...)
}

var midiGroups = []deviceGroup{
	{"midi", "MIDI", []deviceField{
		deviceParameter("midiReceiveChannel", "Receive channel", system.MIDIReceiveChannel, midi.FirstChannel, midi.ReceiveOff, midiChannelChoices(false)...),
		deviceParameter("midiTransmitChannel", "Transmit channel", system.MIDITransmitChannel, midi.FirstChannel, midi.TransmitOff, midiChannelChoices(true)...),
		deviceSwitch("midiPCIn", "Receive program changes", system.ReceiveProgramChange),
		deviceSwitch("midiPCOut", "Transmit program changes", system.TransmitProgramChange),
		deviceSwitch("midiCCIn", "Receive control changes", system.ReceiveControlChange),
		deviceSwitch("midiCCOut", "Transmit control changes", system.TransmitControlChange),
		deviceParameter("midiThru", "MIDI Thru", system.MIDIThru, midi.ThruOff, midi.ThruBoth, midiThruChoices...),
		deviceParameter("usbThru", "USB Thru", system.USBThru, midi.ThruOff, midi.ThruBoth, midiThruChoices...),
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
