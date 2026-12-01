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
import { SoundSelect } from '../SoundSelect';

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

// BOSS IR-200 Sound List, p. 7: https://static.roland.com/assets/media/pdf/IR-200_SoundList_eng02_W.pdf
export const ambienceTypes = [
  { value: ReverbType.Thru, label: 'Thru', description: 'Bypasses ambience.' },
  { value: ReverbType.Room, label: 'Room', description: 'Warm indoor room reverb.' },
  {
    value: ReverbType.Studio,
    label: 'Studio',
    description: 'Simulates a distant mic for depth with less emphasis on room reverb.',
  },
  { value: ReverbType.Hall, label: 'Hall', description: 'Gentle concert hall reverb.' },
];

type Option<T extends number> = { value: T; label: string; description?: string };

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
    () =>
      options.map(({ value, label, description }) => ({
        value: String(value),
        label,
        description,
      })),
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

  const Choice = options.some(({ description }) => description) ? SoundSelect : Select;
  return (
    <Choice
      label={label}
      data={data}
      value={String(value)}
      allowDeselect={false}
      disabled={disabled}
      onChange={selectOption}
    />
  );
}
