import { Model } from '../../../../bindings/github.com/Dava96/bir-200-core/amp/models';
import styles from './AmpFace.module.css';

const faces: Partial<Record<Model, string>> = {
  [Model.JC120]: 'jazz',
  [Model.TwinCombo]: 'twin',
  [Model.DiamondAmp]: 'diamond',
  [Model.TweedCombo]: 'tweed',
  [Model.BritishStack]: 'british',
  [Model.BgrUbMetal]: 'metal',
  [Model.ConcertBass]: 'concert',
  [Model.Natural]: 'digital',
  [Model.XHiGain]: 'digital',
  [Model.NaturalBass]: 'digital',
  [Model.XDriveBass]: 'digital',
};

export function AmpFace({ model }: { model: Model }) {
  const face = faces[model];
  if (!face) {
    return null;
  }
  return (
    <span className={styles.chassis} data-amp-face={face} aria-hidden="true">
      <span className={styles.faceplate} />
      <span className={styles.grille} />
    </span>
  );
}
