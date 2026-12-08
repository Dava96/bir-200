import { WaveformIcon } from '@phosphor-icons/react/dist/csr/Waveform';
import type { CabinetAppearance } from './cabinetDescriptions';
import styles from './CabinetFace.module.css';

type SpeakerLayout = 'single' | 'pair' | 'vertical-pair' | 'quad' | 'tower';

const speakerLayouts: Record<Exclude<CabinetAppearance, 'user-ir'>, SpeakerLayout> = {
  natural: 'single',
  jazz: 'pair',
  twin: 'pair',
  diamond: 'pair',
  tweed: 'quad',
  marshall: 'quad',
  bogner: 'quad',
  reflex: 'single',
  wide: 'vertical-pair',
  tweeter: 'quad',
  ampeg: 'tower',
  'celestion-112': 'single',
  'celestion-212': 'pair',
  'celestion-412': 'quad',
};

const speakerCounts: Record<SpeakerLayout, number> = {
  single: 1,
  pair: 2,
  'vertical-pair': 2,
  quad: 4,
  tower: 8,
};

export function CabinetFace({ appearance }: { appearance: CabinetAppearance }) {
  const layout = appearance === 'user-ir' ? undefined : speakerLayouts[appearance];
  return (
    <span className={styles.cabinet} data-cabinet-face={appearance} aria-hidden="true">
      {layout ? (
        <span className={styles.grille} data-speaker-layout={layout}>
          {Array.from({ length: speakerCounts[layout] }, (_, index) => (
            <span key={index} className={styles.speaker} />
          ))}
        </span>
      ) : (
        <WaveformIcon size={18} />
      )}
    </span>
  );
}
