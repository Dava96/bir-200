# Test desktop behavior with Bombadil

Run these opt-in tests on Windows. Bombadil drives the native BIR-200 app through WebView2 and checks draft state, keyboard behavior, and file persistence. [Desktop build prerequisites](../../README.md#build-from-source)

## Run the hosted workflow

The Bombadil workflow runs the keyboard and mixed save campaigns against the native Windows app. It imports a Windows Subsystem for Linux version 1 distribution to run Bombadil on the same runner as WebView2. The job uses the public fixture from the pinned Core module. A failed run uploads any recorded traces. [Bombadil workflow](../../.github/workflows/bombadil.yml)

## Prepare the inputs

- Run Docker Desktop in Linux container mode. Install Node.js 24, Go, Wails, and the frontend dependencies.
- Provide a complete IR-200 `.alb` with at least two readable memories and settings for the chosen campaign.
- Download the Bombadil 0.8.0 Linux x86-64 executable and provide a certificate authority bundle in PEM format that can verify the package registry. Git for Windows includes a bundle at `mingw64/etc/ssl/certs/ca-bundle.crt` under its installation directory.

## Run a campaign

From the desktop repository root, pass the backup, Bombadil executable, and certificate bundle. Replace the example paths with yours.

```powershell
node frontend/bombadil/run.mjs 'C:/tests/source.alb' 'C:/tests/bombadil' 'C:/tests/ca-bundle.crt'
```

Add the campaign option before the three input paths.

| Option | What it checks |
| --- | --- |
| Default | Sweeps Device Settings controls, then checks patch renames and drafts across memories and settings screens. |
| `--settings PROFILE` | Generates edits across related Device Settings tabs and verifies that drafts survive navigation. |
| `--controls` | Checks assignment scope, expression limits, MIDI settings, and independent program-map edits. |
| `--mixed` | Edits a patch name and Headphone Volume, then checks **Keep editing**, **Discard changes**, and save and reopen. |
| `--keyboard` | Checks numeric commit and cancel, tab order, and focus during and after the discard dialog. |
| `--patch-menu` | Exercises Duplicate, Paste, Delete, and Copy Patch with User IRs, including confirmations and keyboard focus. |
| `--usb-irs` | Checks when the connected editor reads the user IR catalog, selected IR audio, all slots, and the complete backup. |

The launcher builds the Windows test app and opens a disposable copy of the backup through the test file picker. It prints the artifact directory, which contains the copied backup and `bombadil.trace`. Read-only campaigns verify that the copied backup stays byte-for-byte unchanged. The mixed save campaign uses Core to verify the written values, the complete saved file, and the recovery copy.

## Choose a settings profile

For example, add `--settings eq` before the input paths to exercise Global EQ.

| Profile | Device Settings tabs |
| --- | --- |
| `io` | Input, Output Select, Phones, and USB |
| `eq` | Global EQ |
| `system` | Memory Extent, Expression Pedal Hold, Other, and Modules |
| `assignments` | Down and Up Footswitches, External Footswitches, and Expression Pedal |
| `midi` | MIDI Settings and MIDI Program Change Map |

The workflow discovers editable controls on each tab. Selecting a profile, channel, assignment scope, or program can expose additional controls. It checks previously observed values after navigation or another edit, edits every tab in the profile, and revisits at least one draft. These runs sample combinations. Use the focused sweeps for boundaries and rejected input, and the round trips for file persistence. [ALB round trips](../../README.md#deterministic-alb-round-trips)

## Replay a failure

Use the same specification revision, backup, campaign option, and settings profile. Append the path to `bombadil.trace` after the three input paths. The launcher replays the trace against a fresh copy.

## Extend a campaign

Put validation cases in the closest existing specification. Cover boundary values, rejected input, and keyboard interaction where relevant. Track expected values independently of the displayed values. Add a coverage property if a sequence must exercise a specific interaction.

Start with the specification entry point and shared controls. For new Device Settings tabs or control types, update the settings profiles and field discovery. Use the workspace settings helpers for edits that span screens. [Specification entry point](specs/index.ts) · [Shared controls](specs/support.ts) · [Settings profiles](settings-profiles.json) · [Field discovery](specs/settings/fields.ts) · [Workspace settings](specs/screens/workspace-settings.ts)

The focused specifications cover individual workflows. [Controls](specs/controls.ts) · [Mixed save](specs/mixed.ts) · [Keyboard](specs/keyboard.ts) · [Patch menu](specs/patch-menu.ts) · [USB IR catalog](specs/usb-irs.ts)
