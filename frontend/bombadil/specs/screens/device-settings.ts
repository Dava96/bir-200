import { eventually } from '@antithesishq/bombadil';
import { actions, extract } from '@antithesishq/bombadil/browser';
import { step } from '../support.ts';
import { eqProbe, eqProbes, probeEQLink } from './global-eq.ts';
import { inputProfileProbes, probeInputPreference } from './input.ts';
import { probeOutputSelect } from './output-select.ts';

const sections = [
  'Input',
  'Output Select',
  'Phones',
  'Global EQ',
  'Memory Extent',
  'Expression Pedal Hold',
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
  Input: probeInputPreference,
  'Output Select': probeOutputSelect,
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
  'Expression Pedal Hold': ['Hold expression pedal value'],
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
      const tabs = [...document.querySelectorAll('[role="tab"]')];
      const index = tabs.findIndex((tab) => tab.getAttribute('aria-selected') === 'true');
      const current = tabs[index];
      const next = tabs[(index + 1) % tabs.length];
      current.focus();
      key(current, 'ArrowDown');
      await wait(
        () => next.getAttribute('aria-selected') === 'true',
        'keyboard moves selection to next tab'
      );
      check(document.activeElement, next, 'keyboard focus follows the selected tab');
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
for (const [name, probe] of inputProfileProbes) {
  tests.set(name, probe);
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
