import { type KeyboardEvent, useCallback, useRef, useState } from 'react';
import type { PatchNameLimits } from '../../../../bindings/github.com/Dava96/bir-200/internal/bankfile';
import styles from '../bankFilePanel.module.css';

const unnamedPatch = 'Unnamed patch';

type Props = {
  name: string;
  limits: PatchNameLimits;
  disabled: boolean;
  onChange: (name: string) => void;
};

export function PatchNameInput({ name, limits, disabled, onChange }: Props) {
  const [entry, setEntry] = useState<string | null>(null);
  const returnFocus = useRef(false);
  const displayName = name || unnamedPatch;

  const focusName = useCallback((button: HTMLButtonElement | null) => {
    if (button && returnFocus.current) {
      returnFocus.current = false;
      button.focus();
    }
  }, []);

  const focusEntry = useCallback((input: HTMLInputElement | null) => {
    if (input) {
      input.focus();
      input.select();
    }
  }, []);

  function changeEntry(value: string) {
    if (
      value.length > limits.maxLength ||
      [...value].some((char) => !limits.characters.includes(char))
    ) {
      return;
    }
    setEntry(value);
  }

  function commitEntry() {
    if (entry !== null) {
      onChange(entry.replace(/ +$/, ''));
      setEntry(null);
    }
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.nativeEvent.isComposing) {
      return;
    }
    if (event.key === 'Enter') {
      event.preventDefault();
      returnFocus.current = true;
      commitEntry();
    } else if (event.key === 'Escape') {
      returnFocus.current = true;
      setEntry(null);
    }
  }

  if (disabled) {
    return <span>{displayName}</span>;
  }

  return entry === null ? (
    <button
      ref={focusName}
      className={styles.patchNameButton}
      type="button"
      aria-label={`Rename patch ${displayName}`}
      onClick={() => setEntry(name)}
    >
      {displayName}
    </button>
  ) : (
    <input
      ref={focusEntry}
      className={styles.patchNameField}
      aria-label="Patch name"
      data-commit-on-blur
      value={entry}
      maxLength={limits.maxLength}
      size={limits.maxLength}
      placeholder={unnamedPatch}
      onChange={(event) => changeEntry(event.currentTarget.value)}
      onBlur={commitEntry}
      onKeyDown={handleKeyDown}
    />
  );
}
