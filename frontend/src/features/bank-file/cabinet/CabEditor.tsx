import { useId, useMemo } from 'react';
import { Switch } from '@mantine/core';
import type {
  CabOption,
  CabChannel,
  CabSettings,
} from '../../../../bindings/github.com/Dava96/bir-200/internal/bankfile';
import { useDisplayPreferences } from '../../../app/displayPreferences';
import { ParameterInput } from '../../../components/ParameterInput';
import { cabinetModes, SignalChoice } from '../signal-chain/SignalChoice';
import { SoundSelect } from '../SoundSelect';
import { cabinetDescription } from './cabinetDescriptions';
import styles from './CabEditor.module.css';

const emptyOptions: CabOption[] = [];
const cabinetLabel = 'Cabinet / IR';

type Props = {
  cab: CabSettings;
  selectionId?: string;
  options: CabOption[] | null;
  channel: 'a' | 'b';
  levelMax: number;
  adjustMax: number;
  disabled: boolean;
  onChange: (value: CabSettings) => void;
};

function selectOptions(options: CabOption[], current: CabSettings['a']['selection']) {
  const groups = new Set(options.map((option) => option.group));
  const data = Array.from(groups, (group) => ({
    group,
    items: options
      .filter((option) => option.group === group)
      .map((option) => ({
        value: String(option.value),
        label: option.label,
        disabled: false,
        description: cabinetDescription(option),
      })),
  }));
  if (!options.some(({ value }) => value === current)) {
    data.unshift({
      group: 'Current selection',
      items: [
        {
          value: String(current),
          label: `Cabinet / IR ${current} unavailable`,
          disabled: true,
          description: undefined,
        },
      ],
    });
  }
  return data;
}

export function CabEditor({
  cab,
  selectionId = 'cab-selection',
  options,
  channel,
  levelMax,
  adjustMax,
  disabled,
  onChange,
}: Props) {
  const titleId = useId();
  const { controlStyle } = useDisplayPreferences();
  const settings = cab[channel];
  const available = options ?? emptyOptions;
  const selection = available.find(({ value }) => value === settings.selection);
  const data = useMemo(
    () => selectOptions(available, settings.selection),
    [available, settings.selection]
  );

  function changeChannelSettings(update: Partial<CabChannel>) {
    onChange({ ...cab, [channel]: { ...settings, ...update } });
  }

  function changeSelection(value: string | null) {
    const next = available.find((option) => String(option.value) === value);
    if (next) {
      changeChannelSettings({ selection: next.value });
    }
  }
  return (
    <section className={styles.editSection} aria-labelledby={titleId}>
      <h3 id={titleId}>{cab.linked ? 'Cabinet A/B' : `Cabinet ${channel.toUpperCase()}`}</h3>
      <div className={`${styles.parameterGrid} ${styles.twoColumns}`}>
        <Switch
          label="Cabinet A/B Link"
          description="Use Cabinet A settings for both channels."
          checked={cab.linked}
          disabled={disabled}
          onChange={(event) => onChange({ ...cab, linked: event.currentTarget.checked })}
        />
        <SignalChoice
          label="Output mode"
          options={cabinetModes}
          value={cab.outputMode}
          disabled={disabled}
          onChange={(outputMode) => onChange({ ...cab, outputMode })}
        />
      </div>
      <div className={`${styles.inlineControl} ${styles.cabSelect}`}>
        <label htmlFor={selectionId}>{cabinetLabel}</label>
        <SoundSelect
          id={selectionId}
          aria-label={cabinetLabel}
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
          key={`mic-level-${channel}`}
          label="Mic level"
          value={settings.micLevel}
          max={levelMax}
          controlStyle={controlStyle}
          disabled={disabled}
          onChange={(micLevel) => changeChannelSettings({ micLevel })}
        />
        <ParameterInput
          key={`direct-mix-${channel}`}
          label="Direct mix"
          value={settings.directMix}
          max={levelMax}
          controlStyle={controlStyle}
          disabled={disabled}
          onChange={(directMix) => changeChannelSettings({ directMix })}
        />
        <ParameterInput
          label="Cabinet adjust"
          description="Offsets Cabinet B’s timing relative to Cabinet A. This can change how the two signals blend in mono."
          value={cab.adjust}
          max={adjustMax}
          controlStyle={controlStyle}
          disabled={disabled}
          onChange={(adjust) => onChange({ ...cab, adjust })}
        />
      </div>
    </section>
  );
}
