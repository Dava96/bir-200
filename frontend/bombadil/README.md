# Desktop property tests

Run this opt-in campaign on Windows with Docker Desktop in Linux container mode, Node 24, Go, Wails, and the frontend dependencies installed. Supply a full IR-200 ALB backup with two readable memories and the settings covered by the sweep, the Bombadil 0.8.0 Linux x86-64 executable, and a PEM CA bundle that can verify the package registry used by Bombadil. Git for Windows includes a CA bundle at `mingw64/etc/ssl/certs/ca-bundle.crt` under its installation directory.

```powershell
node frontend/bombadil/run.mjs <ALB> <Linux Bombadil executable> <CA bundle>
```

The launcher builds the native Windows test app and opens an isolated copy of the backup using its test picker. The specification has two phases.

- [Device Settings](specs/screens/device-settings.ts) coordinates coverage of the nine original tabs, every select option and switch, and valid and invalid numeric values. [Input](specs/screens/input.ts) covers profile selection and all ten levels, [Output Select](specs/screens/output-select.ts) covers A/B linking, and [Global EQ](specs/screens/global-eq.ts) covers both modes on both channels.
- [Workspace](specs/screens/workspace.ts) generates one action at a time from the current screen, selection, and draft. It can rename either of two memories, switch between them, and leave numeric, switch, and select edits pending across Phones, Expression Pedal Hold, and Other. After each action it checks the visible settings or patch names and dirty indicators, along with the shared unsaved status and Save availability. Coverage properties require switching memories with both a patch and a setting edited, keeping a mixed draft through the confirmation, and discarding a mixed draft back to the original values.

[The specification entry point](specs/index.ts) exports the generators and properties. [Shared controls](specs/support.ts) provide DOM actions for inputs such as numeric fields. The launcher copies the whole specification directory so relative imports resolve inside the container.

