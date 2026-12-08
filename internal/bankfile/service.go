package bankfile

import (
	"context"
	"fmt"
	"os"
	"path/filepath"
	"sync"
	"sync/atomic"
	"time"

	"github.com/Dava96/bir-200-core/backup"
	"github.com/wailsapp/wails/v3/pkg/application"
)

const backupRevealTimeout = 10 * time.Second

type Service struct {
	chooseFile            func() (string, error)
	chooseExport          func() (string, error)
	connectDevice         func() (DevicePort, error)
	mu                    sync.Mutex
	current               *session
	closeApprovalRequired atomic.Bool
}

type Summary struct {
	DeviceSettings DeviceSettings   `json:"deviceSettings"`
	Signal         SignalOptions    `json:"signal"`
	Name           string           `json:"name"`
	Path           string           `json:"path"`
	SelectedMemory int              `json:"selectedMemory"`
	ReadOnly       bool             `json:"readOnly"`
	Connected      bool             `json:"connected"`
	Patches        []PatchRow       `json:"patches"`
	PatchNames     PatchNameLimits  `json:"patchNames"`
	CabOptions     []CabOption      `json:"cabOptions"`
	UserIRSlots    []UserIRSlot     `json:"userIRSlots"`
	AmpModels      []AmpOption      `json:"ampModels"`
	GainModes      []GainModeOption `json:"gainModes"`
	GainMax        int              `json:"gainMax"`
	AmpLevelMax    int              `json:"ampLevelMax"`
	CabLevelMax    int              `json:"cabLevelMax"`
}

func NewServiceWithPicker(chooseFile func() (string, error)) *Service {
	return &Service{chooseFile: chooseFile}
}

func pickBackup() (string, error) {
	return pickBackupFor("Open an IR-200 backup")
}

func pickBackupFor(title string) (string, error) {
	app := application.Get()
	return app.Dialog.OpenFile().
		AttachToWindow(app.Window.Current()).
		SetTitle(title).
		AddFilter("IR-200 backup", "*.alb").
		PromptForSingleSelection()
}

func (s *Service) Open() (*Summary, error) {
	chooseFile := pickBackup
	if s.chooseFile != nil {
		chooseFile = s.chooseFile
	}
	path, err := chooseFile()
	if err != nil {
		if err.Error() == "cancelled by user" {
			return nil, nil
		}
		return nil, fmt.Errorf("open backup dialog: %w", err)
	}
	if path == "" {
		return nil, nil
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.open(path, false)
}

func (s *Service) OpenRecovery() (*Summary, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.current == nil || s.current.recoveryPath == "" {
		return nil, fmt.Errorf("no recovery copy in this session")
	}
	return s.open(s.current.recoveryPath, true)
}

func (s *Service) RevealBackup() error {
	s.mu.Lock()
	if s.current == nil || s.current.path == "" || s.current.device != nil {
		s.mu.Unlock()
		return fmt.Errorf("no local backup is open")
	}
	path := s.current.path
	s.mu.Unlock()
	if _, err := os.Stat(path); err != nil {
		return fmt.Errorf("access backup: %w", err)
	}
	ctx, cancel := context.WithTimeout(context.Background(), backupRevealTimeout)
	defer cancel()
	if err := revealBackupFile(ctx, path); err != nil {
		return fmt.Errorf("open backup location: %w", err)
	}
	return nil
}

func (s *Service) open(path string, readOnly bool) (*Summary, error) {
	path, err := filepath.EvalSymlinks(path)
	if err != nil {
		return nil, fmt.Errorf("resolve backup path: %w", err)
	}
	data, err := os.ReadFile(path)
	if err != nil {
		return nil, fmt.Errorf("read backup: %w", err)
	}
	file, err := backup.Decode(data)
	if err != nil {
		return nil, fmt.Errorf("decode backup: %w", err)
	}

	if err := s.setSession(&session{path: path, file: file, contents: data, readOnly: readOnly}); err != nil {
		return nil, err
	}
	return s.current.summary(), nil
}

func (s *Service) Patch(memory int) (*PatchView, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.current == nil {
		return nil, fmt.Errorf("open a backup or connect the IR-200 first")
	}
	patch, err := s.current.file.Patch(memory)
	if err != nil {
		return nil, fmt.Errorf("read memory %03d: %w", memory, err)
	}
	return readPatch(patch), nil
}

func (s *Service) Save(edits []PatchEdit, order []int, device DeviceSettingsEdit) (SaveResult, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.current == nil || s.current.readOnly {
		return SaveResult{}, fmt.Errorf("open an editable backup or connect the IR-200 first")
	}
	err := s.current.save(edits, order, device)
	result := SaveResult{RecoveryPath: s.current.recoveryPath}
	if err != nil {
		result.Failure = err.Error()
	} else {
		result.Patches = s.current.patchRows()
		result.DeviceSettings = s.current.deviceSettings()
		result.CabOptions = s.current.cabOptions()
		if s.current.device != nil {
			result.Warning = s.current.device.refreshWarning
		}
		result.UserIRSlots = s.current.userIRSlots()
	}
	return result, nil
}

func CloseNeedsApproval(s *Service) bool {
	return s.closeApprovalRequired.Load()
}

func (s *Service) ConfirmClose(skipPreviewCleanup bool) error {
	s.mu.Lock()
	var err error
	if s.current != nil && s.current.device != nil {
		if skipPreviewCleanup {
			s.current.device.preview = nil
		} else {
			err = s.current.device.discardPreview()
		}
	}
	s.mu.Unlock()
	if err != nil {
		return err
	}
	if s.closeApprovalRequired.Swap(false) {
		application.Get().Quit()
	}
	return nil
}
