import type { CSSProperties } from 'react';
import styles from './SignalChain.module.css';

export const lanePositions = { single: [50], dual: [25, 75] };
export type Lanes = keyof typeof lanePositions;

export type LoopRoute = {
  enabled: boolean;
  direct: boolean;
  stereoReturn: boolean;
  input: Lanes;
  output: Lanes;
};

const sendPort = 22;
const monoReturn = 75;
const monoReturns = [monoReturn];
const stereoReturns = [60, 87];
const portStyles = Object.fromEntries(
  [sendPort, ...monoReturns, ...stereoReturns].map((port) => [
    port,
    { '--jack-x': `${port}%` } as CSSProperties,
  ])
);

export function describeLoop({ enabled, direct, stereoReturn, output }: LoopRoute) {
  if (!enabled) {
    return 'The effects loop is off. The signal bypasses the external effects.';
  }
  const returns = stereoReturn
    ? 'The stereo return jack carries channels A and B back.'
    : output === 'dual'
      ? 'The mono return feeds both channels.'
      : 'The mono return carries the signal back.';
  const dry = direct
    ? 'The dry signal mixes with the return.'
    : 'Only the returned signal continues.';
  return `The mono send goes to the external effects. ${returns} ${dry}`;
}

export function EffectsLoopWiring({ enabled, direct, stereoReturn, input, output }: LoopRoute) {
  const returnPorts = stereoReturn ? stereoReturns : monoReturns;
  const sendPath =
    input === 'dual' ? `M0 25 H10 V75 H0 M10 50 H${sendPort} V100` : `M0 50 H${sendPort} V100`;
  const dryPath =
    input === output
      ? lanePositions[input].map((lane) => `M0 ${lane} H100`).join(' ')
      : 'M0 50 H38 M38 25 V75 M38 25 H100 M38 75 H100';
  const wetPaths = lanePositions[output].map((lane, index) => {
    const port = returnPorts[index] ?? returnPorts[0];
    return `M${port} 100 V${lane} H100`;
  });
  const dryTaps =
    input === 'dual'
      ? [
          [10, 25],
          [10, 75],
        ]
      : [[sendPort, 50]];

  return (
    <span aria-hidden="true">
      <svg
        className={styles.loopSchematic}
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        focusable="false"
      >
        {!enabled || direct ? (
          <path d={dryPath} className={direct && enabled ? styles.dryRoute : undefined} />
        ) : null}
        {enabled ? (
          <>
            <path d={sendPath} />
            {wetPaths.map((path) => (
              <path key={path} d={path} />
            ))}
            {direct ? (
              <>
                {dryTaps.map(([x, y]) => (
                  <circle key={y} cx={x} cy={y} r="1.7" />
                ))}
                {lanePositions[output].map((lane, index) => (
                  <circle key={lane} cx={returnPorts[index] ?? returnPorts[0]} cy={lane} r="2.2" />
                ))}
              </>
            ) : null}
          </>
        ) : null}
      </svg>
      <span className={styles.externalLoop} data-inactive={!enabled || undefined}>
        <span className={styles.externalCables}>
          <span
            className={styles.loopConnection}
            style={portStyles[sendPort]}
            data-direction="out"
          />
          {returnPorts.map((port) => (
            <span
              key={port}
              className={styles.loopConnection}
              style={portStyles[port]}
              data-direction="in"
            />
          ))}
        </span>
        <span className={styles.externalEffects}>
          <span className={styles.externalPorts}>
            <span>Send</span>
            <span>Return</span>
          </span>
          <span className={styles.externalTitle}>
            <span className={styles.fullTitle}>External effects</span>
            <span className={styles.shortTitle}>External FX</span>
          </span>
        </span>
      </span>
    </span>
  );
}
