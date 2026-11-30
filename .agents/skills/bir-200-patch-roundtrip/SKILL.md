---
name: bir-200-patch-roundtrip
description: Verify a BIR-200 patch edit through the desktop UI, a saved and reopened ALB, and optional readback from a physical IR-200. Use for patch persistence and device compatibility tests.
---

# Verify a patch round trip

1. Choose a memory, a control, and a distinct supported value. Record the app and core revisions and the starting value. For a broad test, cover every exposed control. Record which channel and EQ mode each case uses. Test both stored channels when unlinked and check that linked edits preserve the other stored channel.
2. Open a disposable ALB in the Windows Wails app. Navigate to the control, change the value, and save using **Save to File**. Close the app or open another backup to end the editing session. Reopen the saved file in a fresh session and confirm the value in the same memory and control.
3. Decode the before and after ALBs with core's backup codec. Check the typed value and compare the parsed blocks across the entire backup. Record the displayed memory, block key, zero-based byte offset, and old and new values. Investigate unexpected changes before sending the file to hardware. Keep desktop-only controls and the response preview in the UI test results.
4. For a hardware test, identify the connected IR-200 and read its full backup through core or BOSS IR Loader. Save it separately and verify that it decodes. Check the selected memory and temporary edit buffer for unsaved changes before proceeding. Use a disposable copy of this same pedal's backup for the desktop steps, with its original USB mode, memories, IR slots, and system settings intact except for the intended patch edits.
5. With authorization to write to the pedal, load the verified edited ALB with core's complete backup restore or BOSS IR Loader. Read the stored memory back independently and compare it with the saved ALB. For multiple edits, verify every intended value and check the rest of the backup for unrelated changes. A front-panel check or audio measurement is separate evidence when the task calls for it.
6. Restore the original backup and read the pedal again to confirm the original state, including selected memory. If a transfer fails partway, retain both files, read back the state when possible, and prioritize restoring the original. Report any recovery failure and the path to the original backup.

Report the reopened UI value, decoded ALB value, device readback, and restoration result separately. Record any unavailable device or unverified step. Keep device backups and captured evidence outside the source tree.
