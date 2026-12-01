package bankfile

import (
	"github.com/Dava96/bir-200-core/backup"
	"github.com/Dava96/bir-200-core/cabinet"
)

type CabSettings struct {
	OutputMode cabinet.OutputMode `json:"outputMode"`
	Adjust     int                `json:"adjust"`
	A          CabChannel         `json:"a"`
	B          CabChannel         `json:"b"`
	Linked     bool               `json:"linked"`
}

type CabChannel struct {
	Selection cabinet.Selection `json:"selection"`
	MicLevel  int               `json:"micLevel"`
	DirectMix int               `json:"directMix"`
}

type CabOption struct {
	Value    cabinet.Selection `json:"value"`
	Label    string            `json:"label"`
	Group    string            `json:"group"`
	Filename string            `json:"filename"`
}

func readCab(block *cabinet.Block) (*CabSettings, error) {
	linked, err := block.Linked()
	if err != nil {
		return nil, err
	}
	a, err := readCabChannel(block, cabinet.A)
	if err != nil {
		return nil, err
	}
	b, err := readCabChannel(block, cabinet.B)
	if err != nil {
		return nil, err
	}
	outputMode, err := block.OutputMode()
	if err != nil {
		return nil, err
	}
	adjust, err := block.Adjust()
	if err != nil {
		return nil, err
	}
	return &CabSettings{A: a, B: b, Linked: linked, OutputMode: outputMode, Adjust: int(adjust)}, nil
}

func readCabChannel(block *cabinet.Block, channel cabinet.Channel) (CabChannel, error) {
	selection, err := block.Selection(channel)
	if err != nil {
		return CabChannel{}, err
	}
	micLevel, err := block.MicLevel(channel)
	if err != nil {
		return CabChannel{}, err
	}
	directMix, err := block.DirectMix(channel)
	if err != nil {
		return CabChannel{}, err
	}
	return CabChannel{Selection: selection, MicLevel: int(micLevel), DirectMix: int(directMix)}, nil
}

func (c CabSettings) apply(block *cabinet.Block) error {
	block.SetLinked(c.Linked)
	if err := block.SetOutputMode(c.OutputMode); err != nil {
		return err
	}
	if err := block.SetAdjust(c.Adjust); err != nil {
		return err
	}
	if err := c.A.apply(block, cabinet.A); err != nil {
		return err
	}
	return c.B.apply(block, cabinet.B)
}

func (c CabChannel) apply(block *cabinet.Block, channel cabinet.Channel) error {
	if err := block.SetSelection(channel, c.Selection); err != nil {
		return err
	}
	if err := block.SetMicLevel(channel, c.MicLevel); err != nil {
		return err
	}
	return block.SetDirectMix(channel, c.DirectMix)
}

func factoryCabinetOptions() []CabOption {
	options := []CabOption{{Value: cabinet.Thru, Label: cabinet.Thru.String(), Group: "Factory"}}
	for value := cabinet.FirstFactory; value <= cabinet.LastFactory; value++ {
		options = append(options, CabOption{Value: value, Label: value.String(), Group: "Factory"})
	}
	return options
}

func cabinetOptions(file *backup.File) []CabOption {
	options := factoryCabinetOptions()
	for i, slot := range file.ImpulseResponseData {
		if slot == nil {
			continue
		}
		if i < cabinet.UserImpulseResponseCount {
			options = append(options, userIROption(file, i+1))
		}
	}
	return options
}

func (s *session) cabOptions() []CabOption {
	if s.file.ImpulseResponseData != nil || s.device == nil {
		return cabinetOptions(s.file)
	}
	options := factoryCabinetOptions()
	for index, slot := range s.irMetadata {
		if slot.Filename != "" {
			options = append(options, slotCabOption(index+1, slot.Name, slot.Filename))
		}
	}
	return options
}

func userIROption(file *backup.File, number int) CabOption {
	slot := irMetadata(file.ImpulseResponseData[number-1])
	return slotCabOption(number, slot.Name, slot.Filename)
}

func slotCabOption(number int, name, filename string) CabOption {
	value, _ := cabinet.UserImpulseResponse(number)
	label := value.String()
	if name != "" {
		label += " · " + name
	}
	return CabOption{Value: value, Label: label, Group: "User IRs", Filename: filename}
}

func (c *CabSettings) Block() (*cabinet.Block, error) {
	if c == nil {
		return nil, nil
	}
	var block cabinet.Block
	if err := c.apply(&block); err != nil {
		return nil, err
	}
	return &block, nil
}
