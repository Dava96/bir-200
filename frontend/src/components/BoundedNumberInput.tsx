import { type KeyboardEvent, useState } from 'react';
import { NumberInput, type NumberInputProps } from '@mantine/core';

const inputOrder: NumberInputProps['inputWrapperOrder'] = [
  'label',
  'input',
  'description',
  'error',
];

type Props = Pick<
  NumberInputProps,
  'aria-label' | 'description' | 'disabled' | 'label' | 'size'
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
  ...inputProps
}: Props) {
  const [entry, setEntry] = useState<{ value: number; text: string } | null>(null);
  const displayValue = entry?.value === value ? entry.text : value.toFixed(decimalScale);

  function inRange(next: number) {
    return next >= min && next <= max;
  }

  function allowEntry({
    floatValue,
    value: text,
  }: {
    floatValue: number | undefined;
    value: string;
  }) {
    if (floatValue === undefined) {
      return text === '' || (text === '.' && decimalScale > 0) || min < 0;
    }
    return inRange(floatValue) || (floatValue === 0 && min > 0 && min < 1);
  }

  function changeEntry(next: number | string) {
    const number = next === '' ? NaN : Number(next);
    const valid = inRange(number);
    setEntry({ value: valid ? number : value, text: String(next) });
    if (valid && number !== value) {
      onChange(number);
    }
  }

  function finishEntry() {
    setEntry(null);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Enter') {
      finishEntry();
    }
  }

  return (
    <NumberInput
      {...inputProps}
      min={min}
      max={max}
      step={step}
      clampBehavior="none"
      allowNegative
      inputWrapperOrder={inputOrder}
      allowDecimal={decimalScale > 0}
      decimalScale={decimalScale}
      allowLeadingZeros={false}
      isAllowed={allowEntry}
      value={displayValue}
      onChange={changeEntry}
      onBlur={finishEntry}
      onKeyDown={handleKeyDown}
    />
  );
}
