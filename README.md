# BIR-200

[![Latest release](https://img.shields.io/github/v/release/Dava96/bir-200)](https://github.com/Dava96/bir-200/releases/latest)
[![Total release downloads](https://img.shields.io/github/downloads/Dava96/bir-200/total)](https://github.com/Dava96/bir-200/releases/latest)
[![CI and release](https://github.com/Dava96/bir-200/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/Dava96/bir-200/actions/workflows/ci.yml)
[![Build Windows](https://github.com/Dava96/bir-200/actions/workflows/build-windows.yml/badge.svg?branch=main)](https://github.com/Dava96/bir-200/actions/workflows/build-windows.yml)
[![Build macOS](https://github.com/Dava96/bir-200/actions/workflows/build-macos.yml/badge.svg?branch=main)](https://github.com/Dava96/bir-200/actions/workflows/build-macos.yml)
[![Bombadil desktop tests](https://github.com/Dava96/bir-200/actions/workflows/bombadil.yml/badge.svg?branch=main)](https://github.com/Dava96/bir-200/actions/workflows/bombadil.yml)
[![Discord](https://img.shields.io/badge/Discord-BIR--200%20Community-5865F2?logo=discord&logoColor=white)](https://discord.gg/ZVdCc2Mm6f)

BIR-200 is an independent desktop patch editor and librarian for the BOSS IR-200. Change amp models, cabinets, effects, and device settings in an `.alb` backup or directly over USB MIDI. Back up and restore the pedal, share patches, or upload WAV cabinet impulse responses. [BIR-200 Core](https://github.com/Dava96/bir-200-core) handles backup files and device communication.

## Watch the demos

### Edit an ALB backup

Open an IR-200 backup, rename a patch, adjust amp gain, and edit the headphone volume. The video also shows how to save the edits and reopen the original recovery copy.

https://github.com/user-attachments/assets/e4a61fe7-a23f-454f-be37-423104168bb5

### Edit a connected IR-200

Change a patch's amp and cabinet over USB MIDI. Write the patch to the pedal, export an `.alb` backup, restore the original backup, and upload a WAV impulse response to an empty user IR slot.

https://github.com/user-attachments/assets/1daf6642-dd7d-4d85-9227-925fa5e4166f

### Share a patch

Copy a patch to the clipboard and send the complete text. The recipient copies the text and selects **Paste** on a destination memory. Choose **Copy Patch with User IRs** to include the patch's user IRs.

To share several patches, open an `.alb` backup or connect the IR-200 and choose **Export** in the patch list. Select the patches, decide whether to include their user IRs, and choose **Save patch file**. To apply a patch set, choose **Import**, review the destination memories, and stage the changes. Choose **Save to File** for a backup or **Write to IR-200** for a connected pedal.

https://github.com/user-attachments/assets/3ffb1427-a467-4b6f-9f90-43445df520be

## Get the app

Download the latest release for your platform.

| Platform | Latest download |
| --- | --- |
| Windows x64 | [Windows release assets](https://github.com/Dava96/bir-200/releases/latest) |
| macOS with Apple silicon | [macOS arm64 app](https://github.com/Dava96/bir-200/releases/latest/download/bir-200-macos-arm64.zip) |
| macOS with Intel | [macOS x64 app](https://github.com/Dava96/bir-200/releases/latest/download/bir-200-macos-amd64.zip) |

The macOS builds use an ad hoc signature and have no notarization. [Release notes](https://github.com/Dava96/bir-200/releases/latest) · [Build from source](#build-from-source)

## Edit a backup

1. Select **Open backup** and choose an `.alb` file from BOSS IR Loader.
2. Select a memory to edit a patch or open **Device Settings** to edit settings in the backup. An asterisk marks pending changes.
3. Select **Save to File** to write the pending changes to the open backup.

The first save creates a byte-for-byte recovery copy beside the original file. Later saves in the same session keep that copy. Select **Recovery copy** to view its location or reopen it read-only. If the backup changes on disk while you edit it, reopen the file before saving again.

## Edit a connected pedal

BIR-200 has been tested on a BOSS IR-200 running firmware **1.10 0150**.

1. Connect the IR-200 by USB. If its USB mode is **VENDOR**, install the BOSS IR-200 driver.
2. Select **Connect via USB**. Wait for the progress bar to finish reading stored patches, settings, and user IR slot details.
3. Edit patches or settings, then select **Write to IR-200** to apply pending changes. You can copy, paste, duplicate, and reorder patches in a connected session.

To hear edits as you make them, select the same memory in BIR-200 and on the pedal. Patch controls update the pedal's temporary edit buffer. **Write to IR-200** saves pending changes to memory. Edits to other memories, replacement patches, and device settings are staged until you write them. Unsaved front-panel edits pause live preview.

| If you want to | Use the **Device** menu |
| --- | --- |
| Save the pedal's stored state to a file | **Export backup (.alb)…** |
| Restore stored patches, global settings, and user impulse responses (IRs) | **Restore backup (.alb)…**. Use a complete backup with the same USB mode as the pedal. |
| Replace the audio in a user IR slot | **Import WAV impulse response…** |
| Pick up changes made on the front panel | **Reload from IR-200** |
| Close the USB session | **Disconnect** |

## Build from source

Install Go 1.27.4 or later, Node.js 24 with npm, and the native requirements for Wails v3. On Windows, add the Go binary directory and a MinGW-w64 C and C++ toolchain to `PATH`. The USB MIDI driver needs `cgo`. [Wails prerequisites](https://v3.wails.io/getting-started/installation/)

From the repository root, run the following commands. The first line uses PowerShell syntax. On macOS, use `export CGO_ENABLED=1` instead.

```powershell
$env:CGO_ENABLED = '1'
go install github.com/wailsapp/wails/v3/cmd/wails3@v3.0.0
go install github.com/golangci/golangci-lint/v2/cmd/golangci-lint@v2.15.0
npm --prefix frontend ci
wails3 dev
```

Use `wails3 build` to bundle the frontend and build the executable in `bin/`. On Windows, the executable is `BIR-200 Editor.exe`. On macOS, install the Xcode command line tools for the native build. The app uses the public version of Core pinned in `go.mod`. Go downloads and verifies it using `go.sum`. [Module dependencies](go.mod)

## Contribute

Open a pull request against `main` with a description of the change and how you verified it. Keep your branch up to date with `main`, resolve review conversations, and get one approving review from a maintainer. New commits dismiss stale approvals.

- Run `wails3 task check` to regenerate the TypeScript bindings and run frontend checks, Go lint, vet, and tests.
- Run `npm --prefix frontend run format` to format frontend changes.
- For Markdown changes, install Vale 3.29.0 and run `vale --no-global sync` followed by `vale --no-global .` from the repository root. [Vale release](https://github.com/vale-cli/vale/releases/tag/v3.29.0)
- Use the desktop property tests for state, keyboard, or focus scenarios. [Bombadil guide](frontend/bombadil/README.md)

Wails starts in `main.go` and provides the native window, dialogs, and bindings. Desktop editing sessions live in `internal/bankfile/`. The React shell is in `frontend/src/app/`, and feature components are in `frontend/src/features/`. Core owns the backup format, patch validation, and pedal protocol. [BIR-200 Core](https://github.com/Dava96/bir-200-core)

## Deterministic ALB round trips

Run the save-and-reopen tests on Windows after installing the build prerequisites. The runner uses disposable backups and an isolated WebView2 profile. It drives the native app, saves edits, restarts the app, verifies reopened controls, and uses Core to compare the complete backup.

```powershell
wails3 task test:roundtrip
node frontend/roundtrip/run.mjs --domain eq --profile full
node frontend/roundtrip/run.mjs --domain device-settings
```

The default smoke profile runs representative values for `amp`, `noise`, `loop`, `cabinet`, `eq`, `ambience`, and Device Settings. The full patch profile checks every supported value. Device Settings covers scalar controls and both Global EQ modes on each channel. It also verifies that the recovery copy opens read-only and stays byte-for-byte unchanged. The runner prints the output directory and saves a screenshot if a UI check fails.

The runner uses the pinned Core version. To test a local Core checkout, set `BIR200_CORE_DIR` and use a Go workspace if you also want the desktop build to use that checkout.

### Verify on a physical IR-200

Run hardware tests locally on Windows with WebView2, the BOSS MIDI driver, and `cgo` enabled. Use the Core runner to capture the pedal state into a fresh backup. Build the desktop assets with `wails3 task frontend:build`, then pass that backup to the desktop runner with `--baseline` and a fresh directory with `--output`. Run the Core runner's `pedal` command with `-write-device` against each generated patch-domain directory. The Core runner writes and reads back the edited banks, then restores and verifies the original state. [Capture and restore instructions](https://github.com/Dava96/bir-200-core/tree/main/tools/patch-roundtrip#verify-with-a-physical-ir-200)

## CI and releases

GitHub Actions builds Windows x64 and macOS apps for Apple silicon and Intel on pull requests and pushes to `main`. Open a successful build run to download its artifact. Checks also cover documentation, frontend code, Go, dependencies, and two native WebView2 campaigns with Bombadil. The ALB workflow runs smoke tests on pull requests and before publishing a release. Pushes to `main` run the full matrix. To run the ALB workflow on demand, choose a profile and optionally specify a different Core revision in **Actions**. [GitHub Actions](https://github.com/Dava96/bir-200/actions)

GitHub release publication requires `BIR200_BUILD_ENABLED` to be `true`. Pushing a version tag such as `v0.1.0` publishes the Windows executable, both macOS app archives, and generated release notes after the builds and checks pass.
