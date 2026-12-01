package bankfile

import (
	"context"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"reflect"
	"strings"

	"github.com/Dava96/bir-200-core/backup"
	"github.com/Dava96/bir-200-core/ir/wav"
	"github.com/wailsapp/wails/v3/pkg/application"
)

type WAVFile struct {
	Name   string `json:"name"`
	Stereo bool   `json:"stereo"`
}

type pendingWAV struct {
	name string
	data []byte
}

func (s *Service) ImportDeviceBackup(ctx context.Context) (*Summary, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.current == nil || s.current.device == nil {
		return nil, fmt.Errorf("connect the IR-200 first")
	}
	path, err := pickBackupFor("Restore a backup to the IR-200")
	if err != nil && err.Error() == "cancelled by user" {
		return nil, nil
	}
	if err != nil || path == "" {
		return nil, err
	}
	data, err := os.ReadFile(path)
	if err != nil {
		return nil, fmt.Errorf("read backup: %w", err)
	}
	file, err := backup.Decode(data)
	if err != nil {
		return nil, fmt.Errorf("decode backup: %w", err)
	}
	if err := s.current.device.discardPreview(); err != nil {
		return nil, err
	}
	ctx, cancel := context.WithTimeout(ctx, deviceTimeout)
	defer cancel()
	application.Get().Event.Emit(DeviceRestoreStartedEvent)
	if err := s.current.device.restore(ctx, file); err != nil {
		return nil, err
	}
	opened, err := s.loadDevice(ctx, s.current.device, deviceLoadProgress())
	if err != nil {
		s.current.device.needsReload = true
		return nil, fmt.Errorf("backup restored. Reload the IR-200: %w", err)
	}
	return opened, nil
}

func (s *Service) ChooseDeviceWAV() (*WAVFile, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.current == nil || s.current.device == nil {
		return nil, fmt.Errorf("connect the IR-200 first")
	}
	device := s.current.device
	if device.needsReload {
		return nil, fmt.Errorf("reload the IR-200 before importing an IR")
	}
	device.wav = nil
	app := application.Get()
	path, err := app.Dialog.OpenFile().
		AttachToWindow(app.Window.Current()).
		SetTitle("Import a WAV impulse response").
		AddFilter("WAV impulse response", "*.wav").
		PromptForSingleSelection()
	if err != nil && err.Error() == "cancelled by user" {
		return nil, nil
	}
	if err != nil || path == "" {
		return nil, err
	}
	data, err := os.ReadFile(path)
	if err != nil {
		return nil, fmt.Errorf("read WAV: %w", err)
	}
	parsed, err := wav.Parse(data)
	if err != nil {
		return nil, fmt.Errorf("read WAV: %w", err)
	}
	name := filepath.Base(path)
	device.wav = &pendingWAV{name: name, data: data}
	return &WAVFile{Name: name, Stereo: parsed.Stereo()}, nil
}

func (s *Service) ImportDeviceWAV(ctx context.Context, slot, channel int) (*Summary, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.current == nil || s.current.device == nil {
		return nil, fmt.Errorf("connect the IR-200 first")
	}
	device := s.current.device
	if device.needsReload || device.wav == nil {
		return nil, fmt.Errorf("choose a WAV file before importing")
	}
	file := device.wav
	device.wav = nil
	ctx, cancel := context.WithTimeout(ctx, deviceTimeout)
	defer cancel()
	if slot < 1 || slot > len(s.current.irMetadata) {
		return nil, fmt.Errorf("choose a user IR slot")
	}
	current, err := device.port.ReadUserIR(ctx, slot)
	if err != nil {
		return nil, fmt.Errorf("read user IR slot %d: %w", slot, err)
	}
	loaded := s.current.file.ImpulseResponseData
	if irMetadata(current) != s.current.editorIRMetadata()[slot-1] ||
		(loaded != nil && !reflect.DeepEqual(current, loaded[slot-1])) {
		return nil, fmt.Errorf("the selected user IR slot changed. Reload the IR-200 before importing")
	}
	if err := device.discardPreview(); err != nil {
		return nil, err
	}
	if err := device.port.ImportWAV(ctx, slot, file.name, file.data, channel); err != nil {
		return nil, device.writeFailure(err)
	}
	opened, err := s.loadDevice(ctx, device, nil)
	if err != nil {
		device.needsReload = true
		return nil, fmt.Errorf("WAV imported. Reload the IR-200: %w", err)
	}
	return opened, nil
}

func (s *Service) ExportDeviceBackup(ctx context.Context) (string, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.current == nil || s.current.device == nil {
		return "", fmt.Errorf("connect the IR-200 first")
	}
	chooseExport := chooseDeviceBackupExport
	if s.chooseExport != nil {
		chooseExport = s.chooseExport
	}
	path, err := chooseExport()
	if err != nil && err.Error() == "cancelled by user" {
		return "", nil
	}
	if err != nil || path == "" {
		return "", err
	}
	if !strings.EqualFold(filepath.Ext(path), ".alb") {
		return "", fmt.Errorf("use an .alb extension for the exported backup")
	}
	ctx, cancel := context.WithTimeout(ctx, deviceTimeout)
	defer cancel()
	file, err := s.current.device.port.ReadBackup(ctx)
	if err != nil {
		return "", fmt.Errorf("read IR-200 for export: %w", err)
	}
	if err := exportBackup(path, file); err != nil {
		return "", fmt.Errorf("export backup: %w", err)
	}
	return path, nil
}

func chooseDeviceBackupExport() (string, error) {
	app := application.Get()
	return app.Dialog.SaveFileWithOptions(&application.SaveFileDialogOptions{
		Title:                "Export a backup from the IR-200",
		Filename:             "IR-200.alb",
		Window:               app.Window.Current(),
		CanCreateDirectories: true,
		Filters:              []application.FileFilter{{DisplayName: "IR-200 backup", Pattern: "*.alb"}},
	}).PromptForSingleSelection()
}

func exportBackup(path string, file *backup.File) error {
	current, err := os.ReadFile(path)
	if err == nil {
		_, err = file.ReplaceFile(path, current, nil)
		return err
	}
	if !errors.Is(err, os.ErrNotExist) {
		return err
	}
	return file.CreateFile(path)
}
