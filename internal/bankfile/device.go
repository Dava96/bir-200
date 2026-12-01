package bankfile

import (
	"context"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"reflect"
	"slices"
	"strings"
	"time"

	"github.com/Dava96/bir-200-core/backup"
	"github.com/Dava96/bir-200-core/bank"
	"github.com/Dava96/bir-200-core/ir"
	"github.com/Dava96/bir-200-core/ir/wav"
	"github.com/Dava96/bir-200-core/pedal"
	"github.com/Dava96/bir-200-core/system"
	"github.com/wailsapp/wails/v3/pkg/application"
	"gitlab.com/gomidi/midi/v2/drivers"
	"gitlab.com/gomidi/midi/v2/drivers/rtmididrv"
)

const deviceTimeout = 5 * time.Minute

type deviceSession struct {
	port           DevicePort
	wav            *pendingWAV
	needsReload    bool
	refreshWarning string
}

type WAVFile struct {
	Name   string `json:"name"`
	Stereo bool   `json:"stereo"`
}

type pendingWAV struct {
	name string
	data []byte
}

type DevicePort interface {
	Close() error
	ReadBackup(context.Context) (*backup.File, error)
	ReadEditor(context.Context, func(pedal.EditorProgress)) (*pedal.EditorSnapshot, error)
	ReadUserIR(context.Context, int) (ir.Slot, error)
	ReadUserIRs(context.Context) ([]ir.Slot, error)
	RefreshSelectedMemory(context.Context, []bank.EncodedBlocks, []bank.EncodedBlocks) error
	ReadMemory(context.Context, int) (*bank.Patch, error)
	RestoreBackup(context.Context, *backup.File) error
	SaveToMemory(context.Context, int, *bank.Patch) error
	ImportWAV(context.Context, int, string, []byte, int) error
}

type usbDevice struct {
	*pedal.Session
	driver drivers.Driver
}

func (d *usbDevice) Close() error {
	return errors.Join(d.Session.Close(), d.driver.Close())
}

func NewServiceWithDeviceIO(connect func() (DevicePort, error), chooseExport func() (string, error)) *Service {
	return &Service{connectDevice: connect, chooseExport: chooseExport}
}

func (s *Service) setSession(next *session) {
	if s.current != nil && s.current.device != nil && (next == nil || next.device != s.current.device) {
		_ = s.current.device.port.Close()
	}
	s.current = next
	if next != nil {
		s.closeApprovalRequired.Store(true)
	}
}

func (s *Service) ServiceShutdown() error {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.current == nil || s.current.device == nil {
		return nil
	}
	err := s.current.device.port.Close()
	s.current = nil
	return err
}

const DeviceLoadProgressEvent = "bankfile:device-load-progress"

func (s *Service) ConnectDevice(ctx context.Context) (*Summary, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	ctx, cancel := context.WithTimeout(ctx, deviceTimeout)
	defer cancel()
	var lastUpdate time.Time
	progress := func(update pedal.EditorProgress) {
		const updateInterval = 50 * time.Millisecond
		if update.Loaded != update.Total && time.Since(lastUpdate) < updateInterval {
			return
		}
		lastUpdate = time.Now()
		application.Get().Event.Emit(DeviceLoadProgressEvent, update)
	}
	if s.current != nil && s.current.device != nil {
		return s.loadDevice(ctx, s.current.device, progress)
	}
	connectDevice := connectUSBDevice
	if s.connectDevice != nil {
		connectDevice = s.connectDevice
	}
	port, err := connectDevice()
	if err != nil {
		return nil, err
	}
	device := &deviceSession{port: port}
	summary, err := s.loadDevice(ctx, device, progress)
	if err != nil {
		_ = port.Close()
	}
	return summary, err
}

func connectUSBDevice() (DevicePort, error) {
	driver, err := rtmididrv.New()
	if err != nil {
		return nil, fmt.Errorf("open USB MIDI driver: %w", err)
	}
	port, err := pedal.Connect(driver)
	if err != nil {
		_ = driver.Close()
		return nil, fmt.Errorf("connect to IR-200: %w. Check the USB cable and close other IR-200 editors", err)
	}
	return &usbDevice{Session: port, driver: driver}, nil
}

func (s *Service) loadDevice(ctx context.Context, device *deviceSession, progress func(pedal.EditorProgress)) (*Summary, error) {
	snapshot, err := device.port.ReadEditor(ctx, progress)
	if err != nil {
		return nil, fmt.Errorf("read IR-200: %w", err)
	}
	device.needsReload = false
	device.wav = nil
	s.setSession(&session{
		device:     device,
		file:       &backup.File{System: snapshot.System, MIDI: snapshot.MIDI, UserPatch: snapshot.UserPatch},
		irMetadata: snapshot.UserIRs,
	})
	return s.current.summary(), nil
}

func (s *Service) DisconnectDevice() {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.current != nil && s.current.device != nil {
		s.setSession(nil)
	}
}

