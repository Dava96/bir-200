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
const returnChannels = ['A', 'B'];
const portStyles = Object.fromEntries(
  [sendPort, ...monoReturns, ...stereoReturns].map((port) => [
    port,
    { '--jack-x': `${port}%` } as CSSProperties,
  ])
);

function patchCable(port: number, bend: number) {
  return `M${port} 0 C${port} 6 ${port + bend} 12 ${port} 18`;
}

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
      ? lanePositions[input]
          .map(
            (lane) =>
              `M0 ${lane} C20 ${lane} 23 ${lane - 5} 36 ${lane} S52 ${lane + 5} 66 ${lane} S82 ${lane - 3} 100 ${lane}`
          )
          .join(' ')
      : 'M0 50 C45 50 56 25 100 25 M0 50 C45 50 56 75 100 75';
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
    <span className={styles.patchBay} data-inactive={!enabled || undefined} aria-hidden="true">
      <svg
        className={styles.loopSchematic}
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        focusable="false"
      >
        {!enabled || direct ? (
          <path d={dryPath} data-loop-path={enabled ? 'direct' : 'bypass'} />
        ) : null}
        {enabled ? (
          <>
            <path d={sendPath} data-loop-path="send" />
            {wetPaths.map((path) => (
              <path key={path} d={path} data-loop-path="return" />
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
      <span className={styles.jackPanel}>
        <span className={styles.externalPorts}>
          <span>Send</span>
          <span>Return</span>
        </span>
        <span className={styles.loopJack} data-jack="send" style={portStyles[sendPort]} />
        {returnPorts.map((port, index) => (
          <span key={port} className={styles.loopJack} data-jack="return" style={portStyles[port]}>
            {stereoReturn ? (
              <span className={styles.loopJackLabel}>{returnChannels[index]}</span>
            ) : null}
          </span>
        ))}
      </span>
      <span className={styles.externalLoop}>
        <svg
          className={styles.externalCables}
          viewBox="0 0 100 18"
          preserveAspectRatio="none"
          focusable="false"
        >
          <path
            className={styles.loopConnection}
            data-direction="out"
            d={patchCable(sendPort, 9)}
          />
          {returnPorts.map((port, index) => (
            <path
              key={port}
              className={styles.loopConnection}
              data-direction="in"
              d={patchCable(port, index === 0 ? -8 : -6)}
            />
          ))}
          {enabled ? (
            <>
              <path
                className={styles.cableArrow}
                data-direction="out"
                d={`M${sendPort - 1} 13 l1 4 4 -2`}
              />
              {returnPorts.map((port) => (
                <path
                  key={port}
                  className={styles.cableArrow}
                  data-direction="in"
                  d={`M${port - 3} 5 l3 -4 2 4`}
                />
              ))}
            </>
          ) : null}
        </svg>
        <span className={styles.externalEffects}>
          <span className={styles.fullTitle}>External effects</span>
          <span className={styles.shortTitle}>External FX</span>
        </span>
      </span>
    </span>
  );
}
