import { useMemo } from 'react';
import { SegmentedControl, Select, Switch } from '@mantine/core';
import type {
  AmpOption,
  AmpSettings,
  GainModeOption,
} from '../../../../bindings/github.com/Dava96/bir-200/internal/bankfile';
import { useDisplayPreferences } from '../../../app/displayPreferences';
import { ParameterInput } from '../../../components/ParameterInput';
import { ampChangeControls, type AmpControl, useAmpChanges } from './useAmpChanges';
import styles from './AmpEditor.module.css';

const mainParameters = ampChangeControls.slice(0, 2);
const toneParameters = ampChangeControls.slice(2, 5);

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
  const { controlStyle, showAmpDB } = useDisplayPreferences();
  const result = useAmpChanges(showAmpDB ? amp : null);
  const models = useMemo(() => selectOptions(ampModels), [ampModels]);
  const gainModes = useMemo(() => selectOptions(gainModeOptions), [gainModeOptions]);

  function readout(key: AmpControl) {
    if (!showAmpDB) {
      return undefined;
    }
    const change = result?.changes?.[key];
    if (change?.db == null) {
      const note = change?.trace.note || (result ? 'Estimate unavailable' : 'Estimating');
      return { text: change?.muted && key === 'level' ? 'Mute' : '—', description: note };
    }
    const db = Number(change.db.toFixed(1));
    const signed = `${db > 0 ? '+' : ''}${db.toFixed(1)} dB`;
    const hz = change.frequencyHz;
    const frequency = hz ? ` at ${hz >= 1000 ? `${hz / 1000} kHz` : `${hz} Hz`}` : '';
    return {
      text: `≈ ${signed}${frequency}`,
      description: `Estimated change of ${signed}${frequency} versus pedal value ${change.reference}.`,
    };
  }

  function changeField<Field extends keyof AmpSettings>(field: Field, value: AmpSettings[Field]) {
    onChange({ ...amp, [field]: value });
  }

  function changeModel(value: string | null) {
    if (value !== null) {
      changeField('model', Number(value));
    }
  }
  return (
    <section className={styles.editSection} aria-labelledby="amplifier-title">
      <h3 id="amplifier-title">Amplifier</h3>
      <div className={`${styles.inlineControl} ${styles.ampModel}`}>
        <label htmlFor="amp-model">Amp model</label>
        <Select
          id="amp-model"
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
            readout={readout(key)}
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
            readout={readout(key)}
            onChange={(value) => changeField(key, value)}
            disabled={disabled}
          />
        ))}
      </div>
      <div className={styles.ampDetail}>
        <div className={styles.inlineControl}>
          <span id="gain-mode-label">Gain mode</span>
          <SegmentedControl
            aria-labelledby="gain-mode-label"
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
            readout={readout('soloLevel')}
            onChange={(value) => changeField('soloLevel', value)}
            disabled={disabled}
          />
        </div>
      </div>
    </section>
  );
}
