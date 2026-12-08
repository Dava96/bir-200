package bankfile

import (
	"context"
	"errors"
	"os/exec"
	"syscall"
)

func revealBackupFile(ctx context.Context, path string) error {
	cmd := exec.CommandContext(ctx, "explorer.exe")
	cmd.SysProcAttr = &syscall.SysProcAttr{CmdLine: `explorer.exe /select,"` + path + `"`}
	var exit *exec.ExitError
	if err := cmd.Run(); err != nil && !errors.As(err, &exit) {
		return err
	}
	return ctx.Err()
}
