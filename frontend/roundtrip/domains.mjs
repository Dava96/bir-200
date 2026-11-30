const ampModels = [
  'Thru',
  'Natural',
  'JC-120',
  'Twin Combo',
  'Diamond Amp',
  'Tweed Combo',
  'X-Hi Gain',
  'British Stack',
  'BGR UB Metal',
  'Natural Bass',
  'X-Drive Bass',
  'Concert Bass',
];

const gains = [
  ['lowGain', 'Low gain'],
  ['highGain', 'High gain'],
  ['parametricLevel', 'Level'],
  ['lowMidGain', 'Low-mid gain'],
  ['highMidGain', 'High-mid gain'],
];
const bands = [
  '31.5 Hz',
  '63 Hz',
  '125 Hz',
  '250 Hz',
  '500 Hz',
  '1 kHz',
  '2 kHz',
  '4 kHz',
  '8 kHz',
  '16 kHz',
];

const input = (key, label) => ({ key, label, kind: 'number' });
const level = (key, label) => input(key, `${label} value`);
const gain = (key, label) => level(key, `${label} (dB)`);
const flag = (key, label) => ({ key, label, kind: 'switch' });
const choices = (key, label, options, kind = 'choice') => ({ key, label, options, kind });

function channel(side, fields) {
  return fields.map((field) => ({ ...field, key: `${side}.${field.key}` }));
}

export const domains = {
  amp: {
    section: 'Amp,',
    numericDraft: 'Gain',
    fields: [
      choices('model', 'Amp model', ampModels),
      choices('gainMode', 'Gain mode', ['Low', 'Middle', 'High'], 'radio'),
      flag('solo', 'Solo'),
      level('gain', 'Gain'),
      level('level', 'Level'),
      level('bass', 'Bass'),
      level('middle', 'Middle'),
      level('treble', 'Treble'),
      level('soloLevel', 'Solo level'),
    ],
  },
  noise: {
    section: 'Noise Suppressor,',
    numericDraft: 'Release',
    fields: [level('threshold', 'Threshold'), level('release', 'Release')],
  },
  loop: {
    section: 'Send/Return,',
    fields: [
      flag('enabled', 'Effects loop'),
      choices('position', 'Position', ['Pre Cab', 'Post EQ']),
      choices('mode', 'Mode', [
        'Normal mono return',
        'Normal stereo return',
        'Direct mix mono return',
        'Direct mix stereo return',
      ]),
      level('sendLevel', 'Send level'),
      level('returnLevel', 'Return level'),
      level('adjust', 'Adjust'),
    ],
  },
  cabinet: {
    section: 'Cabinet A',
    channelSection: 'Cabinet',
    link: 'Cabinet A/B Link',
    fields: [
      choices('outputMode', 'Output mode', ['Mono Mix', 'Stereo']),
      level('adjust', 'Cabinet adjust'),
    ],
    channels: ['a', 'b'].map((side) =>
      channel(side, [
        {
          key: 'selection',
          label: 'Cabinet / IR',
          kind: 'cabinet',
        },
        level('micLevel', 'Mic level'),
        level('directMix', 'Direct mix'),
      ])
    ),
  },
  eq: {
    section: 'EQ A',
    channelSection: 'EQ',
    link: 'EQ A/B Link',
    channels: ['a', 'b'].map((side) => channel(side, [flag('enabled', 'Equalizer')])),
    modes: [
      {
        label: 'Parametric',
        fields: [
          ...gains.map(([key, label]) => gain(key, label)),
          ...['Low', 'High'].flatMap((name) => [
            {
              key: `${name.toLowerCase()}MidFrequency`,
              label: `${name}-mid frequency`,
              kind: 'choice',
              unit: ' Hz',
            },
            { key: `${name.toLowerCase()}MidQ`, label: `${name}-mid Q`, kind: 'choice' },
          ]),
        ],
      },
      {
        label: 'Graphic',
        fields: [
          gain('graphicLevel', 'Level'),
          ...bands.map((label, i) => gain(`band${i}`, label)),
        ],
      },
    ],
  },
  ambience: {
    section: 'Ambience',
    fields: [
      choices('mode', 'Mode', ['Stereo', 'Dual Mono']),
      choices('type', 'Type', ['Thru', 'Room', 'Studio', 'Hall']),
      { ...input('timeMs', 'Time (s)'), divisor: 1000 },
      level('tone', 'Tone'),
      level('effectLevel', 'Effect level'),
    ],
  },
};
