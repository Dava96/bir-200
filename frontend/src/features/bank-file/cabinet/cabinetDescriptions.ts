import type { CabOption } from '../../../../bindings/github.com/Dava96/bir-200/internal/bankfile';

export type CabinetAppearance =
  | 'natural'
  | 'jazz'
  | 'twin'
  | 'diamond'
  | 'tweed'
  | 'marshall'
  | 'bogner'
  | 'reflex'
  | 'wide'
  | 'tweeter'
  | 'ampeg'
  | 'celestion-112'
  | 'celestion-212'
  | 'celestion-412'
  | 'user-ir';

// BOSS IR-200 Sound List, pp. 3–6: https://static.roland.com/assets/media/pdf/IR-200_SoundList_eng02_W.pdf
const bossCabinets: Record<string, readonly [description: string, appearance: CabinetAppearance]> =
  {
    '112 NATURAL': ['1×12 Natural open-back cabinet', 'natural'],
    '212 JC-120': ['2×12 Roland JC-120 open-back cabinet', 'jazz'],
    '212 TWIN': ['2×12 Fender Twin Reverb open-back cabinet with Jensen C-12K speakers', 'twin'],
    '212 DIAMOND': ['2×12 VOX AC30 open-back cabinet with Celestion G12M Greenbacks', 'diamond'],
    '410 TWEED': ['4×10 Fender Bassman open-back cabinet with Jensen P10R speakers', 'tweed'],
    '412 CLASS ST': [
      '4×12 Marshall 1960B closed-back cabinet with Celestion G12M Greenbacks',
      'marshall',
    ],
    '412 BRIT STK': [
      '4×12 Marshall 1960B closed-back cabinet with Celestion G12T-75 speakers',
      'marshall',
    ],
    '412 BGR UB': [
      '4×12 Bogner Ubercab closed-back cabinet with Celestion G12M Greenbacks',
      'bogner',
    ],
    'B118 BAS REF': ['1×18 SWR Big Ben bass cabinet with rear reflex ports', 'reflex'],
    'B215 WIDE': ['2×15 wide-range closed-back bass cabinet', 'wide'],
    'B410 TWEETER': ['4×10 SWR Goliath closed-back bass cabinet with a horn tweeter', 'tweeter'],
    'B810 A 81': ['8×10 Ampeg 810E closed-back bass cabinet', 'ampeg'],
  };

const microphones: Record<string, string> = {
  DYN57: 'Shure SM57',
  DYN421: 'Sennheiser MD-421',
  CND451: 'AKG C451B',
  RBN121: 'Royer R-121',
  'D57+R121': 'Shure SM57 + Royer R-121 (equal mix)',
  CND87: 'Neumann U 87',
};

const vintage30Room = '4×12 closed-back Celestion Vintage 30 · Royer R-121, MD-421 and SM57 + room';

const celestionIRs: Record<string, string> = {
  '112 CEL-CREM R121 DARK': '1×12 open-back Celestion Cream · Royer R-121 (Dark)',
  '112 CEL-RUBY MULTI': '1×12 open-back Celestion Ruby · Multi-mic mix with Royer R-121',
  '212 CEL-BLUE D421 BALANC': '2×12 open-back Celestion Blue · Sennheiser MD-421 (Balanced)',
  '212 CEL-G12 R121 BALANC': '2×12 open-back Celestion Heritage G12H (55) · Royer R-121 (Balanced)',
  '412 CEL-V30 D57 FAT': '2×12 closed-back Celestion Vintage 30 · Shure SM57 (Fat)',
  '412 CEL-G12T R121 BALANC': '4×12 closed-back Celestion G12T-75 · Royer R-121 (Balanced)',
  '412 CEL-CRB D57 BRIGHT': '4×12 closed-back Celestion G12H-75 Creamback · Shure SM57 (Bright)',
  '412 CEL-GRB R121 BRIGHT': '4×12 closed-back Celestion G12M Greenback · Royer R-121 (Bright)',
  '412 CEL-G12 D421+R121':
    '4×12 closed-back Celestion Heritage G12H (55) · Sennheiser MD-421 + Royer R-121',
  '412 CEL-V30 MULTI+ROOM L': `${vintage30Room} · Left stereo channel`,
  '412 CEL-V30 MULTI+ROOM R': `${vintage30Room} · Right stereo channel`,
};

const capture = /^(.*) (\S+)-([SL])$/;

export function cabinetAppearance(option?: CabOption): CabinetAppearance | undefined {
  if (option?.group === 'User IRs') {
    return 'user-ir';
  }
  if (option?.group !== 'Factory') {
    return undefined;
  }
  const { label } = option;
  if (Object.hasOwn(celestionIRs, label)) {
    if (label.startsWith('112')) {
      return 'celestion-112';
    }
    // BOSS identifies this capture as a 2×12 in the Sound List despite the 412 label.
    return label.startsWith('212') || label === '412 CEL-V30 D57 FAT'
      ? 'celestion-212'
      : 'celestion-412';
  }
  const cabinet = capture.exec(label)?.[1];
  return cabinet && Object.hasOwn(bossCabinets, cabinet) ? bossCabinets[cabinet][1] : undefined;
}

export function cabinetDescription({ group, label }: CabOption) {
  if (group !== 'Factory') {
    return undefined;
  }
  if (label === 'THRU') {
    return 'Bypasses the cabinet IR.';
  }
  if (Object.hasOwn(celestionIRs, label)) {
    return celestionIRs[label];
  }

  const match = capture.exec(label);
  if (!match) {
    return undefined;
  }
  const [, cabinet, mic, distance] = match;
  if (!Object.hasOwn(bossCabinets, cabinet) || !Object.hasOwn(microphones, mic)) {
    return undefined;
  }
  const micDistance = distance === 'S' ? 'Short mic distance' : 'Long mic distance';
  return `${bossCabinets[cabinet][0]} · ${microphones[mic]} · ${micDistance}`;
}
