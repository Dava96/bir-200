package main

import (
	"embed"
	"log"

	"github.com/Dava96/bir-200/internal/bankfile"
	"github.com/wailsapp/wails/v3/pkg/application"
)

//go:embed all:frontend/dist
var assets embed.FS

func main() {
	app := application.New(application.Options{
		Name:        "BIR-200",
		Description: "Desktop editor and patch librarian for the BOSS IR-200",
		Services: []application.Service{
			application.NewService(&bankfile.Service{}),
		},
		Assets: application.AssetOptions{
			Handler: application.AssetFileServerFS(assets),
		},
		Mac: application.MacOptions{
			ApplicationShouldTerminateAfterLastWindowClosed: true,
		},
	})

	app.Window.NewWithOptions(application.WebviewWindowOptions{
		Title: "BIR-200",
		URL:   "/",
	})

	if err := app.Run(); err != nil {
		log.Fatal(err)
	}
}
