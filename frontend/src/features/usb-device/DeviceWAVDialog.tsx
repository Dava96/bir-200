import { type ChangeEvent, type SubmitEvent, useCallback, useMemo, useState } from 'react';
import { Button, Group, Modal, NativeSelect, Stack, Text } from '@mantine/core';
import type {
  UserIRSlot,
  WAVFile,
} from '../../../bindings/github.com/Dava96/bir-200/internal/bankfile';

const channels = [
  { value: '0', label: 'Left channel' },
  { value: '1', label: 'Right channel' },
];
const transition = { duration: 0 };
const closeButton = { 'aria-label': 'Close WAV import' };
const fileNameStyle = { overflowWrap: 'anywhere' } as const;

export function DeviceWAVDialog({
  file,
  slots,
  dirty,
  onClose,
  onChoose,
}: {
  file: WAVFile;
  slots: UserIRSlot[];
  dirty: boolean;
  onClose: () => void;
  onChoose: (slot: number, channel: number) => void;
}) {
  const [slot, setSlot] = useState(
    () =>
      Math.max(
        0,
        slots.findIndex(({ name, memoryCount }) => !name && memoryCount === 0)
      ) + 1
  );
  const [channel, setChannel] = useState(0);
  const destination = slots[slot - 1];
  const slotOptions = useMemo(
    () =>
      slots.map(({ name, memoryCount }, index) => ({
        value: String(index + 1),
        label: `${String(index + 1).padStart(3, '0')} · ${name || 'Empty'}${memoryCount ? ' · In use' : ''}`,
      })),
    [slots]
  );
  const changeSlot = useCallback((event: ChangeEvent<HTMLSelectElement>) => {
    setSlot(Number(event.currentTarget.value));
  }, []);
  const changeChannel = useCallback((event: ChangeEvent<HTMLSelectElement>) => {
    setChannel(Number(event.currentTarget.value));
  }, []);
  const submit = useCallback(
    (event: SubmitEvent<HTMLFormElement>) => {
      event.preventDefault();
      onChoose(slot, channel);
    },
    [channel, onChoose, slot]
  );

  return (
    <Modal
      opened
      onClose={onClose}
      title="Import a WAV impulse response"
      closeButtonProps={closeButton}
      centered
      transitionProps={transition}
    >
      <form onSubmit={submit}>
        <Stack gap="sm">
          <Text size="sm" style={fileNameStyle}>
            {file.name}
          </Text>
          <NativeSelect
            label="User IR slot"
            value={slot}
            onChange={changeSlot}
            data={slotOptions}
          />
          {file.stereo ? (
            <NativeSelect
              label="WAV channel"
              value={channel}
              onChange={changeChannel}
              data={channels}
            />
          ) : null}
          <Text component="output" size="sm">
            {destination?.name ? `This replaces ${destination.filename || destination.name}. ` : ''}
            {destination?.memoryCount
              ? `Used by ${destination.memoryCount} stored ${destination.memoryCount === 1 ? 'memory' : 'memories'}.`
              : ''}
          </Text>
          {dirty ? (
            <Text size="sm">Importing also discards your current editor changes.</Text>
          ) : null}
          <Group justify="flex-end">
            <Button variant="default" data-autofocus onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={slots.length === 0}>
              Upload to IR-200
            </Button>
          </Group>
        </Stack>
      </form>
    </Modal>
  );
}
