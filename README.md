# BIR-200

An independent desktop editor and patch librarian for the BOSS IR-200, planned in Go with Wails, React, TypeScript, and Mantine. Patch and bank handling lives in [bir-200-core](https://github.com/Dava96/bir-200-core).

## Planned save behavior

- **Save to File** writes the current edits to the opened .alb file.
- **Save to Pedal** writes the current patch to the indicated memory on the connected pedal.
- **Save All** saves to both destinations. Track each result independently so a partial failure identifies which destination still needs saving.

## File recovery

When a bank opens, retain a byte-for-byte backup of the original file before permitting the first overwrite. Keep that opening snapshot across repeated saves. Use a distinct backup for each editing session so reopening a bank cannot overwrite an earlier recovery copy. Make the backup location visible and allow the user to reopen it for recovery. If backup creation fails, keep the bank available for inspection and preserve the original file.

For file saves, finish writing a temporary file in the destination directory before replacing the opened bank.
