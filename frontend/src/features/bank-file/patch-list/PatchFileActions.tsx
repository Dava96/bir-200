import { type ChangeEvent, type RefObject, useCallback, useMemo, useRef, useState } from 'react';
import { DotsThreeIcon } from '@phosphor-icons/react/dist/csr/DotsThree';
import { DownloadSimpleIcon } from '@phosphor-icons/react/dist/csr/DownloadSimple';
import { UploadSimpleIcon } from '@phosphor-icons/react/dist/csr/UploadSimple';
import {
  ActionIcon,
  Alert,
  Button,
  Group,
  Menu,
  Modal,
  NativeSelect,
  ScrollArea,
  Stack,
  Text,
} from '@mantine/core';
import type { PatchSetPreview } from '../../../../bindings/github.com/Dava96/bir-200/internal/bankfile';
import type { useWorkspaceSession } from '../../../app/useWorkspaceSession';
import type { ListedPatch } from '../patchEdits';
import { memoryLabel, patchName, slotLabel } from './patchLabels';
import styles from './PatchList.module.css';

type PatchSetActions = Pick<
  ReturnType<typeof useWorkspaceSession>['patchEditor'],
  'exportPatchSet' | 'openPatchSet' | 'importPatchSet'
>;

type Props = {
  patches: ListedPatch[];
  selected: number | null;
  actions: PatchSetActions;
  connected: boolean;
  disabled: boolean;
  readOnly: boolean;
  trigger: RefObject<HTMLButtonElement | null>;
  onExport: () => void;
};

const modalTransition = { duration: 0 };
const closeButtonProps = { 'aria-label': 'Close patch file dialog' };
const importIcon = <DownloadSimpleIcon size={16} aria-hidden />;
const exportIcon = <UploadSimpleIcon size={16} aria-hidden />;
const menuClasses = { item: styles.patchActionsItem };

export function PatchFileActions({
  patches,
  selected,
  actions,
  connected,
  disabled,
  readOnly,
  trigger,
  onExport,
}: Props) {
  const [preview, setPreview] = useState<PatchSetPreview | null>(null);
  const [firstSlot, setFirstSlot] = useState(1);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const submitButton = useRef<HTMLButtonElement>(null);
  const names = preview?.names ?? [];
  const destinations = patches.slice(firstSlot - 1, firstSlot - 1 + names.length);
  const locked = busy || disabled;
  const saveLabel = connected ? 'Write to IR-200' : 'Save to File';
  const count = names.length;
  const destinationOptions = useMemo(
    () =>
      patches.slice(0, patches.length - count + 1).map((patch) => ({
        value: String(patch.slot),
        label: slotLabel(patch),
      })),
    [count, patches]
  );

  const close = useCallback(() => setPreview(null), []);
  const restoreFocus = useCallback(() => {
    requestAnimationFrame(() => trigger.current?.focus());
  }, [trigger]);

  const openImport = useCallback(async () => {
    const result = await actions.openPatchSet();
    if (!result?.names?.length) {
      restoreFocus();
      return;
    }
    const slot = patches.find((patch) => patch.memory === selected)?.slot ?? 1;
    setFirstSlot(Math.min(slot, patches.length - result.names.length + 1));
    setError('');
    setPreview(result);
  }, [actions, patches, restoreFocus, selected]);

  const changeFirstSlot = useCallback((event: ChangeEvent<HTMLSelectElement>) => {
    setFirstSlot(Number(event.currentTarget.value));
  }, []);
  const submit = useCallback(async () => {
    setBusy(true);
    setError('');
    let complete = false;
    try {
      complete = await actions.importPatchSet(destinations.map((patch) => patch.memory));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBusy(false);
    }
    if (complete) {
      close();
    } else {
      requestAnimationFrame(() => submitButton.current?.focus());
    }
  }, [actions, close, destinations]);

  return (
    <>
      <Menu
        position="bottom-end"
        withinPortal
        transitionProps={modalTransition}
        classNames={menuClasses}
      >
        <Menu.Target>
          <ActionIcon
            ref={trigger}
            className={styles.patchActionsTrigger}
            size="sm"
            color="gray"
            variant="subtle"
            aria-label="Patch actions"
            title="Patch actions"
            disabled={disabled || patches.length === 0}
          >
            <DotsThreeIcon size={19} weight="bold" aria-hidden />
          </ActionIcon>
        </Menu.Target>
        <Menu.Dropdown>
          <Menu.Item leftSection={importIcon} disabled={readOnly} onClick={openImport}>
            Import patches…
          </Menu.Item>
          <Menu.Item leftSection={exportIcon} onClick={onExport}>
            Export patches…
          </Menu.Item>
        </Menu.Dropdown>
      </Menu>
      <Modal
        opened={preview !== null}
        onClose={close}
        title="Import patches"
        transitionProps={modalTransition}
        closeButtonProps={closeButtonProps}
        closeOnClickOutside={!locked}
        closeOnEscape={!locked}
        withCloseButton={!locked}
        returnFocus={false}
        onExitTransitionEnd={restoreFocus}
        scrollAreaComponent={ScrollArea.Autosize}
        centered
      >
        <Stack gap="sm">
          <NativeSelect
            label="First destination memory"
            description={`Import will replace the listed memories. Choose ${saveLabel} to keep the changes.`}
            data={destinationOptions}
            value={String(firstSlot)}
            disabled={locked}
            data-autofocus
            onChange={changeFirstSlot}
          />
          {preview?.includesUserIRs ? (
            <Text size="sm">Included user IRs reuse matching IRs or take free slots.</Text>
          ) : null}
          {preview?.usesLocalIRs ? (
            <Text size="sm">
              Some patches use user IRs from the same slots{' '}
              {connected ? 'on the IR-200' : 'in this backup'}.
            </Text>
          ) : null}
          <ul aria-label="Memories to replace" className={styles.importPreview}>
            {destinations.map((patch, index) => (
              <li key={patch.memory}>
                <strong>{memoryLabel(patch.slot)}</strong> {patchName(patch)} →{' '}
                {names[index] || 'Unnamed patch'}
              </li>
            ))}
          </ul>
          {error ? (
            <Alert color="red" role="alert">
              {error}
            </Alert>
          ) : null}
          <Group justify="flex-end" gap="xs">
            <Button variant="default" disabled={locked} onClick={close}>
              Cancel
            </Button>
            <Button ref={submitButton} loading={busy} disabled={locked} onClick={submit}>
              Stage import
            </Button>
          </Group>
        </Stack>
      </Modal>
    </>
  );
}
