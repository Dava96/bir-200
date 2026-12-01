package bankfile

import (
	"context"
	"errors"
	"fmt"
	"time"

	"github.com/Dava96/bir-200-core/backup"
	"github.com/Dava96/bir-200-core/bank"
	"github.com/Dava96/bir-200-core/ir"
	"github.com/Dava96/bir-200-core/pedal"
	"github.com/wailsapp/wails/v3/pkg/application"
	"gitlab.com/gomidi/midi/v2/drivers"
	"gitlab.com/gomidi/midi/v2/drivers/rtmididrv"
)

const deviceTimeout = 5 * time.Minute

type deviceSession struct {
	port           DevicePort
	wav            *pendingWAV
	preview        *livePreview
	needsReload    bool
	refreshWarning string
}

type DevicePort interface {
	Close() error
	ReadBackup(context.Context) (*backup.File, error)
	ReadEditor(context.Context, func(pedal.EditorProgress)) (*pedal.EditorSnapshot, error)
	ReadUserIR(context.Context, int) (ir.Slot, error)
	ReadUserIRs(context.Context) ([]ir.Slot, error)
	ReadLive(context.Context) (int, *bank.Patch, error)
	ReplaceLive(context.Context, int, bank.EncodedBlocks, bank.EncodedBlocks) error
	UpdateLiveAfterWrite(context.Context, []bank.EncodedBlocks, []bank.EncodedBlocks, *pedal.LivePatchChange) (int, error)
	RestoreBackup(context.Context, *backup.File) error
	WriteEditor(context.Context, *backup.File, *backup.File, []int) error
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

func (s *Service) setSession(next *session) error {
	if s.current != nil && s.current.device != nil && (next == nil || next.device != s.current.device) {
		if err := s.current.device.discardPreview(); err != nil {
			return err
		}
		_ = s.current.device.port.Close()
	}
	s.current = next
	if next != nil {
		s.closeApprovalRequired.Store(true)
	}
	return nil
}

func (s *Service) ServiceShutdown() error {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.current == nil || s.current.device == nil {
		return nil
	}
	err := errors.Join(s.current.device.discardPreview(), s.current.device.port.Close())
	s.current = nil
	return err
}

const DeviceLoadProgressEvent = "bankfile:device-load-progress"
const DeviceRestoreStartedEvent = "bankfile:device-restore-started"

func deviceLoadProgress() func(pedal.EditorProgress) {
	var lastUpdate time.Time
	return func(update pedal.EditorProgress) {
		const updateInterval = 50 * time.Millisecond
		if update.Loaded != update.Total && time.Since(lastUpdate) < updateInterval {
			return
		}
		lastUpdate = time.Now()
		application.Get().Event.Emit(DeviceLoadProgressEvent, update)
	}
}

func (s *Service) ConnectDevice(ctx context.Context) (*Summary, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	ctx, cancel := context.WithTimeout(ctx, deviceTimeout)
	defer cancel()
	progress := deviceLoadProgress()
	if s.current != nil && s.current.device != nil {
		if err := s.current.device.discardPreview(); err != nil {
			return nil, err
		}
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
	if err := s.setSession(&session{
		device:     device,
		file:       &backup.File{System: snapshot.System, MIDI: snapshot.MIDI, UserPatch: snapshot.UserPatch},
		irMetadata: snapshot.UserIRs,
	}); err != nil {
		return nil, err
	}
	return s.current.summary(), nil
}

func (s *Service) DisconnectDevice() string {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.current == nil || s.current.device == nil {
		return ""
	}
	if err := s.setSession(nil); err != nil {
		_ = s.current.device.port.Close()
		s.current = nil
		return fmt.Sprintf("Disconnected. The live preview could not be cleared: %v. Reselect the memory on the IR-200 to load its stored settings.", err)
	}
	return ""
}
