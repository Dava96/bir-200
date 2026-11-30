package main

import (
	"log"
	"os"
	"testing"

	"github.com/Dava96/bir-200/internal/bankfile"
	"github.com/wailsapp/wails/v3/pkg/application"
)

func TestMain(m *testing.M) {
	fixture := os.Getenv("BIR200_TEST_ALB")
	if fixture == "" {
		m.Run()
		return
	}
	port := os.Getenv("BIR200_TEST_CDP_PORT")
	profile := os.Getenv("BIR200_TEST_WEBVIEW_PROFILE")
	if port == "" || profile == "" {
		log.Fatal("the runner must supply a debug port and isolated WebView profile")
	}
	editor := bankfile.NewServiceWithPicker(func() (string, error) { return fixture, nil })
	go func() {
		var command [1]byte
		if _, err := os.Stdin.Read(command[:]); err == nil {
			editor.ConfirmClose()
		}
	}()
	run(editor, application.WindowsOptions{
		WebviewUserDataPath: profile,
		AdditionalBrowserArgs: []string{
			"--remote-debugging-address=127.0.0.1",
			"--remote-debugging-port=" + port,
		},
	})
}
