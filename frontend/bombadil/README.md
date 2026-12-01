# Desktop property tests

Run this opt-in campaign on Windows with Docker Desktop in Linux container mode, Node 24, Go, Wails, and the frontend dependencies installed. Supply a full IR-200 ALB backup with the settings covered by the sweep, the Bombadil 0.8.0 Linux x86-64 executable, and a PEM CA bundle that can verify the package registry used by Bombadil. Git for Windows includes a CA bundle at `mingw64/etc/ssl/certs/ca-bundle.crt` under its installation directory.

```powershell
node frontend/bombadil/run.mjs <ALB> <Linux Bombadil executable> <CA bundle>
```

The launcher builds the native Windows test app and opens an isolated copy of the backup using its test picker. The specification has two phases.

- [Device Settings](specs/screens/device-settings.ts) coordinates coverage of the nine original tabs, every select option and switch, and valid and invalid numeric values. [Input](specs/screens/input.ts) covers profile selection and all ten levels, [Output Select](specs/screens/output-select.ts) covers A/B linking, and [Global EQ](specs/screens/global-eq.ts) covers both modes on both channels.
- [Workspace](specs/screens/workspace.ts) generates one action at a time from the current screen, tab, and draft. Headphone Volume and LCD Contrast edits accumulate across two tabs. Bombadil's native click actions navigate between Device Settings and Patches. Between actions, a property checks the visible setting against the draft, along with unsaved status and whether Save is enabled. Coverage properties require the campaign to carry a draft with both edits into Patches and to discard a draft through the desktop confirmation.

[The specification entry point](specs/index.ts) exports the generators and properties. [Shared controls](specs/support.ts) provide DOM actions for inputs such as numeric fields. The launcher copies the whole specification directory so relative imports resolve inside the container.

The launcher verifies that the backup copy is byte-for-byte unchanged. It prints the directory containing the copy and `bombadil.trace`. Pass the trace path as a fourth argument to replay the same campaign on a new copy. Use a trace from the same specification revision. The [native round trip](../../README.md#deterministic-alb-round-trips) exercises save, reopen, and file verification.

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
