import { useId } from 'react';
import { SegmentedControl, Switch } from '@mantine/core';
import type {
  AmbienceSettings,
  EQSettings,
  LoopSettings,
  NoiseSettings,
  SignalOptions,
} from '../../../../bindings/github.com/Dava96/bir-200/internal/bankfile';
import { useDisplayPreferences } from '../../../app/displayPreferences';
import { BoundedNumberInput } from '../../../components/BoundedNumberInput';
import { ParameterInput } from '../../../components/ParameterInput';
import {
  ambienceModes,
  ambienceTypes,
  loopModes,
  loopPositions,
  SignalChoice,
} from './SignalChoice';
import styles from './SignalInspector.module.css';

type EditorProps<T> = {
  value: T;
  options: SignalOptions;
  disabled: boolean;
  onChange: (value: T) => void;
};

const millisecondsPerSecond = 1000;
const parametricGains = [
  ['lowGain', 'Low gain'],
  ['lowMidGain', 'Low-mid gain'],
  ['highMidGain', 'High-mid gain'],
  ['highGain', 'High gain'],
  ['parametricLevel', 'Level'],
] as const;
const graphicGains = [
  ['band31Hz5', '31.5 Hz'],
  ['band63Hz', '63 Hz'],
  ['band125Hz', '125 Hz'],
  ['band250Hz', '250 Hz'],
  ['band500Hz', '500 Hz'],
  ['band1kHz', '1 kHz'],
  ['band2kHz', '2 kHz'],
  ['band4kHz', '4 kHz'],
  ['band8kHz', '8 kHz'],
  ['band16kHz', '16 kHz'],
  ['graphicLevel', 'Level'],
] as const;
const eqTypes = [
  { value: 'parametric', label: 'Parametric' },
  { value: 'graphic', label: 'Graphic' },
];

export function NoiseEditor({ value, options, disabled, onChange }: EditorProps<NoiseSettings>) {
  const { controlStyle } = useDisplayPreferences();
  return (
    <section className={styles.inspector} aria-labelledby="noise-title">
      <h3 id="noise-title">Noise Suppressor</h3>
      <div className={styles.fields}>
        <div>
          <ParameterInput
            label="Threshold"
            value={value.threshold}
            max={options.noiseMax}
            controlStyle={controlStyle}
            disabled={disabled}
            onChange={(threshold) => onChange({ ...value, threshold })}
          />
          <p className={styles.hint}>0 turns suppression off.</p>
        </div>
        <ParameterInput
          label="Release"
          value={value.release}
          max={options.noiseMax}
          controlStyle={controlStyle}
          disabled={disabled}
          onChange={(release) => onChange({ ...value, release })}
        />
      </div>
    </section>
  );
}

export function LoopEditor({ value, options, disabled, onChange }: EditorProps<LoopSettings>) {
  const { controlStyle } = useDisplayPreferences();
  return (
    <section className={styles.inspector} aria-labelledby="loop-title">
      <div className={styles.inspectorHeading}>
        <h3 id="loop-title">Send/Return</h3>
        <Switch
          label="Effects loop"
          checked={value.enabled}
          disabled={disabled}
          onChange={(event) => onChange({ ...value, enabled: event.currentTarget.checked })}
        />
      </div>
      <div className={styles.choices}>
        <SignalChoice
          label="Position"
          options={loopPositions}
          value={value.position}
          disabled={disabled}
          onChange={(position) => onChange({ ...value, position })}
        />
        <SignalChoice
          label="Mode"
          options={loopModes}
          value={value.mode}
          disabled={disabled}
          onChange={(mode) => onChange({ ...value, mode })}
        />
      </div>
      <div className={styles.fields}>
        {(
          [
            ['sendLevel', 'Send level', options.loopLevelMax],
            ['returnLevel', 'Return level', options.loopLevelMax],
            ['adjust', 'Adjust', options.loopAdjustMax],
          ] as const
        ).map(([key, label, max]) => (
          <ParameterInput
            key={key}
            label={label}
            value={value[key]}
            max={max}
            controlStyle={controlStyle}
            disabled={disabled}
            onChange={(next) => onChange({ ...value, [key]: next })}
          />
        ))}
      </div>
    </section>
  );
}

