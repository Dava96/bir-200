import {
  type ChangeEvent,
  type DragEvent,
  type KeyboardEvent,
  type MouseEvent,
  useCallback,
  useMemo,
  useRef,
  useState,
} from 'react';
import { ArrowDownIcon } from '@phosphor-icons/react/dist/csr/ArrowDown';
import { ArrowUpIcon } from '@phosphor-icons/react/dist/csr/ArrowUp';
import { MagnifyingGlassIcon } from '@phosphor-icons/react/dist/csr/MagnifyingGlass';
import {
  ActionIcon,
  Alert,
  Button,
  Checkbox,
  Group,
  Menu,
  Modal,
  NativeSelect,
  TextInput,
  UnstyledButton,
  VisuallyHidden,
} from '@mantine/core';
import type { SharedPatch } from '../../../../bindings/github.com/Dava96/bir-200/internal/bankfile';
import type { useWorkspaceSession } from '../../../app/useWorkspaceSession';
import type { ListedPatch, PatchAction } from '../patchEdits';
import { PatchFileActions } from './PatchFileActions';
import { memoryLabel, patchName, slotLabel } from './patchLabels';
import styles from './PatchList.module.css';

const searchIcon = <MagnifyingGlassIcon className={styles.searchIcon} size={16} aria-hidden />;
const patchDragType = 'application/x-bir-200-patch';
const overlayTransition = { duration: 0 };
const menuOutsideEvents = ['mousedown', 'touchstart'];
const confirmationCloseButton = { 'aria-label': 'Close patch confirmation' };
const actions = ['duplicate', 'copy', 'copy-with-user-irs', 'paste', 'delete'] as const;

export { memoryLabel } from './patchLabels';

type Props = {
  patches: ListedPatch[];
  selected: number | null;
  isPatchDirty: (patch: ListedPatch) => boolean;
  onSelect: (memory: number) => void;
  onMove: (memory: number, slot: number) => void;
  preparePatch: (action: PatchAction, patch: ListedPatch) => Promise<SharedPatch | null>;
  canCopyWithUserIRs: (memory: number) => Promise<boolean>;
  replacePatch: (memory: number, shared: SharedPatch) => void;
  patchSetActions?: Pick<
    ReturnType<typeof useWorkspaceSession>['patchEditor'],
    'exportPatchSet' | 'openPatchSet' | 'importPatchSet'
  >;
  connected: boolean;
  disabled: boolean;
  readOnly: boolean;
  copyLabel?: string;
};

type PatchConfirmation = {
  action: Exclude<PatchAction, 'copy' | 'copy-with-user-irs'>;
  patch: ListedPatch;
  shared: SharedPatch;
};

