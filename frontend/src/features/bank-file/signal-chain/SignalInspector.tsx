import { type ChangeEvent, useCallback, useId, useMemo } from 'react';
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
const emptyEQParameters: NonNullable<EQSettings['a']['values']> = {};
const eqBands = ['lowMid', 'highMid'] as const;
const eqTypes = [
  { value: 'parametric', label: 'Parametric' },
  { value: 'graphic', label: 'Graphic' },
];

export function NoiseEditor({ value, options, disabled, onChange }: EditorProps<NoiseSettings>) {
  const titleId = useId();
  const { controlStyle } = useDisplayPreferences();
  const changeThreshold = useCallback(
    (threshold: number) => onChange({ ...value, threshold }),
    [onChange, value]
  );
  const changeRelease = useCallback(
    (release: number) => onChange({ ...value, release }),
    [onChange, value]
  );
  return (
    <section className={styles.inspector} aria-labelledby={titleId}>
      <h3 id={titleId}>Noise Suppressor</h3>
      <div className={styles.fields}>
        <div>
          <ParameterInput
            label="Threshold"
            value={value.threshold}
            max={options.noiseMax}
            controlStyle={controlStyle}
            disabled={disabled}
            onChange={changeThreshold}
          />
          <p className={styles.hint}>0 turns suppression off.</p>
        </div>
        <ParameterInput
          label="Release"
          value={value.release}
          max={options.noiseMax}
          controlStyle={controlStyle}
          disabled={disabled}
          onChange={changeRelease}
        />
      </div>
    </section>
  );
}

export function LoopEditor({ value, options, disabled, onChange }: EditorProps<LoopSettings>) {
  const titleId = useId();
  const { controlStyle } = useDisplayPreferences();
  const changeEnabled = useCallback(
    (event: ChangeEvent<HTMLInputElement>) =>
      onChange({ ...value, enabled: event.currentTarget.checked }),
    [onChange, value]
  );
  const changePosition = useCallback(
    (position: number) => onChange({ ...value, position }),
    [onChange, value]
  );
  const changeMode = useCallback((mode: number) => onChange({ ...value, mode }), [onChange, value]);
  const levelChanges = useMemo(
    () => ({
      sendLevel: (sendLevel: number) => onChange({ ...value, sendLevel }),
      returnLevel: (returnLevel: number) => onChange({ ...value, returnLevel }),
      adjust: (adjust: number) => onChange({ ...value, adjust }),
    }),
    [onChange, value]
  );
  return (
    <section className={styles.inspector} aria-labelledby={titleId}>
      <div className={styles.inspectorHeading}>
        <h3 id={titleId}>Send/Return</h3>
        <Switch
          label="Effects loop"
          checked={value.enabled}
          disabled={disabled}
          onChange={changeEnabled}
        />
      </div>
      <div className={styles.choices}>
        <SignalChoice
          label="Position"
          options={loopPositions}
          value={value.position}
          disabled={disabled}
          onChange={changePosition}
        />
        <SignalChoice
          label="Mode"
          options={loopModes}
          value={value.mode}
          disabled={disabled}
          onChange={changeMode}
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
            onChange={levelChanges[key]}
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
  const parameters = settings.values ?? emptyEQParameters;
  const { eqFrequencies, eqQFactors } = options;
  const frequencies = useMemo(
    () =>
      (eqFrequencies ?? []).map((value) => ({
        value,
        label: `${value} Hz`,
      })),
    [eqFrequencies]
  );
  const qFactors = useMemo(
    () => (eqQFactors ?? []).map((value) => ({ value, label: String(value) })),
    [eqQFactors]
  );
  const gains = settings.graphic ? graphicGains : parametricGains;

  const changeLinked = useCallback(
    (event: ChangeEvent<HTMLInputElement>) =>
      onChange({ ...value, linked: event.currentTarget.checked }),
    [onChange, value]
  );
  const changeEnabled = useCallback(
    (event: ChangeEvent<HTMLInputElement>) =>
      onChange({ ...value, [channel]: { ...settings, enabled: event.currentTarget.checked } }),
    [onChange, value, channel, settings]
  );
  const changeType = useCallback(
    (type: string) =>
      onChange({ ...value, [channel]: { ...settings, graphic: type === 'graphic' } }),
    [onChange, value, channel, settings]
  );
  const parameterChanges = useMemo(() => {
    const keys = [
      ...gains.map(([key]) => key),
      ...eqBands.flatMap((band) => [`${band}Frequency`, `${band}Q`]),
    ];
    return Object.fromEntries(
      keys.map((key) => [
        key,
        (next: number) =>
          onChange({
            ...value,
            [channel]: { ...settings, values: { ...parameters, [key]: next } },
          }),
      ])
    );
  }, [gains, onChange, value, channel, settings, parameters]);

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
          onChange={changeLinked}
        />
        <Switch
          label="Equalizer"
          checked={settings.enabled}
          disabled={disabled}
          onChange={changeEnabled}
        />
        <SegmentedControl
          role="radiogroup"
          aria-label="EQ type"
          data={eqTypes}
          value={settings.graphic ? 'graphic' : 'parametric'}
          disabled={disabled}
          onChange={changeType}
        />
      </div>
      {settings.graphic ? null : (
        <div className={styles.choices}>
          {eqBands.map((band) => {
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
                    onChange={parameterChanges[`${band}Frequency`]}
                  />
                )}
                {q === undefined ? null : (
                  <SignalChoice
                    label={`${label} Q`}
                    value={q}
                    options={qFactors}
                    disabled={disabled}
                    onChange={parameterChanges[`${band}Q`]}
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
              onChange={parameterChanges[key]}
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
  const titleId = useId();
  const { controlStyle } = useDisplayPreferences();
  const min = options.ambienceMin / millisecondsPerSecond;
  const max = options.ambienceMax / millisecondsPerSecond;
  const step = options.ambienceStep / millisecondsPerSecond;

  const changeMode = useCallback((mode: number) => onChange({ ...value, mode }), [onChange, value]);
  const changeType = useCallback((type: number) => onChange({ ...value, type }), [onChange, value]);
  const changeTone = useCallback((tone: number) => onChange({ ...value, tone }), [onChange, value]);
  const changeEffectLevel = useCallback(
    (effectLevel: number) => onChange({ ...value, effectLevel }),
    [onChange, value]
  );

  const changeTime = useCallback(
    (time: number) => {
      const timeMs = Math.round(time * millisecondsPerSecond);
      if (timeMs % options.ambienceStep === 0) {
        onChange({ ...value, timeMs });
      }
    },
    [onChange, options.ambienceStep, value]
  );
  return (
    <section className={styles.inspector} aria-labelledby={titleId}>
      <h3 id={titleId}>Ambience</h3>
      <div className={`${styles.choices} ${styles.ambienceChoices}`}>
        <SignalChoice
          label="Mode"
          options={ambienceModes}
          value={value.mode}
          disabled={disabled}
          onChange={changeMode}
        />
        <SignalChoice
          label="Type"
          options={ambienceTypes}
          value={value.type}
          disabled={disabled}
          onChange={changeType}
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
          onChange={changeTone}
        />
        <ParameterInput
          label="Effect level"
          value={value.effectLevel}
          max={options.effectLevelMax}
          controlStyle={controlStyle}
          disabled={disabled}
          onChange={changeEffectLevel}
        />
      </div>
    </section>
  );
}
