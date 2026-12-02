import { Button, Group, Modal } from '@mantine/core';

const closeButton = { 'aria-label': 'Close backup restore' };
const transition = { duration: 0 };

export function RestoreBackupDialog({
  opened,
  dirty,
  onClose,
  onConfirm,
}: {
  opened: boolean;
  dirty: boolean;
  onClose: () => void;
  onConfirm: () => void;
}) {
  return (
    <Modal
      opened={opened}
      onClose={onClose}
      title="Restore a backup to the IR-200?"
      closeButtonProps={closeButton}
      transitionProps={transition}
      centered
    >
      <p>
        The selected backup replaces the pedal’s stored patches, device settings, and user IRs.
        {dirty ? ' Restoring also discards your current edits.' : ''}
      </p>
      <Group justify="flex-end" gap={8} mt={20}>
        <Button variant="default" data-autofocus onClick={onClose}>
          Cancel
        </Button>
        <Button onClick={onConfirm}>Choose backup…</Button>
      </Group>
    </Modal>
  );
}
