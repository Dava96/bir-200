import { eventually } from '@antithesishq/bombadil';
import { actions, extract } from '@antithesishq/bombadil/browser';
import { step } from '../support.ts';
import { eqProbe, eqProbes, probeEQLink } from './global-eq.ts';

const sections = [
  'Input',
  'Output Select',
  'Phones',
  'Global EQ',
  'Memory Extent',
  'EXP Hold',
  'USB',
  'Other',
  'Modules',
];

const progress = extract((state) =>
  (state.document.documentElement?.getAttribute('data-device-settings-tested') ?? '').split('|')
);

const open = step('open', async ({ document, button, tab, wait, clean }) => {
  button('Device Settings').click();
  const screen = await wait(
    () => document.querySelector('section[aria-labelledby="device-settings-title"]:not([hidden])'),
    'Device Settings'
  );
  if (!screen.textContent.includes('Open an IR-200 backup')) {
    throw new Error('Missing Device Settings empty state');
  }
  await wait(
    () =>
      Array.from(screen.querySelectorAll('button')).find(
        (element) => element.textContent.trim() === 'Open .alb backup'
      ),
    'backup picker'
  ).then((picker) => picker.click());
  await wait(() => tab('Input'), 'device settings tabs');
  clean();
});

const probes = {
  Input: async ({ field, probeSelect }) => {
    await probeSelect(field('select', 'Input Preference'));
  },
  'Output Select': async ({ field, select, flip, check, dirty, probeSelect }) => {
    const link = field('[role="switch"]', 'A/B Link');
    const outputA = field('select', 'Output A Type');
    const outputB = field('select', 'Output B Type');
    const originalLink = link.checked;
    const originalA = outputA.value;
    const originalB = outputB.value;
    check(outputB.disabled, originalLink, 'Output B availability follows link');
    if (originalLink) {
      await flip(link);
    }
    await probeSelect(outputB);
    await select(outputB, originalB === '10' ? '0' : '10');
    dirty();
    const editedB = outputB.value;
    await flip(link);
    check(outputB.disabled, true, 'linked Output B disabled');
    await probeSelect(outputA);
    await select(outputA, originalA === '10' ? '0' : '10');
    await flip(link);
    check(outputB.value, editedB, 'unlinked Output B restores its independent draft');
    await select(outputA, originalA);
    await select(outputB, originalB);
    if (originalLink) {
      await flip(link);
    }
  },
  'Global EQ': probeEQLink,
};

const numbers = {
  Phones: [
    ['Headphone Volume', 0, 100],
    ['Headphone Ambience Level', 0, 100],
  ],
  'Memory Extent': [
    ['Min Memory', 1, 128],
    ['Max Memory', 1, 128],
  ],
  USB: [
    'Dry Out Level',
    'EFX In Level',
    'Vendor EFX Out Level',
    'Vendor Mix In Level',
    'Vendor Loopback Level',
    'Generic EFX Out Level',
    'Generic Mix In Level',
    'Generic Loopback Level',
  ].map((label) => [label, 0, 200]),
  Other: [['LCD Contrast', 1, 16]],
};
const switches = {
  Phones: ['Headphone Surround'],
  'EXP Hold': ['EXP PDL Hold'],
  USB: ['Vendor Loopback Switch', 'Generic Loopback Switch'],
  Other: ['Panel Lock'],
  Modules: ['Amp On/Off', 'Cabinet On/Off', 'Ambience On/Off'],
};
const choices = { USB: ['USB Mode'], Other: ['Auto Off'] };

const tests = new Map(
  sections.map((label) => [
    label,
    step(label, async (context) => {
      const {
        document,
        tab,
        wait,
        check,
        field,
        key,
        flip,
        probeNumber,
        probeSelect,
        dirty,
        clean,
      } = context;
      const current = document.querySelector('[role="tab"][aria-selected="true"]');
      const next = sections[(sections.indexOf(current.textContent.trim()) + 1) % sections.length];
      current.focus();
      key(current, 'ArrowRight');
      await wait(
        () => tab(next).getAttribute('aria-selected') === 'true',
        'keyboard moves selection to next tab'
      );
      check(document.activeElement, tab(next), 'keyboard focus follows the selected tab');
      tab(label).click();
      await wait(() => tab(label).getAttribute('aria-selected') === 'true', `${label} selected`);
      if (probes[label]) {
        await probes[label](context);
      }
      for (const [name, min, max] of numbers[label] ?? []) {
        await probeNumber(name, min, max);
      }
      for (const name of switches[label] ?? []) {
        const input = field('[role="switch"]', name);
        await flip(input);
        dirty();
        await flip(input);
        clean();
      }
      for (const name of choices[label] ?? []) {
        await probeSelect(field('select', name));
        clean();
      }
      clean();
    }),
  ])
);
for (const channel of ['A', 'B']) {
  for (const probe of eqProbes) {
    const name = `EQ ${channel} ${probe.name}`;
    tests.set(name, step(name, eqProbe(channel, probe)));
  }
}
for (const profiles of [
  [1, 2, 3, 4, 5],
  [6, 7, 8, 9, 10],
]) {
  const name = `Input profiles ${profiles[0]}–${profiles.at(-1)}`;
  tests.set(
    name,
    step(name, async ({ tab, wait, field, select, probeNumber, clean }) => {
      const inputTab = tab('Input');
      inputTab.click();
      await wait(() => inputTab.getAttribute('aria-selected') === 'true', 'Input selected');
      const profile = field('select', 'Setting');
      const original = profile.value;
      for (const index of profiles) {
        await select(profile, `input${index}`);
        clean();
        await probeNumber(`Setting ${index} Level (dB)`, -20, 20);
      }
      await select(profile, original);
    })
  );
}

export const deviceSettingsActions = actions(() => {
  if (!progress.current?.includes('open')) {
    return [open()];
  }
  const pending = [];
  for (const [name, test] of tests) {
    if (!progress.current.includes(name)) {
      pending.push(test(1), test(2), test(3));
    }
  }
  return pending;
});
export function sweepComplete() {
  return [...tests.keys()].every((name) => progress.current?.includes(name));
}

export const reversibleSettingsEdits = eventually(sweepComplete).within(55, 'seconds');
