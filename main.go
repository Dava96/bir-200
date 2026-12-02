package main

import (
	"embed"
	"log"

	"github.com/Dava96/bir-200-core/pedal"
	"github.com/Dava96/bir-200/internal/bankfile"
	"github.com/Dava96/bir-200/internal/responsepreview"
	"github.com/wailsapp/wails/v3/pkg/application"
	"github.com/wailsapp/wails/v3/pkg/events"
)

//go:embed all:frontend/dist
var assets embed.FS

func main() {
	run(&bankfile.Service{}, application.WindowsOptions{})
}

func run(editor *bankfile.Service, windows application.WindowsOptions) {
	const windowWidth = 1120
	const windowHeight = 740
	const minWindowWidth = 680
	const minWindowHeight = 460
	const closeRequested = "bankfile:close-requested"
	windows.DisabledFeatures = append(windows.DisabledFeatures, "msWebView2EnableMinimalWindow")
	application.RegisterEvent[application.Void](closeRequested)
	application.RegisterEvent[pedal.EditorProgress](bankfile.DeviceLoadProgressEvent)
	application.RegisterEvent[application.Void](bankfile.DeviceRestoreStartedEvent)
	canClose := func() bool {
		if !bankfile.CloseNeedsApproval(editor) {
			return true
		}
		application.Get().Event.Emit(closeRequested)
		return false
	}
	app := application.New(application.Options{
		Name:        "BIR-200",
		Description: "Desktop editor and patch librarian for the BOSS IR-200",
		Windows:     windows,
		Services: []application.Service{
			application.NewService(editor),
			application.NewService(&responsepreview.Service{}),
		},
		Assets: application.AssetOptions{
			Handler: application.AssetFileServerFS(assets),
		},
		Mac: application.MacOptions{
			ApplicationShouldTerminateAfterLastWindowClosed: true,
		},
		ShouldQuit: canClose,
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
		if !canClose() {
			event.Cancel()
		}
	})

	if err := app.Run(); err != nil {
		log.Fatal(err)
	}
}
