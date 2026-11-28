---
name: bir-200-ui-testing
description: Visually review BIR-200 desktop UI changes at multiple window sizes. Use whenever a change affects the visible interface, layout, controls, or interaction flow.
---

# BIR-200 UI/UX testing

Identify the changed screen and the user action it should support. Test that flow in the rendered app and inspect how it behaves when the window is resized.

## Choose the test surface

- Use the native Wails app for native dialogs, file and device workflows, window behavior, or anything that depends on the desktop runtime. Use a disposable copy of an ALB backup when a scenario edits or saves it.
- Use `npm --prefix frontend run dev` for browser previews of React and CSS. Use the URL Vite prints and check that the affected state is reachable on that surface. Use Wails for states that require the Go bindings.
- Record the platform and the measured dimensions. Browser viewport sizes are in CSS pixels. Native window sizes can include window chrome and vary with display scaling.

## Resize and review

Read the default and minimum window sizes from `main.go`. Cover these cases, using the listed dimensions as examples for the current configuration.

| Case | Example width × height |
| --- | --- |
| Minimum supported window | 680 × 460 |
| Default window | 1120 × 740 |
| Wide window | 1440 × 900 |
| Wide and short window | 1120 × 460 |

- For layout changes, also resize just below and above the relevant CSS or Mantine breakpoints that the app can reach. Drag or step through the intervening sizes to catch layouts that only fail between checkpoints. Use extra scaling or zoom checks when the change affects text density, truncation, or control sizing.
- At each size, inspect the first view and exercise the changed interaction. Check for clipping, overlap, horizontal overflow, awkward wrapping, and nested scrolling. Verify that the required actions remain reachable by pointer and keyboard, focus is visible, and overlays fit and dismiss correctly.
- Use states that can change the layout of the affected screen, such as empty and loaded backups, long patch names, unsaved edits, or open settings and dialogs. Check both light and dark when the change affects colours or contrast.
- Rerun the affected sizes and interaction after a fix. Run the repository checks in `AGENTS.md` alongside this visual review.

## Record the result

Capture a **Before** screenshot from the base revision and an **After** screenshot from the changed build. Match the screen, UI state, window size, theme, and scale. Use the default and tightest relevant sizes when the change affects layout. For an interaction, capture the same step in both versions and label what the reviewer should look for. When work has already started, use a separate checkout or build for the baseline so the in-progress changes stay intact.

For a GitHub PR, upload the screenshots using GitHub's attachment control and embed them in the PR description. Show them side by side or stack them in **Before**, then **After** order. Use descriptive alt text and give each pair a short caption with the dimensions and the difference to look for. Preview the PR to verify both images render. For a handoff without a PR, include the pair in the handoff.

List the surface, sizes tested, and result of the changed interaction. Keep screenshots and temporary test data outside the source tree. State any known issues, untested states, or concrete reason a baseline could not be captured.
