package main

import (
	"embed"
	"log"

	"github.com/Dava96/bir-200/internal/bankfile"
	"github.com/wailsapp/wails/v3/pkg/application"
	"github.com/wailsapp/wails/v3/pkg/events"
)

//go:embed all:frontend/dist
var assets embed.FS

func main() {
	const windowWidth = 1120
	const windowHeight = 740
	const minWindowWidth = 680
	const minWindowHeight = 460
	editor := &bankfile.Service{}
	app := application.New(application.Options{
		Name:        "BIR-200",
		Description: "Desktop editor and patch librarian for the BOSS IR-200",
		Services: []application.Service{
			application.NewService(editor),
		},
		Assets: application.AssetOptions{
			Handler: application.AssetFileServerFS(assets),
		},
		Mac: application.MacOptions{
			ApplicationShouldTerminateAfterLastWindowClosed: true,
		},
		ShouldQuit: func() bool {
			return bankfile.ConfirmDiscard(editor, application.Get().Window.Current())
		},
	})

	window := app.Window.NewWithOptions(application.WebviewWindowOptions{
		Title:     "BIR-200",
		URL:       "/",
		Width:     windowWidth,
		Height:    windowHeight,
		MinWidth:  minWindowWidth,
		MinHeight: minWindowHeight,
	})
	window.RegisterHook(events.Common.WindowClosing, func(event *application.WindowEvent) {
		if !bankfile.ConfirmDiscard(editor, window) {
			event.Cancel()
		}
	})

	if err := app.Run(); err != nil {
		log.Fatal(err)
	}
}
