import { useCallback, useMemo } from 'react';
import { Select } from '@mantine/core';
import {
  Mode,
  ReverbType,
} from '../../../../bindings/github.com/Dava96/bir-200-core/ambience/models';
import { OutputMode } from '../../../../bindings/github.com/Dava96/bir-200-core/cabinet/models';
import {
  Position,
  SignalMode,
} from '../../../../bindings/github.com/Dava96/bir-200-core/sendreturn/models';

export const loopPositions = [
  { value: Position.PreCab, label: 'Pre Cab' },
  { value: Position.PostEQ, label: 'Post EQ' },
];

export const loopModes = [
  { value: SignalMode.NormalMono, label: 'Normal mono return', returnLabel: 'Mono return' },
  { value: SignalMode.NormalStereo, label: 'Normal stereo return', returnLabel: 'Stereo return' },
  {
    value: SignalMode.DirectMixMono,
    label: 'Direct mix mono return',
    returnLabel: 'Mono + direct',
  },
  {
    value: SignalMode.DirectMixStereo,
    label: 'Direct mix stereo return',
    returnLabel: 'Stereo + direct',
  },
];

export const cabinetModes = [
  { value: OutputMode.MonoMix, label: 'Mono Mix' },
  { value: OutputMode.Stereo, label: 'Stereo' },
];

export const ambienceModes = [
  { value: Mode.Stereo, label: 'Stereo' },
  { value: Mode.DualMono, label: 'Dual Mono' },
];

export const ambienceTypes = [
  { value: ReverbType.Thru, label: 'Thru' },
  { value: ReverbType.Room, label: 'Room' },
  { value: ReverbType.Studio, label: 'Studio' },
  { value: ReverbType.Hall, label: 'Hall' },
];

type Option<T extends number> = { value: T; label: string };

export function choiceLabel<T extends number>(options: Option<T>[] | null, value: T) {
  return options?.find((option) => option.value === value)?.label;
}

type ChoiceProps<T extends number> = {
  label: string;
  value: T;
  options: Option<T>[];
  disabled: boolean;
  onChange: (value: T) => void;
};

export function SignalChoice<T extends number>({
  label,
  value,
  options,
  disabled,
  onChange,
}: ChoiceProps<T>) {
  const data = useMemo(
    () => options.map(({ value, label }) => ({ value: String(value), label })),
    [options]
  );
  const selectOption = useCallback(
    (next: string | null) => {
      const option = options.find((entry) => String(entry.value) === next);
      if (option) {
        onChange(option.value);
      }
    },
    [onChange, options]
  );

  return (
    <Select
      label={label}
      data={data}
      value={String(value)}
      allowDeselect={false}
      disabled={disabled}
      onChange={selectOption}
    />
  );
}
