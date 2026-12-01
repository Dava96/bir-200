import type { CabOption } from '../../../../bindings/github.com/Dava96/bir-200/internal/bankfile';

// BOSS IR-200 Sound List, pp. 3–6: https://static.roland.com/assets/media/pdf/IR-200_SoundList_eng02_W.pdf
const bossCabinets: Record<string, string> = {
  '112 NATURAL': '1×12 Natural open-back cabinet',
  '212 JC-120': '2×12 Roland JC-120 open-back cabinet',
  '212 TWIN': '2×12 Fender Twin Reverb open-back cabinet with Jensen C-12K speakers',
  '212 DIAMOND': '2×12 VOX AC30 open-back cabinet with Celestion G12M Greenbacks',
  '410 TWEED': '4×10 Fender Bassman open-back cabinet with Jensen P10R speakers',
  '412 CLASS ST': '4×12 Marshall 1960B closed-back cabinet with Celestion G12M Greenbacks',
  '412 BRIT STK': '4×12 Marshall 1960B closed-back cabinet with Celestion G12T-75 speakers',
  '412 BGR UB': '4×12 Bogner Ubercab closed-back cabinet with Celestion G12M Greenbacks',
  'B118 BAS REF': '1×18 SWR Big Ben bass cabinet with rear reflex ports',
  'B215 WIDE': '2×15 wide-range closed-back bass cabinet',
  'B410 TWEETER': '4×10 SWR Goliath closed-back bass cabinet with a horn tweeter',
  'B810 A 81': '8×10 Ampeg 810E closed-back bass cabinet',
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

  const match = /^(.*) (\S+)-([SL])$/.exec(label);
  if (!match) {
    return undefined;
  }
  const [, cabinet, mic, distance] = match;
  if (!Object.hasOwn(bossCabinets, cabinet) || !Object.hasOwn(microphones, mic)) {
    return undefined;
  }
  const micDistance = distance === 'S' ? 'Short mic distance' : 'Long mic distance';
  return `${bossCabinets[cabinet]} · ${microphones[mic]} · ${micDistance}`;
}
