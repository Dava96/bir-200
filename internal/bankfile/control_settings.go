package bankfile

import (
	"fmt"

	"github.com/Dava96/bir-200-core/amp"
	"github.com/Dava96/bir-200-core/assignment"
	"github.com/Dava96/bir-200-core/bank"
	"github.com/Dava96/bir-200-core/expression"
	"github.com/Dava96/bir-200-core/sendreturn"
	"github.com/Dava96/bir-200-core/system"
)

const expGroup = "exp"

type controlEditor struct {
	key           string
	label         string
	preference    system.Parameter
	systemControl system.Control
	memoryControl func(*bank.Patch) *assignment.Assignment
}

var downControl = controlEditor{"down", "Down", system.DownPreference, system.OnboardDown,
	func(p *bank.Patch) *assignment.Assignment { return &p.OnboardDown().Assignment }}
var upControl = controlEditor{"up", "Up", system.UpPreference, system.OnboardUp,
	func(p *bank.Patch) *assignment.Assignment { return &p.OnboardUp().Assignment }}
var ctl1Control = controlEditor{"ctl1", "External footswitch 1", system.CTL1Preference, system.ExternalCTL1,
	func(p *bank.Patch) *assignment.Assignment { return &p.ExternalCTL1().Assignment }}
var ctl2Control = controlEditor{"ctl2", "External footswitch 2", system.CTL2Preference, system.ExternalCTL2,
	func(p *bank.Patch) *assignment.Assignment { return &p.ExternalCTL2().Assignment }}

func isAssignmentGroup(id string) bool {
	return id == downControl.key || id == upControl.key || id == ctl1Control.key || id == ctl2Control.key || id == expGroup
}

var preferenceChoices = []DeviceSettingsChoice{
	{system.PerMemory, "Memory"},
	{system.SystemWide, "System"},
}

var switchFunctions = []DeviceSettingsChoice{
	{int(assignment.Memory), "Memory"},
	{int(assignment.AmpSolo), "Amplifier Solo"},
	{int(assignment.EQ), "Equalizer"},
	{int(assignment.SendReturn), "Send/Return"},
}

var memoryTargets = switchMemoryTargets()

func switchMemoryTargets() []DeviceSettingsChoice {
	choices := []DeviceSettingsChoice{
		{int(assignment.Decrement), "Previous memory"},
		{int(assignment.Increment), "Next memory"},
	}
	for memory := 1; memory <= assignment.MemoryCount; memory++ {
		target, _ := assignment.MemoryNumber(memory)
		choices = append(choices, DeviceSettingsChoice{int(target), fmt.Sprintf("Memory %03d", memory)})
	}
	return choices
}

func choiceControl[B any, V ~uint8](key, label string, choices []DeviceSettingsChoice, read func(*B) (V, error), write func(*B, V) error) settingField[*B] {
	minimum, maximum := choices[0].Value, choices[len(choices)-1].Value
	return settingField[*B]{
		DeviceSettingsField: DeviceSettingsField{Key: key, Label: label, Min: minimum, Max: maximum, Choices: choices},
		read: func(b *B) (int, error) {
			value, err := read(b)
			return int(value), err
		},
		write: func(b *B, value int) error {
			if value < minimum || value > maximum {
				return fmt.Errorf("invalid value %d", value)
			}
			return write(b, V(value))
		},
	}
}

func (c controlEditor) fields() []settingField[*assignment.Assignment] {
	functionKey := c.key + "Function"
	fields := []settingField[*assignment.Assignment]{
		choiceControl(functionKey, c.label+" action", switchFunctions,
			(*assignment.Assignment).Function, (*assignment.Assignment).SetFunction),
		choiceControl(c.key+"Memory", "Memory target", memoryTargets,
			(*assignment.Assignment).MemoryTarget, (*assignment.Assignment).SetMemoryTarget),
		choiceControl(c.key+"Solo", "Solo mode", []DeviceSettingsChoice{
			{int(assignment.Toggle), "Toggle"}, {int(assignment.Moment), "Momentary"},
		}, (*assignment.Assignment).SoloMode, (*assignment.Assignment).SetSoloMode),
		choiceControl(c.key+"EQ", "Equalizer channels", []DeviceSettingsChoice{
			{int(assignment.ChannelA), "A"}, {int(assignment.ChannelB), "B"}, {int(assignment.BothChannels), "A + B"},
		}, (*assignment.Assignment).EQTarget, (*assignment.Assignment).SetEQTarget),
	}
	for index, function := range []assignment.Function{assignment.Memory, assignment.AmpSolo, assignment.EQ} {
		fields[index+1].VisibleWhen = &SettingCondition{Key: functionKey, Value: int(function)}
	}
	return fields
}

func (c controlEditor) systemFields() []deviceField {
	fields := []deviceField{deviceParameter(c.key+"Preference", c.label+" settings source",
		c.preference, system.PerMemory, system.SystemWide, preferenceChoices...)}
	for _, field := range c.fields() {
		fields = append(fields, liftSystemField(field,
			func(s system.Settings) (assignment.Assignment, error) { return s.Assignment(c.systemControl) },
			func(s system.Settings, block assignment.Assignment) error {
				return s.SetAssignment(c.systemControl, block)
			}))
	}
	return fields
}

