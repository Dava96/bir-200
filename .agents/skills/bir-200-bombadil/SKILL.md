---
name: bir-200-bombadil
description: Add, extend, or diagnose Bombadil campaigns for the BIR-200 Windows desktop app. Use for generated WebView2 interaction sequences, draft and focus properties, and replayable UI regressions.
---

# Extend BIR-200 Bombadil coverage

Start with the [campaign instructions](../../../frontend/bombadil/README.md) and the existing specification for the affected flow. Use the project's launcher to exercise the native Wails app through WebView2. It creates a disposable ALB, an isolated WebView profile, and a trace. The test picker supplies a fixture path. Use the [UI testing](../bir-200-ui-testing/SKILL.md) and [accessibility](../bir-200-accessibility/SKILL.md) review for changes to the rendered app or flows that depend on Windows dialogs, native window behavior, or assistive technology.

## Choose the property

- Describe one observable failure first. Examples include a draft leaking into another memory, a rejected edit changing the saved file, or focus falling to the page body after reopen.
- Use the [settings sweep and workspace exploration](../../../frontend/bombadil/specs/index.ts) for reversible edits and draft retention. Use the [mixed save campaign](../../../frontend/bombadil/specs/mixed.ts) for atomic patch and global-setting persistence. Use the [keyboard campaign](../../../frontend/bombadil/specs/keyboard.ts) for commit, cancellation, and focus behavior. Extend the closest campaign when it shares the fixture and the same rules about writes.
- For persistence, pair the reopened UI assertions with the [patch round-trip skill](../bir-200-patch-roundtrip/SKILL.md). Use core to read the baseline and verify the intended values, the complete saved ALB, and any original recovery copy. Reversible campaigns verify that the disposable ALB stays byte-for-byte unchanged.

## Design small, replayable actions

- Generate actions permitted by the extracted screen, selection, and operation state. Use one action per interaction where practical so Bombadil can vary the order. Keep a prescribed sequence for a specific regression or a prerequisite such as opening the fixture.
- Use Bombadil's native `Click`, `PressKey`, and `TypeText` actions when the behavior depends on user input. Use [checked custom actions](../../../frontend/bombadil/specs/support.ts) for setup, live DOM assertions, and transitions that need to wait for Wails. Prefer accessible names, roles, and stable memory IDs when locating controls. Resolve controls again after reopening because Mantine input IDs can change.
- Track expected values from the baseline and the generated actions. Check visible values and shared status such as Save availability with an invariant. Add a bounded `eventually` property when reaching a specific scenario matters, such as carrying a mixed draft across screens. This distinguishes failure to reach the scenario from failure of its behavior.
- For keyboard checks, read the live input's `.value` and `document.activeElement`. Check commit and cancellation by observing the draft, and check focus after the destination is present and enabled. The discard regression uses a delayed test picker because dialog dismissal can finish before the Open backup button becomes focusable.
- Keep distinct workflows in modules and use tables for controls with the same behavior. Export action generators and properties from the top-level specification. The launcher copies the specification tree, so keep relative imports within that tree.

## Verify and iterate

- Run the affected campaign and `wails3 task check`. When fixing a regression, exercise the same property against the failing build or a targeted test condition when available.
- Replay the trace on a fresh copy of the same fixture with the same campaign and options. Keep the fixture hash, app and spec revisions, Bombadil and WebView2 versions, and viewport with a failure that needs investigation. Use the trace's actions and screenshots to locate the first divergent step.
- Run additional isolated campaigns when the outcome depends on generated order. Each run needs its own process, profile, and fixture. Run launchers sequentially in the same checkout because they rebuild shared Vite assets.
- The current Bombadil v0.8.0 launcher uses `browser test-external`. Its replay works against the native WebView2 target. The documented `browser fuzz` and `browser shrink` launch their own browser, and the terminal driver exercises terminal applications. Use repeated external runs for this desktop target.

See the official [state-machine example](https://antithesishq.github.io/bombadil/browser/3.7.5-state-machine-counter.html), [browser actions](https://antithesishq.github.io/bombadil/browser/5.2.3-antithesishqbombadilbrowser.html), and [replay guide](https://antithesishq.github.io/bombadil/browser/4.1-reproducing-violations.html) when adding a new generator or property.