export function PatchList({
  patches,
  selected,
  isPatchDirty,
  onSelect,
  onMove,
  preparePatch,
  canCopyWithUserIRs,
  replacePatch,
  patchSetActions,
  connected,
  disabled,
  readOnly,
  copyLabel = 'Copy',
}: Props) {
  const [query, setQuery] = useState('');
  const [dropSlot, setDropSlot] = useState<number | null>(null);
  const [announcement, setAnnouncement] = useState('');
  const [menu, setMenu] = useState<{
    patch: ListedPatch;
    left: number;
    top: number;
    copyWithUserIRs: boolean | null;
  } | null>(null);
  const [confirmation, setConfirmation] = useState<PatchConfirmation | null>(null);
  const [copyWithUserIRs, setCopyWithUserIRs] = useState<ListedPatch | null>(null);
  const [destination, setDestination] = useState('');
  const [exportSelection, setExportSelection] = useState<Set<number> | null>(null);
  const [exportFocus, setExportFocus] = useState<number | null>(null);
  const [includeUserIRs, setIncludeUserIRs] = useState(false);
  const [exportBusy, setExportBusy] = useState(false);
  const [exportError, setExportError] = useState('');
  const actionsTrigger = useRef<HTMLButtonElement>(null);
  const savePatchFileButton = useRef<HTMLButtonElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const searchInput = useRef<HTMLInputElement>(null);
  const search = query.trim().toLowerCase();
  const exporting = exportSelection !== null;
  const exportLocked = exportBusy || disabled;
  const canReorder = !exporting && !disabled && !readOnly && !search && patches.length > 1;
  const active = patches.find((patch) => patch.memory === selected);
  const matches = useMemo(
    () =>
      patches.filter(
        (patch) =>
          memoryLabel(patch.slot).includes(search) ||
          patchName(patch).toLowerCase().includes(search)
      ),
    [patches, search]
  );
  const tabStop = matches.find((patch) => patch.memory === selected)?.memory ?? matches[0]?.memory;
  const exportTabStop = matches.find((patch) => patch.memory === exportFocus)?.memory ?? tabStop;

  const beginExport = useCallback(() => {
    setExportSelection(new Set(selected === null ? [] : [selected]));
    setExportFocus(selected);
    setIncludeUserIRs(false);
    setExportError('');
    searchInput.current?.focus();
  }, [selected]);

  const finishExport = useCallback(() => {
    setExportSelection(null);
    requestAnimationFrame(() => actionsTrigger.current?.focus());
  }, []);

  const savePatchFile = useCallback(async () => {
    if (!patchSetActions || exportLocked || !exportSelection?.size) {
      return;
    }
    setExportBusy(true);
    setExportError('');
    let saved = false;
    try {
      const memories = patches
        .filter((patch) => exportSelection.has(patch.memory))
        .map((patch) => patch.memory);
      saved = await patchSetActions.exportPatchSet(memories, includeUserIRs);
    } catch (cause) {
      setExportError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setExportBusy(false);
    }
    if (saved) {
      finishExport();
    } else {
      requestAnimationFrame(() => savePatchFileButton.current?.focus());
    }
  }, [exportLocked, exportSelection, finishExport, includeUserIRs, patches, patchSetActions]);

  const changeExportSelection = useCallback((event: ChangeEvent<HTMLInputElement>) => {
    const { checked, value } = event.currentTarget;
    const memory = Number(value);
    setExportSelection((current) => {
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
    setExportSelection(
      (current) => new Set([...(current ?? []), ...matches.map(({ memory }) => memory)])
    );
  }, [matches]);
  const clearExportSelection = useCallback(() => setExportSelection(new Set()), []);
  const changeIncludeUserIRs = useCallback((event: ChangeEvent<HTMLInputElement>) => {
    setIncludeUserIRs(event.currentTarget.checked);
  }, []);
  const focusExportRow = useCallback((event: React.FocusEvent<HTMLInputElement>) => {
    setExportFocus(Number(event.currentTarget.value));
  }, []);
  const cancelExportWithEscape = useCallback(
    (event: KeyboardEvent) => {
      if (event.key === 'Escape' && exporting && !exportLocked) {
        event.preventDefault();
        event.stopPropagation();
        finishExport();
      }
    },
    [exporting, exportLocked, finishExport]
  );

  const exportKeyboard = useCallback(
    (event: KeyboardEvent<HTMLInputElement>) => {
      cancelExportWithEscape(event);
      const memory = Number(event.currentTarget.value);
      const position = matches.findIndex((patch) => patch.memory === memory);
      const positions: Record<string, number> = {
        ArrowUp: Math.max(0, position - 1),
        ArrowDown: Math.min(matches.length - 1, position + 1),
        Home: 0,
        End: matches.length - 1,
      };
      const next = matches[positions[event.key]];
      if (next) {
        event.preventDefault();
        event.currentTarget.parentElement?.parentElement
          ?.querySelector<HTMLInputElement>(`input[value="${next.memory}"]`)
          ?.focus();
      }
    },
    [cancelExportWithEscape, matches]
  );
  const changeQuery = useCallback((event: ChangeEvent<HTMLInputElement>) => {
    setQuery(event.currentTarget.value);
  }, []);
  const clickPatch = useCallback(
    (event: MouseEvent<HTMLButtonElement>) => {
      onSelect(Number(event.currentTarget.dataset.memory));
    },
    [onSelect]
  );

  const openMenu = useCallback(
    (row: HTMLButtonElement, left: number, top: number) => {
      const patch = patches.find((entry) => entry.memory === Number(row.dataset.memory));
      if (!patch || disabled) {
        return;
      }
      trigger.current = row;
      row.focus({ preventScroll: true });
      onSelect(patch.memory);
      const opened = { patch, left, top, copyWithUserIRs: null };
      setMenu(opened);
      const finishAvailability = (available: boolean) => {
        setMenu((current) =>
          current === opened ? { ...opened, copyWithUserIRs: available } : current
        );
      };
      void canCopyWithUserIRs(patch.memory).then(finishAvailability, () =>
        finishAvailability(false)
      );
    },
    [canCopyWithUserIRs, disabled, onSelect, patches]
  );
  const closeMenu = useCallback(() => setMenu(null), []);
  const anchorStyle = useMemo(() => ({ left: menu?.left, top: menu?.top }), [menu]);
  const tabFromMenu = useCallback(
    (event: KeyboardEvent<HTMLDivElement>) => {
      if (event.key === 'Tab') {
        closeMenu();
        trigger.current?.focus({ preventScroll: true });
      }
    },
    [closeMenu]
  );

  const keyboardSelect = useCallback(
    (event: KeyboardEvent<HTMLButtonElement>) => {
      if (event.key === 'ContextMenu' || (event.shiftKey && event.key === 'F10')) {
        event.preventDefault();
        const row = event.currentTarget;
        const bounds = row.getBoundingClientRect();
        openMenu(row, bounds.left + bounds.width / 2, bounds.bottom);
        return;
      }
      const position = Number(event.currentTarget.dataset.position);
      const positions: Record<string, number> = {
        ArrowUp: Math.max(0, position - 1),
        ArrowDown: Math.min(matches.length - 1, position + 1),
        Home: 0,
        End: matches.length - 1,
      };
      const next = matches[positions[event.key]];
      if (!next) {
        return;
      }
      event.preventDefault();
      onSelect(next.memory);
      event.currentTarget.parentElement
        ?.querySelector<HTMLButtonElement>(`[data-memory="${next.memory}"]`)
        ?.focus();
    },
    [matches, onSelect, openMenu]
  );

  const targetPatch = useCallback(
    (event: MouseEvent<HTMLDivElement>) => {
      const row =
        event.target instanceof Element
          ? event.target.closest<HTMLButtonElement>('button[data-memory]')
          : null;
      if (row) {
        event.preventDefault();
        openMenu(row, event.clientX, event.clientY);
      }
    },
    [openMenu]
  );

  const restorePatchFocus = useCallback(() => {
    requestAnimationFrame(() => {
      if (document.activeElement === document.body) {
        const target = trigger.current?.isConnected ? trigger.current : searchInput.current;
        target?.focus({ preventScroll: true });
      }
    });
  }, []);

  const chooseAction = useCallback(
    async (event: MouseEvent<HTMLButtonElement>) => {
      const action = actions.find((value) => value === event.currentTarget.value);
      if (!menu || !action) {
        return;
      }
      if (action === 'copy-with-user-irs') {
        setCopyWithUserIRs(menu.patch);
        return;
      }
      closeMenu();
      const shared = await preparePatch(action, menu.patch);
      if (shared && action !== 'copy') {
        setDestination('');
        setConfirmation({ action, patch: menu.patch, shared });
      } else {
        restorePatchFocus();
      }
    },
    [closeMenu, menu, preparePatch, restorePatchFocus]
  );

  const closeConfirmation = useCallback(() => {
    setConfirmation(null);
    setCopyWithUserIRs(null);
    requestAnimationFrame(() => {
      const target = trigger.current?.isConnected ? trigger.current : searchInput.current;
      target?.focus({ preventScroll: true });
    });
  }, []);

  const changeDestination = useCallback((event: ChangeEvent<HTMLSelectElement>) => {
    setDestination(event.currentTarget.value);
  }, []);

  const target =
    confirmation?.action === 'duplicate'
      ? patches.find((patch) => patch.memory === Number(destination))
      : confirmation?.patch;
  const isDelete = confirmation?.action === 'delete';
  const isDuplicate = confirmation?.action === 'duplicate';
  const sourceName = confirmation?.shared.view?.name || 'Unnamed patch';
  const duplicateSource = isDuplicate ? confirmation.patch.memory : null;
  const destinationOptions = useMemo(
    () =>
      duplicateSource !== null
        ? [
            { value: '', label: 'Select an existing memory', disabled: true },
            ...patches
              .filter((patch) => patch.memory !== duplicateSource)
              .map((patch) => ({
                value: String(patch.memory),
                label: slotLabel(patch),
              })),
          ]
        : [],
    [duplicateSource, patches]
  );

  const confirmReplacement = useCallback(() => {
    if (confirmation && target) {
      replacePatch(target.memory, confirmation.shared);
      closeConfirmation();
    }
  }, [closeConfirmation, confirmation, replacePatch, target]);

  const confirmCopyWithUserIRs = useCallback(() => {
    if (copyWithUserIRs) {
      void preparePatch('copy-with-user-irs', copyWithUserIRs).then(restorePatchFocus);
      closeConfirmation();
    }
  }, [closeConfirmation, copyWithUserIRs, preparePatch, restorePatchFocus]);

  const move = useCallback(
    (patch: ListedPatch, slot: number) => {
      if (canReorder && slot >= 1 && slot <= patches.length && slot !== patch.slot) {
        onMove(patch.memory, slot);
        setAnnouncement(`${patchName(patch)} moved to memory ${memoryLabel(slot)}.`);
      }
    },
    [canReorder, onMove, patches.length]
  );

  const moveUp = useCallback(() => active && move(active, active.slot - 1), [active, move]);
  const moveDown = useCallback(() => active && move(active, active.slot + 1), [active, move]);

  const dragStart = useCallback((event: DragEvent<HTMLButtonElement>) => {
    event.dataTransfer.setData(patchDragType, event.currentTarget.dataset.memory ?? '');
    event.dataTransfer.effectAllowed = 'move';
  }, []);

  const dragOver = useCallback(
    (event: DragEvent<HTMLButtonElement>) => {
      if (canReorder && event.dataTransfer.types.includes(patchDragType)) {
        event.preventDefault();
        event.dataTransfer.dropEffect = 'move';
        setDropSlot(Number(event.currentTarget.dataset.slot));
      }
    },
    [canReorder]
  );

  const drop = useCallback(
    (event: DragEvent<HTMLButtonElement>) => {
      if (!canReorder || !event.dataTransfer.types.includes(patchDragType)) {
        return;
      }
      event.preventDefault();
      const memory = Number(event.dataTransfer.getData(patchDragType));
      const patch = patches.find((entry) => entry.memory === memory);
      setDropSlot(null);
      if (patch) {
        move(patch, Number(event.currentTarget.dataset.slot));
      }
    },
    [canReorder, move, patches]
  );

  const clearDropSlot = useCallback(() => setDropSlot(null), []);
  const dragLeave = useCallback(
    (event: DragEvent<HTMLDivElement>) => {
      if (
        !(event.relatedTarget instanceof Node) ||
        !event.currentTarget.contains(event.relatedTarget)
      ) {
        clearDropSlot();
      }
    },
    [clearDropSlot]
  );

  return (
    <aside
      className={styles.patchList}
      aria-label="Patches"
      data-exporting={exporting || undefined}
    >
      <div className={styles.patchListHeading} data-exporting={exporting || undefined}>
        <h2>{exporting ? 'Export patches' : 'Patches'}</h2>
        {exporting ? (
          <Button
            size="compact-xs"
            variant="subtle"
            disabled={exportLocked}
            onClick={finishExport}
            onKeyDown={cancelExportWithEscape}
          >
            Cancel
          </Button>
        ) : (
          <Group className={styles.patchHeadingControls} gap={4} wrap="nowrap">
            <span className={styles.patchCount}>{patches.length}</span>
            <ActionIcon
              size="sm"
              variant="subtle"
              color="gray"
              aria-label="Move selected patch up"
              title="Move selected patch up"
              disabled={!canReorder || !active}
              aria-disabled={active?.slot === 1 || undefined}
              data-disabled={active?.slot === 1 || undefined}
              onClick={moveUp}
            >
              <ArrowUpIcon size={15} aria-hidden />
            </ActionIcon>
            <ActionIcon
              size="sm"
              variant="subtle"
              color="gray"
              aria-label="Move selected patch down"
              title="Move selected patch down"
              disabled={!canReorder || !active}
              aria-disabled={active?.slot === patches.length || undefined}
              data-disabled={active?.slot === patches.length || undefined}
              onClick={moveDown}
            >
              <ArrowDownIcon size={15} aria-hidden />
            </ActionIcon>
            {patchSetActions ? (
              <PatchFileActions
                patches={patches}
                selected={selected}
                actions={patchSetActions}
                connected={connected}
                disabled={disabled}
                readOnly={readOnly}
                trigger={actionsTrigger}
                onExport={beginExport}
              />
            ) : null}
          </Group>
        )}
      </div>
      <TextInput
        ref={searchInput}
        className={styles.patchSearch}
        aria-label="Search patches"
        placeholder="Search…"
        leftSection={searchIcon}
        leftSectionPointerEvents="none"
        value={query}
        disabled={patches.length === 0}
        onChange={changeQuery}
        onKeyDown={cancelExportWithEscape}
      />
      {exportSelection ? (
        <div className={styles.exportToolbar}>
          <div className={styles.exportSelectionActions}>
            <Button
              size="compact-xs"
              variant="default"
              disabled={exportLocked || matches.length === 0}
              onClick={selectMatches}
              onKeyDown={cancelExportWithEscape}
            >
              {search ? 'Select matches' : 'Select all'}
            </Button>
            <Button
              size="compact-xs"
              variant="subtle"
              disabled={exportLocked || exportSelection.size === 0}
              onClick={clearExportSelection}
              onKeyDown={cancelExportWithEscape}
            >
              Clear
            </Button>
            <output>{exportSelection.size} selected</output>
          </div>
          <Checkbox
            size="xs"
            label="Include user IRs"
            checked={includeUserIRs}
            disabled={exportLocked}
            onChange={changeIncludeUserIRs}
            onKeyDown={cancelExportWithEscape}
            description={
              includeUserIRs ? 'Only include IRs you have permission to share.' : undefined
            }
          />
          <Button
            ref={savePatchFileButton}
            size="compact-xs"
            loading={exportBusy}
            disabled={exportLocked || exportSelection.size === 0}
            onClick={savePatchFile}
            onKeyDown={cancelExportWithEscape}
          >
            Save patch file
          </Button>
          {exportError ? (
            <Alert color="red" role="alert">
              {exportError}
            </Alert>
          ) : null}
        </div>
      ) : null}
      <Menu
        opened={menu !== null && !disabled}
        onClose={closeMenu}
        position="bottom-start"
        floatingStrategy="fixed"
        clickOutsideEvents={menuOutsideEvents}
        transitionProps={overlayTransition}
        withInitialFocusPlaceholder={false}
      >
        <Menu.Target>
          <span aria-hidden className={styles.menuAnchor} style={anchorStyle} />
        </Menu.Target>
        <div
          className={styles.patchRows}
          onDragLeave={dragLeave}
          onContextMenu={exporting ? undefined : targetPatch}
        >
          {matches.map((patch, position) => {
            const dirty = isPatchDirty(patch);
            if (exportSelection) {
              return (
                <label className={styles.exportRow} key={patch.memory}>
                  <input
                    type="checkbox"
                    value={patch.memory}
                    checked={exportSelection.has(patch.memory)}
                    tabIndex={patch.memory === exportTabStop ? 0 : -1}
                    disabled={exportLocked}
                    aria-label={slotLabel(patch)}
                    onFocus={focusExportRow}
                    onChange={changeExportSelection}
                    onKeyDown={exportKeyboard}
                  />
                  <span className={styles.memoryNumber}>{memoryLabel(patch.slot)}</span>
                  <span className={styles.patchName} title={patchName(patch)}>
                    {patchName(patch)}
                  </span>
                </label>
              );
            }
            return (
              <UnstyledButton
                key={patch.memory}
                className={styles.patchRow}
                data-memory={patch.memory}
                data-slot={patch.slot}
                data-position={position}
                data-drop-target={patch.slot === dropSlot || undefined}
                aria-current={patch.memory === selected ? 'true' : undefined}
                aria-haspopup="menu"
                aria-expanded={menu?.patch.memory === patch.memory}
                aria-keyshortcuts="Shift+F10"
                aria-label={`${memoryLabel(patch.slot)} ${patchName(patch)}${dirty ? ', unsaved changes' : ''}`}
                tabIndex={patch.memory === tabStop ? 0 : -1}
                disabled={disabled}
                draggable={canReorder}
                onDragStart={dragStart}
                onDragOver={dragOver}
                onDrop={drop}
                onDragEnd={clearDropSlot}
                onKeyDown={keyboardSelect}
                onClick={clickPatch}
              >
                <span className={styles.memoryNumber}>{memoryLabel(patch.slot)}</span>
                <span className={styles.patchName} title={patchName(patch)}>
                  {patchName(patch)}
                </span>
                {dirty ? (
                  <span className={styles.dirtyMark} aria-hidden>
                    *
                  </span>
                ) : null}
              </UnstyledButton>
            );
          })}
          <output className={styles.noMatches}>
            {matches.length === 0 && search ? 'No matching patches.' : ''}
          </output>
        </div>
        <Menu.Dropdown
          onKeyDown={tabFromMenu}
          aria-busy={menu?.copyWithUserIRs === null || undefined}
          aria-labelledby={undefined}
          aria-label={menu ? `Actions for memory ${memoryLabel(menu.patch.slot)}` : 'Patch actions'}
        >
          <Menu.Item
            disabled={readOnly || patches.length < 2}
            data-autofocus={(!readOnly && patches.length > 1) || undefined}
            value="duplicate"
            onClick={chooseAction}
          >
            Duplicate
          </Menu.Item>
          <Menu.Item
            data-autofocus={readOnly || patches.length < 2 || undefined}
            value="copy"
            onClick={chooseAction}
          >
            {copyLabel}
          </Menu.Item>
          {menu?.copyWithUserIRs ? (
            <Menu.Item value="copy-with-user-irs" onClick={chooseAction}>
              Copy Patch with User IRs
            </Menu.Item>
          ) : null}
          <Menu.Item disabled={readOnly} value="paste" onClick={chooseAction}>
            Paste
          </Menu.Item>
          <Menu.Divider />
          <Menu.Item disabled={readOnly} value="delete" onClick={chooseAction}>
            Delete
          </Menu.Item>
        </Menu.Dropdown>
      </Menu>
      <Modal
        opened={confirmation !== null || copyWithUserIRs !== null}
        onClose={closeConfirmation}
        title={
          copyWithUserIRs
            ? 'Copy Patch with User IRs?'
            : isDelete
              ? 'Delete patch?'
              : isDuplicate
                ? 'Duplicate patch'
                : 'Replace selected patch?'
        }
        transitionProps={overlayTransition}
        closeButtonProps={confirmationCloseButton}
        returnFocus={false}
        centered
      >
        {copyWithUserIRs ? (
          <p>
            The clipboard will include the user IR data for{' '}
            <strong>{patchName(copyWithUserIRs)}</strong>. Only share IRs you have permission to
            redistribute.
          </p>
        ) : isDelete && target ? (
          <p>
            Delete the current patch in memory <strong>{slotLabel(target)}</strong> and restore its
            factory preset, <strong>{sourceName}</strong>?
          </p>
        ) : isDuplicate ? (
          <NativeSelect
            label="Destination memory"
            description={`Choose which existing patch to replace with ${sourceName}.`}
            data={destinationOptions}
            value={destination}
            onChange={changeDestination}
          />
        ) : target ? (
          <>
            <p>
              Pasting <strong>{sourceName}</strong> will replace the selected patch in memory{' '}
              <strong>{slotLabel(target)}</strong>.
            </p>
            {confirmation?.shared.irs?.length ? (
              <p>
                {confirmation.shared.newIRCount
                  ? 'Saving will add the included user IRs to free slots and reuse any matching IRs.'
                  : 'The destination already has matching user IRs. This patch will use those slots.'}
              </p>
            ) : confirmation?.shared.usesUserIR ? (
              <p>
                This patch uses a user IR. Its sound depends on the IR stored in the same slot of
                this backup.
              </p>
            ) : null}
          </>
        ) : null}
        <Group justify="flex-end" mt="md">
          <Button variant="default" data-autofocus onClick={closeConfirmation}>
            {isDelete ? 'No' : 'Cancel'}
          </Button>
          <Button
            color={isDelete ? 'red' : undefined}
            disabled={!target && !copyWithUserIRs}
            onClick={copyWithUserIRs ? confirmCopyWithUserIRs : confirmReplacement}
          >
            {copyWithUserIRs ? 'Copy patch' : isDelete ? 'Yes, delete' : 'Replace patch'}
          </Button>
        </Group>
      </Modal>
      <VisuallyHidden component="output">{announcement}</VisuallyHidden>
    </aside>
  );
}
