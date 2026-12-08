import { useId, useMemo } from 'react';
import { SegmentedControl, Switch } from '@mantine/core';
import type {
  AmpOption,
  AmpSettings,
  GainModeOption,
} from '../../../../bindings/github.com/Dava96/bir-200/internal/bankfile';
import { useDisplayPreferences } from '../../../app/displayPreferences';
import { ParameterInput } from '../../../components/ParameterInput';
import { SoundSelect } from '../SoundSelect';
import { ampDescriptions } from './ampDescriptions';
import styles from './AmpEditor.module.css';

const ampModelLabel = 'Amp model';

const mainParameters = [
  { key: 'gain', label: 'Gain' },
  { key: 'level', label: 'Level' },
] as const;

const toneParameters = [
  { key: 'bass', label: 'Bass' },
  { key: 'middle', label: 'Middle' },
  { key: 'treble', label: 'Treble' },
] as const;

function selectOptions(options: { value: number; label: string }[] | null) {
  return options?.map(({ value, label }) => ({ value: String(value), label })) ?? [];
}

type Props = {
  amp: AmpSettings;
  ampModels: AmpOption[] | null;
  gainModeOptions: GainModeOption[] | null;
  gainMax: number;
  levelMax: number;
  disabled: boolean;
  onChange: (value: AmpSettings) => void;
};

export function AmpEditor({
  amp,
  ampModels,
  gainModeOptions,
  gainMax,
  levelMax,
  disabled,
  onChange,
}: Props) {
  const titleId = useId();
  const modelId = useId();
  const gainModeId = useId();
  const { controlStyle } = useDisplayPreferences();
  const models = useMemo(
    () =>
      ampModels?.map(({ value, label }) => ({
        value: String(value),
        label,
        description: ampDescriptions[value],
      })) ?? [],
    [ampModels]
  );
  const gainModes = useMemo(() => selectOptions(gainModeOptions), [gainModeOptions]);

  function changeField<Field extends keyof AmpSettings>(field: Field, value: AmpSettings[Field]) {
    onChange({ ...amp, [field]: value });
  }

  function changeModel(value: string | null) {
    if (value !== null) {
      changeField('model', Number(value));
    }
  }
  return (
    <section className={styles.editSection} aria-labelledby={titleId}>
      <h3 id={titleId}>Amplifier</h3>
      <div className={`${styles.inlineControl} ${styles.ampModel}`}>
        <label htmlFor={modelId}>{ampModelLabel}</label>
        <SoundSelect
          id={modelId}
          aria-label={ampModelLabel}
          data={models}
          value={String(amp.model)}
          allowDeselect={false}
          disabled={disabled}
          onChange={changeModel}
        />
      </div>
      <div className={`${styles.parameterGrid} ${styles.twoColumns}`}>
        {mainParameters.map(({ key, label }) => (
          <ParameterInput
            key={key}
            label={label}
            value={amp[key]}
            max={key === 'gain' ? gainMax : levelMax}
            controlStyle={controlStyle}
            onChange={(value) => changeField(key, value)}
            disabled={disabled}
          />
        ))}
      </div>
      <div className={`${styles.parameterGrid} ${styles.threeColumns}`}>
        {toneParameters.map(({ key, label }) => (
          <ParameterInput
            key={key}
            label={label}
            value={amp[key]}
            max={levelMax}
            controlStyle={controlStyle}
            onChange={(value) => changeField(key, value)}
            disabled={disabled}
          />
        ))}
      </div>
      <div className={styles.ampDetail}>
        <div className={styles.inlineControl}>
          <span id={gainModeId}>Gain mode</span>
          <SegmentedControl
            aria-labelledby={gainModeId}
            data={gainModes}
            value={String(amp.gainMode)}
            disabled={disabled}
            onChange={(value) => changeField('gainMode', Number(value))}
          />
        </div>
        <div className={styles.soloSettings}>
          <Switch
            label="Solo"
            labelPosition="left"
            checked={amp.solo}
            disabled={disabled}
            onChange={(event) => changeField('solo', event.currentTarget.checked)}
          />
          <ParameterInput
            label="Solo level"
            value={amp.soloLevel}
            max={levelMax}
            controlStyle={controlStyle}
            onChange={(value) => changeField('soloLevel', value)}
            disabled={disabled}
          />
        </div>
      </div>
    </section>
  );
}
