import styles from './PedalFace.module.css';

type Effect = 'noise' | 'eq' | 'ambience';

const equalizerFaders = [0, 1, 2, 3];

export function PedalFace({ effect }: { effect: Effect }) {
  return (
    <span className={styles.pedal} data-pedal-face={effect} aria-hidden="true">
      <span className={styles.controls}>
        {effect === 'eq'
          ? equalizerFaders.map((fader) => <span key={fader} className={styles.fader} />)
          : null}
      </span>
      <span className={styles.tread} />
    </span>
  );
}
