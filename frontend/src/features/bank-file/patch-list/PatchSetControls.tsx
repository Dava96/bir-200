import { type ChangeEvent, type MouseEvent, useCallback, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Button,
  Checkbox,
  Group,
  Modal,
  NativeSelect,
  ScrollArea,
  Stack,
  Text,
  TextInput,
} from '@mantine/core';
import type { PatchSetPreview } from '../../../../bindings/github.com/Dava96/bir-200/internal/bankfile';
import type { ListedPatch, useBankFileSession } from '../useBankFileSession';
import { memoryLabel, patchName, slotLabel } from './patchLabels';
import styles from './PatchList.module.css';

type PatchSetActions = Pick<
  ReturnType<typeof useBankFileSession>['patchEditor'],
  'exportPatchSet' | 'openPatchSet' | 'importPatchSet'
>;

type Props = {
  patches: ListedPatch[];
  selected: number | null;
  actions: PatchSetActions;
  disabled: boolean;
  readOnly: boolean;
};

type Dialog = { kind: 'export' } | { kind: 'import'; preview: PatchSetPreview };

const modalTransition = { duration: 0 };
const closeButtonProps = { 'aria-label': 'Close patch file dialog' };

export function PatchSetControls({ patches, selected, actions, disabled, readOnly }: Props) {
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [selection, setSelection] = useState<Set<number>>(() => new Set());
  const [query, setQuery] = useState('');
  const [includeUserIRs, setIncludeUserIRs] = useState(false);
  const [firstSlot, setFirstSlot] = useState(1);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const trigger = useRef<HTMLButtonElement | null>(null);
  const submitButton = useRef<HTMLButtonElement>(null);
  const preview = dialog?.kind === 'import' ? dialog.preview : null;
  const names = preview?.names ?? [];
  const destinations = patches.slice(firstSlot - 1, firstSlot - 1 + names.length);
  const search = query.trim().toLowerCase();
  const visible = patches.filter((patch) => slotLabel(patch).toLowerCase().includes(search));
  const locked = busy || disabled;
  const count = names.length;
  const destinationOptions = useMemo(
    () =>
      patches.slice(0, patches.length - count + 1).map((patch) => ({
        value: String(patch.slot),
        label: slotLabel(patch),
      })),
    [count, patches]
  );

  const close = useCallback(() => {
    setDialog(null);
    requestAnimationFrame(() => trigger.current?.focus());
  }, []);

  const openExport = useCallback(
    (event: MouseEvent<HTMLButtonElement>) => {
      trigger.current = event.currentTarget;
      setSelection(new Set(selected === null ? [] : [selected]));
      setQuery('');
      setIncludeUserIRs(false);
      setError('');
      setDialog({ kind: 'export' });
    },
    [selected]
  );

  const openImport = useCallback(
    async (event: MouseEvent<HTMLButtonElement>) => {
      trigger.current = event.currentTarget;
      const result = await actions.openPatchSet();
      if (!result?.names?.length) {
        requestAnimationFrame(() => trigger.current?.focus());
        return;
      }
      const slot = patches.find((patch) => patch.memory === selected)?.slot ?? 1;
      setFirstSlot(Math.min(slot, patches.length - result.names.length + 1));
      setError('');
      setDialog({ kind: 'import', preview: result });
    },
    [actions, patches, selected]
  );

  const checkboxChanged = useCallback((event: ChangeEvent<HTMLInputElement>) => {
    const { checked, value } = event.currentTarget;
    const memory = Number(value);
    setSelection((current) => {
      const next = new Set(current);
      if (checked) {
        next.add(memory);
      } else {
        next.delete(memory);
      }
      return next;
    });
  }, []);
  const selectMatches = useCallback(() => {
    setSelection((current) => new Set([...current, ...visible.map((patch) => patch.memory)]));
  }, [visible]);
  const clearSelection = useCallback(() => setSelection(new Set()), []);
  const changeFirstSlot = useCallback((event: ChangeEvent<HTMLSelectElement>) => {
    setFirstSlot(Number(event.currentTarget.value));
  }, []);
  const changeIncludeIRs = useCallback((event: ChangeEvent<HTMLInputElement>) => {
    setIncludeUserIRs(event.currentTarget.checked);
  }, []);
  const changeQuery = useCallback((event: ChangeEvent<HTMLInputElement>) => {
    setQuery(event.currentTarget.value);
  }, []);

  const submit = useCallback(async () => {
    setBusy(true);
    setError('');
    let complete = false;
    try {
      complete = preview
        ? await actions.importPatchSet(destinations.map((patch) => patch.memory))
        : await actions.exportPatchSet(
            patches.filter((patch) => selection.has(patch.memory)).map((patch) => patch.memory),
            includeUserIRs
          );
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
  }, [actions, close, destinations, includeUserIRs, patches, preview, selection]);

  return (
    <>
      <div className={styles.patchFileActions}>
        <Button
          size="compact-xs"
          variant="default"
          aria-label="Import patches"
          disabled={disabled || readOnly || patches.length === 0}
          onClick={openImport}
        >
          Import
        </Button>
        <Button
          size="compact-xs"
          variant="default"
          aria-label="Export patches"
          disabled={disabled || patches.length === 0}
          onClick={openExport}
        >
          Export
        </Button>
      </div>
      <Modal
        opened={dialog !== null}
        onClose={close}
        title={preview ? 'Import patches' : 'Export patches'}
        transitionProps={modalTransition}
        closeButtonProps={closeButtonProps}
        closeOnClickOutside={!locked}
        closeOnEscape={!locked}
        withCloseButton={!locked}
        returnFocus={false}
        scrollAreaComponent={ScrollArea.Autosize}
        centered
      >
        <Stack gap="sm">
          {preview ? (
            <>
              <NativeSelect
                label="First destination memory"
                description="Import will replace the listed memories. Choose Save to File to keep the changes."
                data={destinationOptions}
                value={String(firstSlot)}
                disabled={locked}
                data-autofocus
                onChange={changeFirstSlot}
              />
              {preview.includesUserIRs ? (
                <Text size="sm">Included user IRs reuse matching IRs or take free slots.</Text>
              ) : null}
              {preview.usesLocalIRs ? (
                <Text size="sm">Some patches use user IRs from the same slots in this backup.</Text>
              ) : null}
              <ul aria-label="Memories to replace" className={styles.importPreview}>
                {destinations.map((patch, index) => (
                  <li key={patch.memory}>
                    <strong>{memoryLabel(patch.slot)}</strong> {patchName(patch)} →{' '}
                    {names[index] || 'Unnamed patch'}
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <>
              <Checkbox
                size="sm"
                label="Include user IRs"
                description={
                  includeUserIRs ? 'Only share IRs you have permission to redistribute.' : undefined
                }
                checked={includeUserIRs}
                disabled={locked}
                onChange={changeIncludeIRs}
              />
              <TextInput
                label="Find patches to export"
                placeholder="Search by memory or name"
                value={query}
                disabled={locked}
                data-autofocus
                onChange={changeQuery}
              />
              <Group gap="xs">
                <Button
                  size="compact-xs"
                  variant="default"
                  disabled={locked || visible.length === 0}
                  onClick={selectMatches}
                >
                  {search ? 'Select matches' : 'Select all'}
                </Button>
                <Button
                  size="compact-xs"
                  variant="default"
                  disabled={locked || selection.size === 0}
                  onClick={clearSelection}
                >
                  Clear selection
                </Button>
                <Text component="output" size="sm">
                  {selection.size} selected
                </Text>
              </Group>
            </>
          )}
          {error ? (
            <Alert color="red" role="alert">
              {error}
            </Alert>
          ) : null}
          <Group justify="flex-end" gap="xs">
            <Button variant="default" disabled={locked} onClick={close}>
              Cancel
            </Button>
            <Button
              ref={submitButton}
              loading={busy}
              disabled={locked || (!preview && selection.size === 0)}
              onClick={submit}
            >
              {preview ? 'Stage import' : 'Save patch file'}
            </Button>
          </Group>
          {!preview ? (
            <fieldset className={styles.exportChoices}>
              <legend>Patches to export</legend>
              <div className={styles.exportScroll}>
                {visible.map((patch) => (
                  <Checkbox
                    key={patch.memory}
                    size="sm"
                    label={slotLabel(patch)}
                    checked={selection.has(patch.memory)}
                    disabled={locked}
                    onChange={checkboxChanged}
                    value={patch.memory}
                  />
                ))}
                {visible.length === 0 ? <Text size="sm">No matching patches.</Text> : null}
              </div>
            </fieldset>
          ) : null}
        </Stack>
      </Modal>
    </>
  );
}
