# BIR-200

An independent desktop editor and patch librarian for the BOSS IR-200, built with Go, Wails, React, TypeScript, and Mantine. The editor can browse an `.alb` bank, edit Amp and Cab settings, and save multiple patch edits to the opened file. Patch, backup format, and device operations live in [bir-200-core](https://github.com/Dava96/bir-200-core).

Select **Open backup** to load a bank. Asterisks identify unsaved patches and sections. **Save to File** writes the pending edits. The **Recovery copy** control shows where the original was saved and can open it for inspection.

Connect the pedal over USB and select **Connect via USB** to load its stored patches and device settings. Edit them in the usual screens, then select **Write to IR-200** to commit pending changes. The connection bar shows progress as the editor reads memories and user IR slot details.

When a write changes the memory selected on the pedal, BIR-200 recalls that same memory to refresh the pedal display. This uses the pedal’s MIDI receive settings and program map. Unsaved front-panel edits are preserved, and the app reports when a recall was skipped.

Patch copy, paste, duplicate, and reorder work in a connected session.

The **Device** menu can export the pedal's stored data to an `.alb` file, restore a complete `.alb` to the pedal, and import a WAV impulse response into a user IR slot. It can also reload the pedal after front-panel changes or disconnect the session. A full restore replaces stored patches, global settings, and user IRs. The backup and pedal must use the same USB mode.

## Development

Install Go 1.27.4, Node.js 24 or newer with npm, and the [native prerequisites for Wails v3](https://v3.wails.io/getting-started/installation/). Make sure the Go binary install directory is on your PATH.

The USB MIDI driver uses CGO. On Windows, put a MinGW-w64 C and C++ toolchain on PATH and enable CGO with `$env:CGO_ENABLED = '1'`.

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

On Windows, BIR-200 disables WebView2's minimal window feature to work around an eyedropper regression in Runtime 158. Microsoft reports a fix in Runtime 159. [WebView2 issue #5825](https://github.com/MicrosoftEdge/WebView2Feedback/issues/5825)

## Deterministic ALB round trips

Run the Windows desktop test with an isolated WebView profile and disposable ALB files. The runner uses the pinned Core module. Set `BIR200_CORE_DIR` to use a local Core checkout. The native test substitutes the file picker with the fixture path. The editor, Wails bindings, save, and reopen run normally.

```powershell
wails3 task test:roundtrip
node frontend/roundtrip/run.mjs --domain eq --profile full
node frontend/roundtrip/run.mjs --domain device-settings
```

The patch domains are `amp`, `noise`, `loop`, `cabinet`, `eq`, and `ambience`. The default runs the smoke profile for each domain independently. The full profile checks every supported value for that domain. Each domain saves, restarts, verifies all reopened controls, and runs core's independent ALB byte comparison. The runner prints the output directory and saves a screenshot if UI verification fails.

The local default and hosted matrix also exercise Device Settings. Its save-and-reopen test covers all scalar controls and every Global EQ parameter in both modes on each channel. It checks that the original recovery copy opens read-only and remains byte-for-byte unchanged, and uses Core to verify the entire saved ALB.

The **Patch round-trip tests** workflow runs smoke tests on pull requests and before publishing a release. Pushes to `main` run the full matrix. For a manual hosted run, select the profile and optionally supply a different Core revision.

To run the hardware mode, connect the IR-200 to a Windows x64 runner labeled `ir200`. Run the agent in an interactive Windows session with WebView2, the BOSS MIDI driver, and a C/C++ compiler for CGO available. From **Actions → Patch round-trip tests**, dispatch from `main` with **hardware** enabled and leave **core_ref** empty. The job captures the pedal, edits and reopens the desktop files, then loads, independently verifies, and restores each domain in sequence. Backups stay under `%LOCALAPPDATA%\BIR-200\hardware-tests` on the runner. See the [Core tool instructions](https://github.com/Dava96/bir-200-core/tree/main/tools/patch-roundtrip).

## CI and releases

GitHub Actions runs the project checks and scans Go and npm dependencies on pull requests from branches in this repository and pushes to `main`. The same checks run on demand from the Actions tab. The workflow skips fork and Dependabot pull requests because they lack access to the private core credential.

Before the first run, add `CORE_READ_TOKEN` under **Settings → Secrets and variables → Actions** in this repository. Use a fine-grained GitHub token restricted to `Dava96/bir-200-core` with **Contents: Read-only** access.

Executable builds, artifact uploads, and releases are paused by default. To resume them, set the `BIR200_BUILD_ENABLED` repository variable to `true` under **Settings → Secrets and variables → Actions → Variables**. With builds enabled, pushing a version tag such as `v0.1.0` publishes a GitHub release with the unsigned Windows x64 executable and generated release notes.

## Layout

- `main.go` wires the Wails app, window, assets, and services.
- `internal/bankfile/` manages desktop editing sessions backed by a local file or a USB-connected pedal.
- `frontend/src/app/` assembles the Mantine UI. `frontend/src/features/` groups components by desktop workflow.

## File recovery

When a bank opens, retain a byte-for-byte backup of the original file before permitting the first overwrite. Keep that opening snapshot across repeated saves. Use a distinct backup for each editing session so reopening a bank cannot overwrite an earlier recovery copy. Make the backup location visible and allow the user to reopen it for recovery. If backup creation fails, keep the bank available for inspection and preserve the original file.

For file saves, finish writing a temporary file in the destination directory before replacing the opened bank.