export function EQEditor({
  value,
  channel,
  titlePrefix = 'EQ',
  options,
  disabled,
  onChange,
}: EditorProps<EQSettings> & { channel: 'a' | 'b'; titlePrefix?: string }) {
  const titleId = useId();
  const { controlStyle } = useDisplayPreferences();
  const settings = value[channel];
  const parameters = settings.values ?? {};
  const frequencies = (options.eqFrequencies ?? []).map((value) => ({
    value,
    label: `${value} Hz`,
  }));
  const qFactors = (options.eqQFactors ?? []).map((value) => ({ value, label: String(value) }));
  const gains = settings.graphic ? graphicGains : parametricGains;

  function setParameter(key: string, next: number) {
    onChange({ ...value, [channel]: { ...settings, values: { ...parameters, [key]: next } } });
  }

  return (
    <section className={styles.inspector} aria-labelledby={titleId}>
      <h3 id={titleId}>
        {titlePrefix} {value.linked ? 'A/B' : channel.toUpperCase()}
      </h3>
      <div className={styles.choices}>
        <Switch
          label="EQ A/B Link"
          aria-label="EQ A/B Link"
          description="Use EQ A settings for both channels."
          checked={value.linked}
          disabled={disabled}
          onChange={(event) => onChange({ ...value, linked: event.currentTarget.checked })}
        />
        <Switch
          label="Equalizer"
          checked={settings.enabled}
          disabled={disabled}
          onChange={(event) =>
            onChange({ ...value, [channel]: { ...settings, enabled: event.currentTarget.checked } })
          }
        />
        <SegmentedControl
          role="radiogroup"
          aria-label="EQ type"
          data={eqTypes}
          value={settings.graphic ? 'graphic' : 'parametric'}
          disabled={disabled}
          onChange={(type) =>
            onChange({ ...value, [channel]: { ...settings, graphic: type === 'graphic' } })
          }
        />
      </div>
      {settings.graphic ? null : (
        <div className={styles.choices}>
          {(['lowMid', 'highMid'] as const).map((band) => {
            const label = band === 'lowMid' ? 'Low-mid' : 'High-mid';
            const frequency = parameters[`${band}Frequency`];
            const q = parameters[`${band}Q`];
            return (
              <div className={styles.band} key={band}>
                {frequency === undefined ? null : (
                  <SignalChoice
                    label={`${label} frequency`}
                    value={frequency}
                    options={frequencies}
                    disabled={disabled}
                    onChange={(next) => setParameter(`${band}Frequency`, next)}
                  />
                )}
                {q === undefined ? null : (
                  <SignalChoice
                    label={`${label} Q`}
                    value={q}
                    options={qFactors}
                    disabled={disabled}
                    onChange={(next) => setParameter(`${band}Q`, next)}
                  />
                )}
              </div>
            );
          })}
        </div>
      )}
      <div className={styles.fields}>
        {gains.map(([key, name]) => {
          const gain = parameters[key];
          return gain === undefined ? null : (
            <ParameterInput
              key={`${channel}-${key}`}
              label={`${name} (dB)`}
              value={gain}
              min={options.eqGainMin}
              max={options.eqGainMax}
              controlStyle={controlStyle}
              disabled={disabled}
              onChange={(next) => setParameter(key, next)}
            />
          );
        })}
      </div>
    </section>
  );
}

export function AmbienceEditor({
  value,
  options,
  disabled,
  onChange,
}: EditorProps<AmbienceSettings>) {
  const { controlStyle } = useDisplayPreferences();
  const min = options.ambienceMin / millisecondsPerSecond;
  const max = options.ambienceMax / millisecondsPerSecond;
  const step = options.ambienceStep / millisecondsPerSecond;

  function changeTime(time: number) {
    const timeMs = Math.round(time * millisecondsPerSecond);
    if (timeMs % options.ambienceStep === 0) {
      onChange({ ...value, timeMs });
    }
  }
  return (
    <section className={styles.inspector} aria-labelledby="ambience-title">
      <h3 id="ambience-title">Ambience</h3>
      <div className={styles.choices}>
        <SignalChoice
          label="Mode"
          options={ambienceModes}
          value={value.mode}
          disabled={disabled}
          onChange={(mode) => onChange({ ...value, mode })}
        />
        <SignalChoice
          label="Type"
          options={ambienceTypes}
          value={value.type}
          disabled={disabled}
          onChange={(type) => onChange({ ...value, type })}
        />
      </div>
      <div className={styles.fields}>
        <BoundedNumberInput
          label="Time (s)"
          description={`${min.toFixed(1)}–${max.toFixed(1)} s in ${step} s steps`}
          min={min}
          max={max}
          step={step}
          decimalScale={1}
          value={value.timeMs / millisecondsPerSecond}
          disabled={disabled}
          onChange={changeTime}
        />
        <ParameterInput
          label="Tone"
          value={value.tone}
          min={options.toneMin}
          max={options.toneMax}
          controlStyle={controlStyle}
          disabled={disabled}
          onChange={(tone) => onChange({ ...value, tone })}
        />
        <ParameterInput
          label="Effect level"
          value={value.effectLevel}
          max={options.effectLevelMax}
          controlStyle={controlStyle}
          disabled={disabled}
          onChange={(effectLevel) => onChange({ ...value, effectLevel })}
        />
      </div>
    </section>
  );
}
