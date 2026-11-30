# Device Settings property test

Run this opt-in campaign on Windows with Docker Desktop in Linux container mode, Node 24, Go, Wails, and the frontend dependencies installed. Supply a full IR-200 ALB backup with all nine Device Settings sections, the Bombadil 0.8.0 Linux x86-64 executable, and a PEM CA bundle that can verify the package registry used by Bombadil. Git for Windows includes a CA bundle at `mingw64/etc/ssl/certs/ca-bundle.crt` under its installation directory.

```powershell
node frontend/bombadil/run.mjs <ALB> <Linux Bombadil executable> <CA bundle>
```

The launcher builds the native Windows test app and opens an isolated copy of the backup using its test picker. Bombadil chooses the section order in the actual WebView2 renderer via a loopback relay. It checks tab selection and focus, reversible edits, range errors, output and EQ linking, and unsaved state. The launcher verifies that the copy is byte-for-byte unchanged. It prints the temporary directory that contains the copy and the trace. Pass that `bombadil.trace` path as a fourth argument to replay the same action order on a new copy.

Control edits dispatch DOM events inside WebView2. The campaign covers renderer behavior and Wails-backed loading. Use the desktop round-trip workflow for save, reopen, and file-level verification.
