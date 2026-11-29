---
name: bir-200-repository-boundary
description: Decide whether BIR-200 changes belong in the Wails desktop app or bir-200-core. Use when designing, implementing, or reviewing backup, patch, device, IR, or response features that cross the UI and library boundary.
---

# BIR-200 repository boundary

## Core owns IR-200 behavior

- Decode, encode, read, validate, verify, and update ALB backups. Implement safe replacement, external-change detection, and recovery copies.
- Define patch and parameter types, ranges, and edit semantics, including how linked channels affect edits. Own device protocols, reads, writes, and verification.
- Own reusable IR-200 calculations, including offline response estimates from draft settings. Keep calibration assets, generation tools, provenance, and model tests with the implementation. A calculation can belong in core even when it uses no file or connected device.
- Accept domain types and return domain results or errors that callers can use without a desktop session, Wails, or UI labels.

## Desktop owns the workflow

- Handle native dialogs, paths selected by the user, editing sessions, unsaved drafts, save timing, and recovery location policy. Call core to carry out file and device operations and report the results.
- Keep Wails bindings and presentation data at the desktop boundary. Translate drafts into core inputs and domain results into graphs, controls, and user-facing status. An offline preview can use the current draft directly.
- Choose how to display channels. Let core determine the effect of an edit on stored values. When hardware semantics are uncertain, preserve existing stored values until the behavior is established.

## Apply the split

1. Check the desktop's pinned core revision and upstream core before creating an API. Reuse the existing operation when it covers the behavior.
2. If an API is missing, implement and test it in core. Use a temporary local module replacement for joint development if needed. Update the desktop dependency to the revision that exposes the API once it is available.
3. In review, trace an edit from the UI through the binding to the core operation. Flag desktop code that encodes a file format, device rule, parameter rule, or calibration model. Keep draft handling, display choices, and operation timing in the desktop.
