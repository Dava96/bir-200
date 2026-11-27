package bankfile

import (
	"fmt"
	"os"
	"path/filepath"

	"github.com/Dava96/bir-200-core/backup"
	"github.com/wailsapp/wails/v3/pkg/application"
)

type Service struct{}

type Summary struct {
	Name           string `json:"name"`
	Device         string `json:"device"`
	FormatRevision string `json:"formatRevision"`
	PatchCount     int    `json:"patchCount"`
}

func (*Service) Open() (*Summary, error) {
	app := application.Get()
	path, err := app.Dialog.OpenFile().
		AttachToWindow(app.Window.Current()).
		SetTitle("Open an IR-200 backup").
		AddFilter("IR-200 backup", "*.alb").
		PromptForSingleSelection()
	if err != nil {
		if err.Error() == "cancelled by user" {
			return nil, nil
		}
		return nil, fmt.Errorf("open backup dialog: %w", err)
	}
	if path == "" {
		return nil, nil
	}

	data, err := os.ReadFile(path)
	if err != nil {
		return nil, fmt.Errorf("read backup: %w", err)
	}
	file, err := backup.Decode(data)
	if err != nil {
		return nil, fmt.Errorf("decode backup: %w", err)
	}

	return &Summary{
		Name:           filepath.Base(path),
		Device:         file.Device,
		FormatRevision: file.FormatRevision,
		PatchCount:     len(file.UserPatch),
	}, nil
}
