package main

import (
	"context"
	"errors"
	"fmt"
	"os"
	"strconv"

	"github.com/Dava96/bir-200-core/backup"
	"github.com/Dava96/bir-200-core/ir"
	"github.com/Dava96/bir-200-core/pedal"
	"github.com/Dava96/bir-200/internal/bankfile"
)

type bombadilDevice struct {
	bankfile.DevicePort
	file  *backup.File
	trace string
}

func setupBombadilUSB(fixture, trace, export string) (*bankfile.Service, error) {
	if export == "" {
		return nil, fmt.Errorf("the USB campaign requires a disposable export path")
	}
	data, err := os.ReadFile(fixture)
	if err != nil {
		return nil, err
	}
	file, err := backup.Decode(data)
	if err != nil {
		return nil, err
	}
	return bankfile.NewServiceWithDeviceIO(
		func() (bankfile.DevicePort, error) { return &bombadilDevice{file: file, trace: trace}, nil },
		func() (string, error) { return export, nil },
	), nil
}

func (d *bombadilDevice) Close() error {
	return nil
}

func (d *bombadilDevice) ReadEditor(_ context.Context, progress func(pedal.EditorProgress)) (*pedal.EditorSnapshot, error) {
	if err := d.record("catalog"); err != nil {
		return nil, err
	}
	metadata := make([]pedal.UserIRMetadata, len(d.file.ImpulseResponseData))
	for index, slot := range d.file.ImpulseResponseData {
		if slot == nil {
			continue
		}
		metadata[index].Name, _ = slot.Name()
		metadata[index].Filename, _ = slot.Filename()
	}
	total := len(d.file.UserPatch) + len(metadata)
	if progress != nil {
		progress(pedal.EditorProgress{Loaded: total, Total: total})
	}
	return &pedal.EditorSnapshot{
		System: d.file.System, MIDI: d.file.MIDI, UserPatch: d.file.UserPatch, UserIRs: metadata,
	}, nil
}

func (d *bombadilDevice) ReadUserIR(_ context.Context, slot int) (ir.Slot, error) {
	if err := d.record("ir:" + strconv.Itoa(slot)); err != nil {
		return nil, err
	}
	if slot < 1 || slot > len(d.file.ImpulseResponseData) {
		return nil, fmt.Errorf("invalid user IR slot %d", slot)
	}
	return d.file.ImpulseResponseData[slot-1], nil
}

func (d *bombadilDevice) ReadUserIRs(context.Context) ([]ir.Slot, error) {
	return d.file.ImpulseResponseData, d.record("all-irs")
}

func (d *bombadilDevice) ReadBackup(context.Context) (*backup.File, error) {
	return d.file, d.record("backup")
}

func (d *bombadilDevice) record(event string) error {
	const permissions = 0600
	trace, err := os.OpenFile(d.trace, os.O_CREATE|os.O_APPEND|os.O_WRONLY, permissions)
	if err != nil {
		return err
	}
	_, err = fmt.Fprintln(trace, event)
	return errors.Join(err, trace.Close())
}