const expFunctionKey = "expFunction"

var expFunctions = []DeviceSettingsChoice{
	{int(expression.Off), "Off"},
	{int(expression.AmpGain), "Amplifier Gain"},
	{int(expression.AmpLevel), "Amplifier Level"},
	{int(expression.SoloLevel), "Amplifier Solo Level"},
	{int(expression.SendLevel), "Effects Loop Send Level"},
	{int(expression.ReturnLevel), "Effects Loop Return Level"},
}

func expressionFields() []settingField[*expression.Block] {
	fields := []settingField[*expression.Block]{
		choiceControl(expFunctionKey, "Expression pedal function", expFunctions,
			(*expression.Block).Function, (*expression.Block).SetFunction),
	}
	for _, parameter := range []struct {
		function expression.Function
		key      string
		maximum  int
	}{
		{expression.AmpGain, "Gain", amp.MaxGain},
		{expression.AmpLevel, "Level", amp.MaxLevel},
		{expression.SoloLevel, "Solo", amp.MaxLevel},
		{expression.SendLevel, "Send", sendreturn.MaxLevel},
		{expression.ReturnLevel, "Return", sendreturn.MaxLevel},
	} {
		for _, end := range []struct {
			endpoint expression.Endpoint
			label    string
		}{
			{expression.Minimum, "Minimum"},
			{expression.Maximum, "Maximum"},
		} {
			fields = append(fields, settingField[*expression.Block]{
				DeviceSettingsField: DeviceSettingsField{
					Key: "exp" + parameter.key + end.label, Label: end.label,
					Min: expression.MinValue, Max: parameter.maximum,
					VisibleWhen: &SettingCondition{Key: expFunctionKey, Value: int(parameter.function)},
				},
				read: func(b *expression.Block) (int, error) {
					value, err := b.Value(parameter.function, end.endpoint)
					return int(value), err
				},
				write: func(b *expression.Block, value int) error {
					return b.Set(parameter.function, end.endpoint, value)
				},
			})
		}
	}
	return fields
}

func systemExpressionFields() []deviceField {
	fields := []deviceField{deviceParameter("expPreference", "Expression pedal settings source",
		system.ExpressionPreference, system.PerMemory, system.SystemWide, preferenceChoices...)}
	for _, field := range expressionFields() {
		fields = append(fields, liftSystemField(field, system.Settings.Expression, system.Settings.SetExpression))
	}
	return fields
}

func liftSystemField[B any](field settingField[*B], read func(system.Settings) (B, error), write func(system.Settings, B) error) deviceField {
	return deviceField{
		DeviceSettingsField: field.DeviceSettingsField,
		read: func(s system.Settings) (int, error) {
			block, err := read(s)
			if err != nil {
				return 0, err
			}
			return field.read(&block)
		},
		write: func(s system.Settings, value int) error {
			block, err := read(s)
			if err != nil {
				return err
			}
			if err := field.write(&block, value); err != nil {
				return err
			}
			return write(s, block)
		},
	}
}

var patchExpressionFields = expressionFields()

type patchControlEditor struct {
	control func(*bank.Patch) *assignment.Assignment
	fields  []settingField[*assignment.Assignment]
}

var patchControlEditors = []patchControlEditor{
	{downControl.memoryControl, downControl.fields()},
	{upControl.memoryControl, upControl.fields()},
	{ctl1Control.memoryControl, ctl1Control.fields()},
	{ctl2Control.memoryControl, ctl2Control.fields()},
}

func readPatchControls(patch *bank.Patch) map[string]int {
	values := make(map[string]int)
	for _, editor := range patchControlEditors {
		readControlFields(editor.control(patch), editor.fields, values)
	}
	readControlFields(patch.ExpressionPedal(), patchExpressionFields, values)
	return values
}

func readControlFields[B any](block B, fields []settingField[B], values map[string]int) {
	for _, field := range fields {
		if value, err := field.read(block); err == nil {
			values[field.Key] = value
		}
	}
}

func applyPatchControls(patch *bank.Patch, values map[string]int) error {
	remaining := len(values)
	for _, editor := range patchControlEditors {
		if err := writeControlFields(editor.control(patch), editor.fields, values, &remaining); err != nil {
			return err
		}
	}
	if err := writeControlFields(patch.ExpressionPedal(), patchExpressionFields, values, &remaining); err != nil {
		return err
	}
	if remaining != 0 {
		return fmt.Errorf("unknown memory control setting")
	}
	return nil
}

func writeControlFields[B any](block B, fields []settingField[B], values map[string]int, remaining *int) error {
	for _, field := range fields {
		value, ok := values[field.Key]
		if !ok {
			continue
		}
		current, err := field.read(block)
		if err != nil || current != value {
			if err := field.write(block, value); err != nil {
				return fmt.Errorf("%s: %w", field.Label, err)
			}
		}
		*remaining--
	}
	return nil
}
