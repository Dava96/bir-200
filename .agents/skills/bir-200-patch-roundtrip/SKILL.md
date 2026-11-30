---
name: bir-200-patch-roundtrip
description: Verify a BIR-200 patch edit through the desktop UI, a saved and reopened ALB, and optional readback from a physical IR-200. Use for patch persistence and device compatibility tests.
---

# Verify a patch round trip

Choose a memory, a control, and a distinct supported value. Record the app and core revisions and the starting value. For a broad test, cover every exposed control. Record the channel and EQ mode for each case. Test both stored channels when unlinked and check that linked edits preserve the other stored channel.

If hardware is in scope, start by identifying the connected IR-200 and saving a separate, complete backup through core or BOSS IR Loader. Verify that it decodes. Check the selected memory and compare the temporary edit buffer with the stored memory to identify unsaved changes that the backup would omit. Use a disposable copy of this same pedal's backup for the test.

1. Open the disposable ALB in the Windows Wails app. Navigate to the control, change the value, and use **Save to File**. Close the app or open another backup to end the editing session. Reopen the saved file in a fresh session and confirm the value in the same memory and control.
2. Decode both ALBs with core's backup codec. Check the typed value and compare the parsed blocks across the entire backup. Record the displayed memory, block key, zero-based byte offset, and old and new values. Investigate unexpected changes before transferring the file. Keep desktop-only controls and response preview results in the UI test record.
3. For a hardware test, confirm the pedal has not changed since the backup. With authorization to write, load the edited ALB with core's complete backup restore or BOSS IR Loader. Read the stored memory back independently and compare it with the saved ALB. Verify every intended value and check the rest of the backup for unrelated changes. Treat front-panel observations and audio measurements as separate evidence when the task calls for them.
4. Restore the original backup and read the pedal again to confirm the original state, including selected memory. If the transfer fails partway, retain both files, read back the state when possible, and prioritize restoring the original. Report any recovery failure and the path to the original backup.

Report the reopened UI value, decoded ALB value, device readback, and restoration result separately. Record any unavailable device or unverified step. Keep device backups and captured evidence outside the source tree.
