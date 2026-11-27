import { useCallback, useMemo, useState } from 'react';
import { SegmentedControl, Select } from '@mantine/core';
import type {
  CabOption,
  CabSettings,
  Summary,
} from '../../../bindings/github.com/Dava96/bir-200/internal/bankfile';
import { useDisplayPreferences } from '../../app/displayPreferences';
import { ParameterInput } from '../../components/ParameterInput';

const channels = [
  { value: 'a', label: 'A' },
  { value: 'b', label: 'B' },
];
const emptyOptions: CabOption[] = [];

type Props = {
  cab: CabSettings;
  bank: Summary;
  disabled: boolean;
  onChange: (value: CabSettings) => void;
};

function selectOptions(options: CabOption[], current: CabSettings['a']['selection']) {
  const groups = new Set(options.map((option) => option.group));
  const data = Array.from(groups, (group) => ({
    group,
    items: options
      .filter((option) => option.group === group)
      .map(({ value, label }) => ({ value: String(value), label, disabled: false })),
  }));
  if (!options.some(({ value }) => value === current)) {
    data.unshift({
      group: 'Current selection',
      items: [
        { value: String(current), label: `Cabinet / IR ${current} unavailable`, disabled: true },
      ],
    });
  }
  return data;
}

export function CabEditor({ cab, bank, disabled, onChange }: Props) {
  const { controlStyle } = useDisplayPreferences();
  const [channel, setChannel] = useState<'a' | 'b'>('a');
  const settings = cab[channel];
  const options = bank.cabOptions ?? emptyOptions;
  const selection = options.find(({ value }) => value === settings.selection);
  const data = useMemo(
    () => selectOptions(options, settings.selection),
    [options, settings.selection]
  );
  const changeChannel = useCallback((value: string) => setChannel(value === 'b' ? 'b' : 'a'), []);
  const changeSelection = useCallback(
    (value: string | null) => {
      const next = options.find((option) => String(option.value) === value);
      if (next) {
        onChange({ ...cab, [channel]: { ...settings, selection: next.value } });
      }
    },
    [cab, channel, onChange, options, settings]
  );
  const changeMicLevel = useCallback(
    (micLevel: number) => {
      onChange({ ...cab, [channel]: { ...settings, micLevel } });
    },
    [cab, channel, onChange, settings]
  );
  const changeDirectMix = useCallback(
    (directMix: number) => {
      onChange({ ...cab, [channel]: { ...settings, directMix } });
    },
    [cab, channel, onChange, settings]
  );
  return (
    <section className="edit-section" aria-labelledby="cabinet-title">
      <h3 id="cabinet-title">Cabinet</h3>
      <SegmentedControl
        className="cab-channels"
        aria-label="Cabinet channel"
        data={channels}
        value={channel}
        onChange={changeChannel}
      />
      <div className="inline-control cab-select">
        <label htmlFor="cab-selection">Cabinet / IR</label>
        <Select
          id="cab-selection"
          value={String(settings.selection)}
          data={data}
          searchable
          allowDeselect={false}
          nothingFoundMessage="No matching cabinets or IRs"
          disabled={disabled}
          description={selection?.filename || undefined}
          onChange={changeSelection}
        />
      </div>
      <div className="parameter-grid two-columns">
        <ParameterInput
          label="Mic level"
          value={settings.micLevel}
          max={bank.cabLevelMax}
          controlStyle={controlStyle}
          disabled={disabled}
          onChange={changeMicLevel}
        />
        <ParameterInput
          label="Direct mix"
          value={settings.directMix}
          max={bank.cabLevelMax}
          controlStyle={controlStyle}
          disabled={disabled}
          onChange={changeDirectMix}
        />
      </div>
    </section>
  );
}
