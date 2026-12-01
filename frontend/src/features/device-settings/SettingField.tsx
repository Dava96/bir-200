import { type ChangeEvent, useCallback, useMemo } from 'react';
import { NativeSelect, type NativeSelectProps, Switch } from '@mantine/core';
import type { DeviceSettingsField } from '../../../bindings/github.com/Dava96/bir-200/internal/bankfile';
import { BoundedNumberInput } from '../../components/BoundedNumberInput';

export const selectOrder: NativeSelectProps['inputWrapperOrder'] = [
  'label',
  'input',
  'description',
  'error',
];

export function SettingField({
  field,
  value,
  disabled,
  onFieldChange,
  description,
}: {
  field: DeviceSettingsField;
  value: number;
  disabled: boolean;
  onFieldChange: (key: string, original: number, value: number) => void;
  description?: string;
}) {
  const { key, value: original, choices } = field;
  const data = useMemo(
    () => choices?.map(({ value, label }) => ({ value: String(value), label })),
    [choices]
  );
  const onChange = useCallback(
    (value: number) => onFieldChange(key, original, value),
    [onFieldChange, key, original]
  );
  const changeToggle = useCallback(
    (event: ChangeEvent<HTMLInputElement>) => onChange(Number(event.currentTarget.checked)),
    [onChange]
  );
  const changeChoice = useCallback(
    (event: ChangeEvent<HTMLSelectElement>) => onChange(Number(event.currentTarget.value)),
    [onChange]
  );
  if (field.toggle) {
    return (
      <Switch
        label={field.label}
        description={description}
        checked={Boolean(value)}
        disabled={disabled}
        onChange={changeToggle}
      />
    );
  }
  if (data?.length) {
    return (
      <NativeSelect
        inputWrapperOrder={selectOrder}
        label={field.label}
        description={description}
        value={String(value)}
        data={data}
        disabled={disabled}
        onChange={changeChoice}
      />
    );
  }
  return (
    <BoundedNumberInput
      label={field.label}
      description={description}
      value={value}
      min={field.min}
      max={field.max}
      disabled={disabled}
      onChange={onChange}
    />
  );
}
