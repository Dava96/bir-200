import { Model } from '../../../../bindings/github.com/Dava96/bir-200-core/amp/models';

// BOSS IR-200 Sound List, p. 2: https://static.roland.com/assets/media/pdf/IR-200_SoundList_eng02_W.pdf
export const ampDescriptions: Record<Model, string> = {
  [Model.Thru]: 'Bypasses amp simulation.',
  [Model.Natural]: 'Clean guitar tone with less treble bite and low-end boom.',
  [Model.JC120]: 'Roland JC-120',
  [Model.TwinCombo]: 'Fender Twin Reverb',
  [Model.DiamondAmp]: 'VOX AC30',
  [Model.TweedCombo]: 'Fender Bassman 4×10 combo',
  [Model.XHiGain]:
    'High-gain guitar tone with BOSS Multi-Dimensional Processing for note separation.',
  [Model.BritishStack]: 'Marshall 1959',
  [Model.BgrUbMetal]: 'Bogner Uberschall high-gain channel',
  [Model.NaturalBass]: 'Clean, uncoloured bass tone.',
  [Model.XDriveBass]:
    'High-gain bass tone with BOSS Multi-Dimensional Processing for note separation.',
  [Model.ConcertBass]: 'Ampeg SVT',
};
