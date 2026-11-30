# BIR-200

An independent desktop editor and patch librarian for the BOSS IR-200, built with Go, Wails, React, TypeScript, and Mantine. The editor can browse an `.alb` bank, edit Amp and Cab settings, and save multiple patch edits to the opened file. Patch, backup format, and device operations live in [bir-200-core](https://github.com/Dava96/bir-200-core).

Select **Open backup** to load a bank. Asterisks identify unsaved patches and sections. **Save to File** writes the pending edits. The **Recovery copy** control shows where the original was saved and can open it for inspection.

## Development

Install Go 1.27.4, Node.js 24 or newer with npm, and the [native prerequisites for Wails v3](https://v3.wails.io/getting-started/installation/). Make sure the Go binary install directory is on your PATH.

The pinned core module is private. Use Git HTTPS credentials with read access to `Dava96/bir-200-core` and add `github.com/Dava96/bir-200-core` to your `GOPRIVATE` setting. If you use GitHub CLI for Git credentials, run `gh auth setup-git` after signing in. See the [Go private module setup](https://go.dev/ref/mod#private-modules).

```sh
go install github.com/wailsapp/wails/v3/cmd/wails3@v3.0.0
go install github.com/golangci/golangci-lint/v2/cmd/golangci-lint@v2.15.0
npm --prefix frontend ci
wails3 dev
```

- `wails3 task check` generates TypeScript bindings and runs TypeScript, Oxlint, Oxfmt, golangci-lint, Go vet, and Go tests.
- `wails3 build` builds the frontend and embeds it in the desktop executable in `bin/`.
- `npm --prefix frontend run format` formats frontend source and configuration with Oxfmt.

Wails provides the native window, dialogs, Go bindings, and asset hosting. Vite handles React hot reload during development and produces the web assets for the desktop build.

## Deterministic patch round trips

Run the Windows desktop test with an isolated WebView profile and disposable ALB files. Set `BIR200_CORE_DIR` to a core checkout that contains the shared matrix and verifier. The native test substitutes the file picker with the fixture path. The editor, Wails bindings, save, and reopen run normally.

```powershell
$env:BIR200_CORE_DIR = 'C:/path/to/bir-200-core'
wails3 task test:roundtrip
node frontend/roundtrip/run.mjs --domain eq --profile full
```

The domains are `amp`, `noise`, `loop`, `cabinet`, `eq`, and `ambience`. The default runs the smoke profile for each domain independently. The full profile checks every supported value for that domain. Each domain saves, restarts, verifies all reopened controls, and runs core's independent ALB byte comparison. The runner prints the output directory and saves a screenshot if UI verification fails.

The **Patch round-trip tests** workflow runs the domains in separate Windows jobs. Supply an exact core commit for a reproducible cross-repository run. To test a physical pedal, capture its backup using the core tool, pass its path to the desktop runner with `--baseline`, then use the core hardware verifier on the resulting domain directory. See the [core tool instructions](https://github.com/Dava96/bir-200-core/tree/main/tools/patch-roundtrip).

## CI and releases

GitHub Actions runs the project checks and scans Go and npm dependencies on pull requests from branches in this repository and pushes to `main`. The same checks run on demand from the Actions tab. The workflow skips fork and Dependabot pull requests because they lack access to the private core credential.

Before the first run, add `CORE_READ_TOKEN` under **Settings → Secrets and variables → Actions** in this repository. Use a fine-grained GitHub token restricted to `Dava96/bir-200-core` with **Contents: Read-only** access.

Executable builds, artifact uploads, and releases are paused by default. To resume them, set the `BIR200_BUILD_ENABLED` repository variable to `true` under **Settings → Secrets and variables → Actions → Variables**. With builds enabled, pushing a version tag such as `v0.1.0` publishes a GitHub release with the unsigned Windows x64 executable and generated release notes.

## Layout

- `main.go` wires the Wails app, window, assets, and services.
- `internal/bankfile/` adapts the native file picker and core's backup reader for the desktop UI. Future device workflows can have their own packages.
- `frontend/src/app/` assembles the Mantine UI. `frontend/src/features/` groups components by desktop workflow.

## Planned save behavior

- **Save to File** writes the current edits to the opened .alb file.
- **Save to Pedal** writes the current patch to the indicated memory on the connected pedal.
- **Save All** saves to both destinations. Track each result independently so a partial failure identifies which destination still needs saving.

## File recovery

When a bank opens, retain a byte-for-byte backup of the original file before permitting the first overwrite. Keep that opening snapshot across repeated saves. Use a distinct backup for each editing session so reopening a bank cannot overwrite an earlier recovery copy. Make the backup location visible and allow the user to reopen it for recovery. If backup creation fails, keep the bank available for inspection and preserve the original file.

For file saves, finish writing a temporary file in the destination directory before replacing the opened bank.