The launcher verifies that the backup copy is byte-for-byte unchanged. It prints the directory containing the copy and `bombadil.trace`. Pass the trace path as a fourth argument to replay the same campaign on a new copy. Use a trace from the same specification revision. The [native round trip](../../README.md#deterministic-alb-round-trips) exercises save, reopen, and file verification.

## Generated Device Settings workflows

```powershell
node frontend/bombadil/run.mjs --settings eq <ALB> <Linux Bombadil executable> <CA bundle>
```

Choose a profile based on the settings you want to combine.

| Profile | Device Settings tabs |
| --- | --- |
| `io` | Input, Output Select, Phones, USB |
| `eq` | Global EQ |
| `system` | Memory Extent, Expression Pedal Hold, Other, Modules |
| `assignments` | Down and Up Footswitches, External Footswitches, Expression Pedal |
| `midi` | MIDI Settings, MIDI Program Change Map |

Each run discovers the editable settings on the current tab. Selecting an input profile, EQ channel or type, assignment scope or memory, or MIDI program exposes more controls for Bombadil to choose. The run checks each previously observed field against its expected value after navigation or another edit. It must make an edit on every tab in the profile and revisit at least one draft after navigating away. Individual runs sample values and contexts. Use the focused sweeps for boundary and invalid-input coverage and the round trips for file persistence.

Use a full backup with readable settings for the selected profile. The assignments profile needs two readable memories. The launcher verifies the disposable ALB stays byte-for-byte unchanged. To replay a trace, supply the same profile and append the path to the trace.

## Adding a control or workflow

- Put control-specific validation in the closest sweep or regression spec. Exercise boundaries, rejected input, and keyboard behavior where they apply.
- Generated settings workflows pick up supported controls from the active tab. Register new tabs in [settings profiles](settings-profiles.json) and update [field discovery and context](specs/settings/fields.ts) when a setting introduces a new control type, range, or dependency. Add controls to [the mixed workspace](specs/screens/workspace-settings.ts) when they matter to a cross-screen flow.
- Track the expected effect independently from the displayed value. Check it after navigation or another edit, and add a coverage property when a particular combination must occur. Keep save/reopen and whole-file verification in the mixed and deterministic round-trip tests.

## Footswitch, expression pedal, and MIDI properties

```powershell
node frontend/bombadil/run.mjs --controls <ALB> <Linux Bombadil executable> <CA bundle>
```

The [controls specification](specs/controls.ts) requires a full backup with at least two readable memories, system and per-memory assignments, MIDI settings, and a MIDI Program Change Map. Bombadil varies section order, memories, assignment values, expression endpoints, MIDI routing, and program destinations. It checks that editing one memory or scope leaves the other values intact, an invalid expression endpoint is rejected, MIDI switches are independent, and edits to two program mappings can be reversed separately.

Each probe restores its original values and checks that the unsaved status clears and **Save to File** is disabled. A coverage property requires visiting all five sections, and the launcher compares the disposable ALB with the original byte for byte. Pass the trace as a fourth argument to replay the campaign on a fresh copy.

## Mixed patch and Device Settings round trip

```powershell
node frontend/bombadil/run.mjs --mixed <ALB> <Linux Bombadil executable> <CA bundle>
```

The [mixed specification](specs/mixed.ts) needs an ALB with at least two readable patches and a Headphone Volume setting. Bombadil edits the first patch name and Headphone Volume across the two screens. It checks that **Keep editing** preserves both drafts, **Discard changes** restores both original values, and **Save to File** persists both values after reopening. It also checks that the second patch stays unchanged when switching memories.

The launcher creates a separate disposable ALB and uses core to read the expected values from its baseline. After the campaign, core decodes the saved ALB and verifies both edited values, the complete file, and the original recovery copy. Pass a mixed trace as the fourth argument after the three input paths.

## Keyboard and focus

```powershell
node frontend/bombadil/run.mjs --keyboard <ALB> <Linux Bombadil executable> <CA bundle>
```

The [keyboard specification](specs/keyboard.ts) drives WebView2 with Bombadil's `TypeText` and `PressKey` actions. On Headphone Volume, it checks that Enter commits the value, Escape restores the last committed draft, and Tab moves focus to Headphone Surround and commits on blur. It also checks the discard dialog's initial focus, Tab containment, and whether focus returns to **Open backup** after **Keep editing**, **Escape**, and **Discard changes**.

This campaign delays the test picker so **Open backup** stays disabled long enough to exercise focus restoration after reopening. It leaves the disposable ALB unchanged. Pass a keyboard trace after the three input paths to replay it.

## Patch menu and confirmations

```powershell
node frontend/bombadil/run.mjs --patch-menu <ALB> <Linux Bombadil executable> <CA bundle>
```

The [patch menu specification](specs/patch-menu.ts) varies which memory it opens
and the order in which it cancels and confirms Duplicate, Paste, and Delete.
It checks menu names and states, keyboard navigation, focus inside each modal
and after dismissal, the patch count, and which memory gets a draft. Copy and
Paste use an isolated clipboard so the Windows clipboard stays available to
the user. The launcher configures a user IR in its disposable fixture. The
campaign checks that Copy Patch with User IRs appears for an active cabinet
selection, stays hidden for a linked cabinet's inactive channel, and can
be cancelled or confirmed before pasting into a bank with a matching IR.
The campaign discards every staged change, and the launcher checks
that the disposable ALB stays byte-for-byte unchanged. Append a trace path
after the three inputs to replay the same sequence.

## USB IR catalog and deferred reads

Run the USB IR campaign with the same inputs as the patch menu campaign.

```powershell
node frontend/bombadil/run.mjs --usb-irs <ALB> <Linux Bombadil executable> <CA bundle>
```

The campaign runs the connected editor against a fixture-backed device in the
native test app. It uses the same patch and IR fixture as the patch menu
campaign. The connected editor opens the catalog, assigns an IR in a patch
draft, cancels Copy Patch with User IRs, and copies settings before requesting
IR audio. The trace of device calls must show one catalog read, one audio read
for the chosen slot on confirmed copy, a full IR read when checking for a
matching slot on paste, and a full backup read on export.
The export must match the stored fixture byte for byte, including its IR
payloads. The draft remains pending until the campaign discards it.

The test uses an isolated clipboard and a disposable export path. Append
the trace path to replay the campaign on a fresh copy.
