import {
  type ChangeEvent,
  type DragEvent,
  type KeyboardEvent,
  type MouseEvent,
  useCallback,
  useMemo,
  useState,
} from 'react';
import { ArrowDownIcon } from '@phosphor-icons/react/dist/csr/ArrowDown';
import { ArrowUpIcon } from '@phosphor-icons/react/dist/csr/ArrowUp';
import { MagnifyingGlassIcon } from '@phosphor-icons/react/dist/csr/MagnifyingGlass';
import { ActionIcon, Group, TextInput, UnstyledButton, VisuallyHidden } from '@mantine/core';
import type { ListedPatch } from '../useBankFileSession';
import styles from './PatchList.module.css';

const searchIcon = <MagnifyingGlassIcon className={styles.searchIcon} size={16} aria-hidden />;
const patchDragType = 'application/x-bir-200-patch';

export function memoryLabel(memory: number) {
  return String(memory).padStart(3, '0');
}

function patchName(patch: ListedPatch) {
  return patch.name || 'Unnamed patch';
}

type Props = {
  patches: ListedPatch[];
  selected: number | null;
  isPatchDirty: (patch: ListedPatch) => boolean;
  onSelect: (memory: number) => void;
  onMove: (memory: number, slot: number) => void;
  disabled: boolean;
  readOnly: boolean;
};

export function PatchList({
  patches,
  selected,
  isPatchDirty,
  onSelect,
  onMove,
  disabled,
  readOnly,
}: Props) {
  const [query, setQuery] = useState('');
  const [dropSlot, setDropSlot] = useState<number | null>(null);
  const [announcement, setAnnouncement] = useState('');
  const search = query.trim().toLowerCase();
  const canReorder = !readOnly && !search && patches.length > 1;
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
  const changeQuery = useCallback((event: ChangeEvent<HTMLInputElement>) => {
    setQuery(event.currentTarget.value);
  }, []);
  const clickPatch = useCallback(
    (event: MouseEvent<HTMLButtonElement>) => {
      onSelect(Number(event.currentTarget.dataset.memory));
    },
    [onSelect]
  );

  const keyboardSelect = useCallback(
    (event: KeyboardEvent<HTMLButtonElement>) => {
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
    [matches, onSelect]
  );

  function move(patch: ListedPatch, slot: number) {
    if (canReorder && slot >= 1 && slot <= patches.length && slot !== patch.slot) {
      onMove(patch.memory, slot);
      setAnnouncement(`${patchName(patch)} moved to memory ${memoryLabel(slot)}.`);
    }
  }

  function dragStart(event: DragEvent<HTMLButtonElement>, patch: ListedPatch) {
    event.dataTransfer.setData(patchDragType, String(patch.memory));
    event.dataTransfer.effectAllowed = 'move';
  }

  function dragOver(event: DragEvent<HTMLButtonElement>, slot: number) {
    if (canReorder && event.dataTransfer.types.includes(patchDragType)) {
      event.preventDefault();
      event.dataTransfer.dropEffect = 'move';
      setDropSlot(slot);
    }
  }

  function drop(event: DragEvent<HTMLButtonElement>, slot: number) {
    if (!canReorder || !event.dataTransfer.types.includes(patchDragType)) {
      return;
    }
    event.preventDefault();
    const memory = Number(event.dataTransfer.getData(patchDragType));
    const patch = patches.find((entry) => entry.memory === memory);
    setDropSlot(null);
    if (patch) {
      move(patch, slot);
    }
  }

  return (
    <aside className={styles.patchList} aria-label="Patches">
      <div className={styles.patchListHeading}>
        <h2>Patches</h2>
        <Group gap={4} wrap="nowrap">
          <span className={styles.patchCount}>{patches.length}</span>
          <ActionIcon
            size="sm"
            variant="subtle"
            color="gray"
            aria-label="Move selected patch up"
            title="Move selected patch up"
            disabled={!canReorder || !active}
            aria-disabled={active?.slot === 1 || undefined}
            onClick={() => active && move(active, active.slot - 1)}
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
            onClick={() => active && move(active, active.slot + 1)}
          >
            <ArrowDownIcon size={15} aria-hidden />
          </ActionIcon>
        </Group>
      </div>
      <TextInput
        className={styles.patchSearch}
        aria-label="Search patches"
        placeholder="Search…"
        leftSection={searchIcon}
        leftSectionPointerEvents="none"
        value={query}
        disabled={patches.length === 0}
        onChange={changeQuery}
      />
      <div
        className={styles.patchRows}
        onDragLeave={(event) => {
          if (
            !(event.relatedTarget instanceof Node) ||
            !event.currentTarget.contains(event.relatedTarget)
          ) {
            setDropSlot(null);
          }
        }}
      >
        {matches.map((patch, position) => {
          const dirty = isPatchDirty(patch);
          return (
            <UnstyledButton
              key={patch.memory}
              className={styles.patchRow}
              data-memory={patch.memory}
              data-position={position}
              data-drop-target={patch.slot === dropSlot || undefined}
              aria-current={patch.memory === selected ? 'true' : undefined}
              aria-label={`${memoryLabel(patch.slot)} ${patchName(patch)}${dirty ? ', unsaved changes' : ''}`}
              tabIndex={patch.memory === tabStop ? 0 : -1}
              disabled={disabled}
              draggable={canReorder}
              onDragStart={(event) => dragStart(event, patch)}
              onDragOver={(event) => dragOver(event, patch.slot)}
              onDrop={(event) => drop(event, patch.slot)}
              onDragEnd={() => setDropSlot(null)}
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
      <VisuallyHidden component="output">{announcement}</VisuallyHidden>
    </aside>
  );
}
