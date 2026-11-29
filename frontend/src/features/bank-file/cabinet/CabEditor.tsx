import { useMemo, useState } from 'react';
import { SegmentedControl, Select } from '@mantine/core';
import type {
  CabOption,
  CabChannel,
  CabSettings,
} from '../../../../bindings/github.com/Dava96/bir-200/internal/bankfile';
import { useDisplayPreferences } from '../../../app/displayPreferences';
import { ParameterInput } from '../../../components/ParameterInput';
import styles from './CabEditor.module.css';

const channels = [
  { value: 'a', label: 'A' },
  { value: 'b', label: 'B' },
];
const emptyOptions: CabOption[] = [];

type Props = {
  cab: CabSettings;
  options: CabOption[] | null;
  levelMax: number;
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

export function CabEditor({ cab, options, levelMax, disabled, onChange }: Props) {
  const { controlStyle } = useDisplayPreferences();
  const [channel, setChannel] = useState<'a' | 'b'>('a');
  const settings = cab[channel];
  const available = options ?? emptyOptions;
  const selection = available.find(({ value }) => value === settings.selection);
  const data = useMemo(
    () => selectOptions(available, settings.selection),
    [available, settings.selection]
  );

  function changeChannelSettings(update: Partial<CabChannel>) {
    if (cab.linked) {
      onChange({ ...cab, a: { ...cab.a, ...update }, b: { ...cab.b, ...update } });
      return;
    }
    onChange({ ...cab, [channel]: { ...settings, ...update } });
  }

  function changeSelection(value: string | null) {
    const next = available.find((option) => String(option.value) === value);
    if (next) {
      changeChannelSettings({ selection: next.value });
    }
  }
  return (
    <section className={styles.editSection} aria-labelledby="cabinet-title">
      <h3 id="cabinet-title">Cabinet</h3>
      <SegmentedControl
        className={styles.cabChannels}
        aria-label="Cabinet channel"
        data={channels}
        value={channel}
        onChange={(value) => setChannel(value === 'b' ? 'b' : 'a')}
      />
      <div className={`${styles.inlineControl} ${styles.cabSelect}`}>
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
      <div className={`${styles.parameterGrid} ${styles.twoColumns}`}>
        <ParameterInput
          label="Mic level"
          value={settings.micLevel}
          max={levelMax}
          controlStyle={controlStyle}
          disabled={disabled}
          onChange={(micLevel) => changeChannelSettings({ micLevel })}
        />
        <ParameterInput
          label="Direct mix"
          value={settings.directMix}
          max={levelMax}
          controlStyle={controlStyle}
          disabled={disabled}
          onChange={(directMix) => changeChannelSettings({ directMix })}
        />
      </div>
    </section>
  );
}
