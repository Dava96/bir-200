//go:build !windows

package bankfile

import (
	"context"
	"os/exec"
	"path/filepath"
	"runtime"
)

func revealBackupFile(ctx context.Context, path string) error {
	if runtime.GOOS == "darwin" {
		return exec.CommandContext(ctx, "/usr/bin/open", "-R", path).Run()
	}
	return exec.CommandContext(ctx, "xdg-open", filepath.Dir(path)).Run()
}
