import {
  type ChangeEvent,
  type KeyboardEvent,
  type MouseEvent,
  useCallback,
  useMemo,
  useState,
} from 'react';
import { MagnifyingGlassIcon } from '@phosphor-icons/react/dist/csr/MagnifyingGlass';
import { TextInput, UnstyledButton } from '@mantine/core';
import type {
  PatchEdit,
  PatchRow,
} from '../../../../bindings/github.com/Dava96/bir-200/internal/bankfile';
import styles from './PatchList.module.css';

const searchIcon = <MagnifyingGlassIcon className={styles.searchIcon} size={16} aria-hidden />;

export function memoryLabel(memory: number) {
  return String(memory).padStart(3, '0');
}

export function patchName(patch: PatchRow) {
  return patch.name || 'Unnamed patch';
}

type Props = {
  patches: PatchRow[];
  selected: number | null;
  edits: Partial<Record<number, PatchEdit>>;
  onSelect: (memory: number) => void;
  disabled: boolean;
};

export function PatchList({ patches, selected, edits, onSelect, disabled }: Props) {
  const [query, setQuery] = useState('');
  const search = query.trim().toLowerCase();
  const matches = useMemo(
    () =>
      patches.filter(
        (patch) =>
          memoryLabel(patch.memory).includes(search) ||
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

  return (
    <aside className={styles.patchList} aria-label="Patches">
      <div className={styles.patchListHeading}>
        <h2>Patches</h2>
        <span>{patches.length}</span>
      </div>
      <TextInput
        className={styles.patchSearch}
        aria-label="Search patches"
        placeholder="Search patches…"
        leftSection={searchIcon}
        leftSectionPointerEvents="none"
        value={query}
        disabled={patches.length === 0}
        onChange={changeQuery}
      />
      <div className={styles.patchRows}>
        {matches.map((patch, position) => {
          const dirty = Boolean(edits[patch.memory]);
          return (
            <UnstyledButton
              key={patch.memory}
              className={styles.patchRow}
              data-memory={patch.memory}
              data-position={position}
              aria-current={patch.memory === selected ? 'true' : undefined}
              aria-label={`${memoryLabel(patch.memory)} ${patchName(patch)}${dirty ? ', unsaved changes' : ''}`}
              tabIndex={patch.memory === tabStop ? 0 : -1}
              disabled={disabled}
              onKeyDown={keyboardSelect}
              onClick={clickPatch}
            >
              <span className={styles.memoryNumber}>{memoryLabel(patch.memory)}</span>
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
        {matches.length === 0 && search ? (
          <p className={styles.noMatches}>No matching patches.</p>
        ) : null}
      </div>
    </aside>
  );
}
