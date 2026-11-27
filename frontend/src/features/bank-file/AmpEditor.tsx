import { type ChangeEvent, useCallback, useMemo } from 'react';
import { SegmentedControl, Select, Switch } from '@mantine/core';
import type {
  AmpSettings,
  Summary,
} from '../../../bindings/github.com/Dava96/bir-200/internal/bankfile';
import { useDisplayPreferences } from '../../app/displayPreferences';
import { ParameterInput } from '../../components/ParameterInput';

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
  bank: Summary;
  disabled: boolean;
  onChange: (value: AmpSettings) => void;
};

export function AmpEditor({ amp, bank, disabled, onChange }: Props) {
  const { controlStyle } = useDisplayPreferences();
  const models = useMemo(() => selectOptions(bank.ampModels), [bank.ampModels]);
  const gainModes = useMemo(() => selectOptions(bank.gainModes), [bank.gainModes]);
  const parameterChanges = useMemo(
    () => ({
      gain: (gain: number) => onChange({ ...amp, gain }),
      level: (level: number) => onChange({ ...amp, level }),
      bass: (bass: number) => onChange({ ...amp, bass }),
      middle: (middle: number) => onChange({ ...amp, middle }),
      treble: (treble: number) => onChange({ ...amp, treble }),
      soloLevel: (soloLevel: number) => onChange({ ...amp, soloLevel }),
    }),
    [amp, onChange]
  );
  const changeModel = useCallback(
    (value: string | null) => {
      if (value !== null) {
        onChange({ ...amp, model: Number(value) });
      }
    },
    [amp, onChange]
  );
  const changeGainMode = useCallback(
    (value: string) => {
      onChange({ ...amp, gainMode: Number(value) });
    },
    [amp, onChange]
  );
  const changeSolo = useCallback(
    (event: ChangeEvent<HTMLInputElement>) => {
      onChange({ ...amp, solo: event.currentTarget.checked });
    },
    [amp, onChange]
  );
  return (
    <section className="edit-section" aria-labelledby="amplifier-title">
      <h3 id="amplifier-title">Amplifier</h3>
      <div className="inline-control amp-model">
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
      <div className="parameter-grid two-columns">
        {mainParameters.map(({ key, label }) => (
          <ParameterInput
            key={key}
            label={label}
            value={amp[key]}
            max={key === 'gain' ? bank.gainMax : bank.ampLevelMax}
            controlStyle={controlStyle}
            onChange={parameterChanges[key]}
            disabled={disabled}
          />
        ))}
      </div>
      <div className="parameter-grid three-columns">
        {toneParameters.map(({ key, label }) => (
          <ParameterInput
            key={key}
            label={label}
            value={amp[key]}
            max={bank.ampLevelMax}
            controlStyle={controlStyle}
            onChange={parameterChanges[key]}
            disabled={disabled}
          />
        ))}
      </div>
      <div className="amp-detail">
        <div className="inline-control">
          <span id="gain-mode-label">Gain mode</span>
          <SegmentedControl
            aria-labelledby="gain-mode-label"
            data={gainModes}
            value={String(amp.gainMode)}
            disabled={disabled}
            onChange={changeGainMode}
          />
        </div>
        <div className="solo-settings">
          <Switch
            label="Solo"
            labelPosition="left"
            checked={amp.solo}
            disabled={disabled}
            onChange={changeSolo}
          />
          <ParameterInput
            label="Solo level"
            value={amp.soloLevel}
            max={bank.ampLevelMax}
            controlStyle={controlStyle}
            onChange={parameterChanges.soloLevel}
            disabled={disabled}
          />
        </div>
      </div>
    </section>
  );
}
