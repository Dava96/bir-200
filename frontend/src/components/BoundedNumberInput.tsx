import {
  type KeyboardEvent,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react';
import { NumberInput, type NumberInputProps } from '@mantine/core';
import styles from './BoundedNumberInput.module.css';

const inputOrder: NumberInputProps['inputWrapperOrder'] = [
  'label',
  'input',
  'description',
  'error',
];

type Props = Pick<
  NumberInputProps,
  'aria-describedby' | 'aria-label' | 'description' | 'disabled' | 'label' | 'size'
> & {
  value: number;
  min: number;
  max: number;
  step?: number;
  decimalScale?: number;
  onChange: (value: number) => void;
};

export function BoundedNumberInput({
  value,
  min,
  max,
  step = 1,
  decimalScale = 0,
  onChange,
  'aria-describedby': descriptionId,
  ...inputProps
}: Props) {
  const [entry, setEntry] = useState<{ base: number; text: string; invalid: boolean } | null>(null);
  const current = entry?.base === value ? entry : null;
  if (entry && !current) {
    setEntry(null);
  }
  const input = useRef<HTMLInputElement>(null);
  const errorId = useId();
  const invalid = current?.invalid;
  const errorProps = useMemo(() => ({ id: errorId, role: 'alert' }), [errorId]);
  const attributes = useMemo(
    () =>
      descriptionId
        ? { input: { 'aria-describedby': invalid ? `${descriptionId} ${errorId}` : descriptionId } }
        : undefined,
    [descriptionId, errorId, invalid]
  );
  const range = `${min.toFixed(decimalScale)}–${max.toFixed(decimalScale)}`;
  const message =
    step === 1 && decimalScale === 0
      ? `Use whole numbers from ${range}.`
      : `Use ${range} in steps of ${step}.`;

  useEffect(() => {
    if (invalid && document.activeElement === input.current) {
      document.getElementById(errorId)?.scrollIntoView({ block: 'nearest' });
    }
  }, [errorId, invalid]);

  const changeEntry = useCallback(
    (next: number | string) => {
      setEntry({ base: value, text: String(next), invalid: false });
    },
    [value]
  );

  const commitEntry = useCallback(() => {
    if (!current) {
      return;
    }
    const next = current.text === '' ? NaN : Number(current.text);
    const scale = 10 ** decimalScale;
    const offset = Math.round(next * scale) - Math.round(min * scale);
    const valid =
      next >= min &&
      next <= max &&
      next === Number(next.toFixed(decimalScale)) &&
      offset % Math.round(step * scale) === 0;
    if (!valid) {
      setEntry({ ...current, invalid: true });
      return;
    }

    setEntry(null);
    if (next !== value) {
      onChange(next);
    }
  }, [current, decimalScale, min, max, step, value, onChange]);

  const handleKeyDown = useCallback(
    (event: KeyboardEvent<HTMLInputElement>) => {
      if (event.key === 'Enter') {
        commitEntry();
      } else if (event.key === 'Escape' && current) {
        setEntry(null);
      }
    },
    [commitEntry, current]
  );

  return (
    <NumberInput
      {...inputProps}
      attributes={attributes}
      ref={input}
      data-commit-on-blur
      className={styles.root}
      description={invalid ? undefined : inputProps.description}
      min={min}
      max={max}
      step={step}
      clampBehavior="none"
      trimLeadingZeroesOnBlur={false}
      inputWrapperOrder={inputOrder}
      value={current?.text ?? value.toFixed(decimalScale)}
      error={invalid ? message : undefined}
      errorProps={errorProps}
      onChange={changeEntry}
      onBlur={commitEntry}
      onKeyDown={handleKeyDown}
    />
  );
}