func (s *session) saveDevice(edits []PatchEdit, order []int, settings DeviceSettingsEdit) error {
	s.device.refreshWarning = ""
	if s.device.needsReload {
		return fmt.Errorf("reload the IR-200 before writing again")
	}
	ctx, cancel := context.WithTimeout(context.Background(), deviceTimeout)
	defer cancel()
	for _, edit := range edits {
		if strings.HasPrefix(edit.Replacement, sharedBundlePrefix) {
			if err := s.loadUserIRs(ctx); err != nil {
				return err
			}
			break
		}
	}
	next, err := applyEdits(s.file, edits, order, settings)
	if err != nil {
		return err
	}
	if _, changed := settings.Values["usbMode"]; changed {
		oldMode, oldErr := s.file.System.Value(system.USBMode)
		newMode, newErr := next.System.Value(system.USBMode)
		if oldErr != nil || newErr != nil || oldMode != newMode {
			return fmt.Errorf("change USB mode on the IR-200 with USB disconnected")
		}
	}
	if reflect.DeepEqual(s.file.System, next.System) &&
		reflect.DeepEqual(s.file.MIDI, next.MIDI) &&
		reflect.DeepEqual(s.file.ImpulseResponseData, next.ImpulseResponseData) {
		if err := s.device.writeMemories(ctx, s.file, next); err != nil {
			return err
		}
		s.device.refreshMemory(ctx, s.file, next)
		s.file = next
		return nil
	}
	current, err := s.device.port.ReadBackup(ctx)
	if err != nil {
		return fmt.Errorf("read IR-200 before writing: %w", err)
	}
	if !mergeDeviceEdits(current, s.file, next) {
		return fmt.Errorf("the IR-200 changed since it was loaded. Reload it before writing")
	}
	if err := s.device.restore(ctx, current); err != nil {
		return err
	}
	s.device.refreshMemory(ctx, s.file, next)
	s.file = current
	return nil
}

func (d *deviceSession) refreshMemory(ctx context.Context, previous, written *backup.File) {
	if err := d.port.RefreshSelectedMemory(ctx, previous.UserPatch, written.UserPatch); err != nil {
		d.refreshWarning = fmt.Sprintf("Front-panel refresh skipped or unverified: %v", err)
	}
}

func (s *session) loadUserIRs(ctx context.Context) error {
	if s.device == nil || s.file.ImpulseResponseData != nil {
		return nil
	}
	slots, err := s.device.port.ReadUserIRs(ctx)
	if err != nil {
		return fmt.Errorf("read user IRs: %w", err)
	}
	if len(slots) != len(s.irMetadata) {
		return fmt.Errorf("the user IR slot count changed. Reload the IR-200 before continuing")
	}
	for index, slot := range slots {
		if irMetadata(slot) != s.irMetadata[index] {
			return fmt.Errorf("user IR slot %d changed. Reload the IR-200 before continuing", index+1)
		}
	}
	s.file.ImpulseResponseData = slots
	return nil
}

func (d *deviceSession) writeMemories(ctx context.Context, before, after *backup.File) error {
	type memoryWrite struct {
		patch  *bank.Patch
		memory int
	}
	var writes []memoryWrite
	for index, record := range after.UserPatch {
		if reflect.DeepEqual(record, before.UserPatch[index]) {
			continue
		}
		memory := index + 1
		current, err := d.port.ReadMemory(ctx, memory)
		if err != nil {
			return fmt.Errorf("read memory %03d before writing: %w", memory, err)
		}
		recordOnDevice, err := current.Encode()
		if err != nil {
			return fmt.Errorf("memory %03d: %w", memory, err)
		}
		if !reflect.DeepEqual(recordOnDevice, before.UserPatch[index]) {
			return fmt.Errorf("memory %03d changed since it was loaded. Reload the IR-200 before writing", memory)
		}
		patch, err := after.Patch(memory)
		if err != nil {
			return fmt.Errorf("memory %03d: %w", memory, err)
		}
		writes = append(writes, memoryWrite{patch: patch, memory: memory})
	}
	for _, write := range writes {
		if err := d.port.SaveToMemory(ctx, write.memory, write.patch); err != nil {
			return d.writeFailure(fmt.Errorf("memory %03d: %w", write.memory, err))
		}
	}
	return nil
}

func mergeDeviceEdits(dst, before, after *backup.File) bool {
	return mergeEditedEntries(dst.UserPatch, before.UserPatch, after.UserPatch) &&
		mergeEditedEntries(dst.ImpulseResponseData, before.ImpulseResponseData, after.ImpulseResponseData) &&
		mergeEditedBlocks(dst.System, before.System, after.System) &&
		mergeEditedBlocks(dst.MIDI, before.MIDI, after.MIDI)
}

func mergeEditedEntries[T any](dst, before, after []T) bool {
	for index, entry := range after {
		if reflect.DeepEqual(before[index], entry) {
			continue
		}
		if !reflect.DeepEqual(dst[index], before[index]) {
			return false
		}
		dst[index] = entry
	}
	return true
}

func mergeEditedBlocks(dst, before, after map[string][]string) bool {
	for key, block := range after {
		if slices.Equal(before[key], block) {
			continue
		}
		if !slices.Equal(dst[key], before[key]) {
			return false
		}
		dst[key] = block
	}
	return true
}

func (d *deviceSession) restore(ctx context.Context, file *backup.File) error {
	if err := d.port.RestoreBackup(ctx, file); err != nil {
		return d.writeFailure(err)
	}
	return nil
}

func (d *deviceSession) writeFailure(err error) error {
	d.needsReload = true
	return fmt.Errorf("IR-200 write failed: %w. Reload the IR-200 to check which changes were applied", err)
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
	ctx, cancel := context.WithTimeout(ctx, deviceTimeout)
	defer cancel()
	if err := s.current.device.restore(ctx, file); err != nil {
		return nil, err
	}
	opened, err := s.loadDevice(ctx, s.current.device, nil)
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
	data, err := file.Encode()
	if err != nil {
		return err
	}
	const backupMode = 0600
	output, err := os.OpenFile(path, os.O_WRONLY|os.O_CREATE|os.O_EXCL, backupMode)
	if err != nil {
		return err
	}
	_, writeErr := output.Write(data)
	if err := errors.Join(writeErr, output.Sync(), output.Close()); err != nil {
		return errors.Join(err, os.Remove(path))
	}
	return nil
}
