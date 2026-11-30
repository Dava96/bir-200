# Device Settings property test

Run this opt-in campaign on Windows with Docker Desktop in Linux container mode, Node 24, Go, Wails, and the frontend dependencies installed. Supply a full IR-200 ALB backup with all nine Device Settings sections, the Bombadil 0.8.0 Linux x86-64 executable, and a PEM CA bundle that can verify the package registry used by Bombadil. Git for Windows includes a CA bundle at `mingw64/etc/ssl/certs/ca-bundle.crt` under its installation directory.

```powershell
node frontend/bombadil/run.mjs <ALB> <Linux Bombadil executable> <CA bundle>
```

The launcher builds the native Windows test app and opens an isolated copy of the backup using its test picker. Bombadil chooses the section order and samples interior numeric values in WebView2. Each run visits all nine tabs, exercises every select option and switch, and checks limits and invalid input for every numeric control. Global EQ checks both modes on both channels, including every frequency and Q option. The campaign also checks tab focus, output and EQ linking, and whether restoring values clears the draft.

The launcher verifies that the backup copy is byte-for-byte unchanged. It prints the directory containing the copy and `bombadil.trace`. Pass the trace path as a fourth argument to replay the same action order and samples on a new copy. Control edits dispatch DOM events inside WebView2. The [native round trip](../../README.md#deterministic-alb-round-trips) exercises save, reopen, and file verification.
