package main

import (
	"log"
	"os"
	"testing"
	"time"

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
	const pickerDelay = 200 * time.Millisecond
	delayPicker := os.Getenv("BIR200_TEST_DELAY_PICKER") == "1"
	editor := bankfile.NewServiceWithPicker(func() (string, error) {
		if delayPicker {
			time.Sleep(pickerDelay)
		}
		return fixture, nil
	})
	if trace := os.Getenv("BIR200_TEST_USB_IR_READS"); trace != "" {
		var err error
		editor, err = setupBombadilUSB(fixture, trace, os.Getenv("BIR200_TEST_USB_EXPORT"))
		if err != nil {
			log.Fatal(err)
		}
	}
	go func() {
		var command [1]byte
		if _, err := os.Stdin.Read(command[:]); err == nil {
			if err := editor.ConfirmClose(false); err != nil {
				log.Print(err)
			}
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
