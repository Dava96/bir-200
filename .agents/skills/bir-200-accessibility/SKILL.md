---
name: bir-200-accessibility
description: Review accessibility of BIR-200's rendered UI. Use for every user-visible change to a desktop screen, control, layout, feedback state, or interaction.
---

# BIR-200 accessibility review

Start with the affected user flow and include its relevant success, error, and disabled states. Use the native Wails application for system dialogs, window focus, and other desktop behavior. A Vite preview can cover the web UI, but use the desktop app when the check depends on the Wails runtime or how assistive technology sees the desktop window. Use a disposable ALB copy for edits and saves.

## Exercise the changed flow

- **Keyboard and focus.** Complete the flow with the keyboard. Check Tab and Shift+Tab order, focus visibility, and whether a sticky area or scroll container obscures focus. Use the expected keys for each widget, such as arrows for patch rows and sliders, and Space or Enter to activate buttons. Verify that a modal takes focus, keeps it within the dialog, dismisses safely, and returns focus to its trigger or a sensible fallback.
- **Names, roles, and values.** Inspect the accessibility tree for meaningful labels, headings, roles, and selected, disabled, and expanded states. Check icon-only buttons and make sure the knob and slider expose a meaningful name, current value, and range. When semantics, custom controls, or announcements change, exercise the flow with an available screen reader in the native app and note what it actually announces.
- **Feedback and errors.** Check that users can identify the active patch and section, tell when edits are unsaved, and understand save failures or read-only recovery status. For dynamic status or validation changes, verify that feedback is announced at the right time and associated with the affected control where applicable. Include text or another cue when colour communicates meaning.
- **Contrast and scaling.** For affected colours or control styles, verify text, meaningful control boundaries, and focus indicators in light and dark themes and with a representative custom accent. Use the rendered foreground and background colours for contrast checks. For affected layouts, check larger text or zoom where available, especially at the minimum supported window size. Keep focused controls, feedback, and primary actions reachable. Check reduced motion when the change introduces animation.

Use [WCAG 2.2](https://www.w3.org/TR/WCAG22/) for the relevant web UI criteria and [W3C WAI Easy Checks](https://www.w3.org/WAI/test-evaluate/preliminary/) for test techniques. Run `wails3 task check` to cover JSX accessibility lint alongside the repository checks. Use the rendered review to catch behavior and contrast issues that static lint cannot exercise.

## Record the result

Capture **Before** evidence from the base revision and repeat the same flow and test conditions for **After** evidence. Match the platform, surface, input method, and UI state. Include a labelled screenshot pair by default for visible differences such as focus, contrast, zoom, and error feedback. Capture the same moment in the interaction and call out the affected control. Pair screenshots with accessibility-tree excerpts for names and states, a focus trace or screen-reader transcript for behavior, or measurements for contrast, as appropriate.

Embed screenshot pairs in the GitHub PR description as attachments with descriptive alt text, and verify that both images render. Include the labelled comparison in the PR or handoff with reproduction steps and the effect on the user. Rerun the affected interaction after a fix and identify any untested platform, screen-reader path, or state. If the baseline cannot be captured, state the concrete reason and report the evidence available.
