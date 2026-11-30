import { always, eventually } from '@antithesishq/bombadil';
import { actions, extract, registerCustomAction } from '@antithesishq/bombadil/browser';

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
const failure = extract((state) =>
  state.document.documentElement?.getAttribute('data-device-settings-failure')
);
export const noSettingsProbeFailed = always(() => !failure.current);

function step(name, perform) {
  return registerCustomAction(name, async (document, window, sample = 2) => {
    const settle = () => new Promise((done) => window.setTimeout(done, 20));
    async function wait(find, description) {
      const deadline = Date.now() + 4000;
      do {
        const value = find();
        if (value) {
          return value;
        }
        await settle();
      } while (Date.now() < deadline);
      throw new Error(`Timed out waiting for ${description}`);
    }
    function check(actual, expected, description) {
      if (actual !== expected) {
        throw new Error(`${description}: expected ${expected}, got ${actual}`);
      }
    }
    const query = (selector, root = document) => Array.from(root.querySelectorAll(selector));
    const named = (root, selector, label) =>
      query(selector, root).find(
        (element) =>
          element.getAttribute('aria-label') === label ||
          element.textContent.trim() === label ||
          Array.from(element.labels ?? []).some((entry) => entry.textContent.trim() === label)
      );
    const button = (name) => named(document, 'button', name);
    const status = (text) => query('output').some((element) => element.textContent === text);
    const pending = () => status('Unsaved device settings');
    const canSave = () => button('Save to File').getAttribute('aria-disabled') !== 'true';
    const panel = () =>
      document.getElementById(
        document.querySelector('[role="tab"][aria-selected="true"]').getAttribute('aria-controls')
      );
    const field = (selector, label) => {
      const element = named(panel(), selector, label);
      if (!element) {
        throw new Error(`Missing ${label}`);
      }
      return element;
    };
    const tab = (label) => named(document, '[role="tab"]', label);
    const key = (element, value) =>
      element.dispatchEvent(
        new window.KeyboardEvent('keydown', {
          key: value,
          code: value,
          bubbles: true,
          cancelable: true,
        })
      );
    const select = async (element, value) => {
      Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, 'value').set.call(
        element,
        value
      );
      element.dispatchEvent(new window.Event('change', { bubbles: true }));
      await settle();
      check(element.value, value, 'native select value');
    };
    const type = async (element, value) => {
      element.focus({ preventScroll: true });
      element.select();
      key(element, 'Unidentified');
      Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set.call(
        element,
        value
      );
      element.dispatchEvent(
        new window.InputEvent('input', {
          bubbles: true,
          data: value,
          inputType: 'insertReplacementText',
        })
      );
      await settle();
      check(
        element.value,
        value,
        `${element.getAttribute('aria-label') ?? element.id}: entered text`
      );
      key(element, 'Enter');
      await settle();
    };
    const flip = async (element) => {
      const previous = element.checked;
      element.click();
      await settle();
      check(element.checked, !previous, 'switch state');
    };
    const dirty = () => {
      check(pending(), true, 'unsaved device settings feedback');
      check(canSave(), true, 'save enabled for device draft');
    };
    const clean = () => {
      check(pending(), false, 'unsaved device settings feedback cleared');
      check(canSave(), false, 'save disabled after restoring original settings');
    };
    async function probeNumber(label, min, max) {
      const input = field('input[data-commit-on-blur]', label);
      const original = input.value;
      const restored = pending() ? dirty : clean;
      for (const invalid of [min - 1, max + 1, min + 0.5]) {
        await type(input, String(invalid));
        check(input.getAttribute('aria-invalid'), 'true', `${label}: reject ${invalid}`);
        restored();
        key(input, 'Escape');
        await wait(
          () => input.value === original && input.getAttribute('aria-invalid') !== 'true',
          `${label} restored`
        );
      }
      const interior = min + Math.round(((max - min) * sample) / 4);
      for (const value of [min, interior, max]) {
        await type(input, String(value));
        check(input.getAttribute('aria-invalid'), null, `${label}: accept ${value}`);
        check(Number(input.value), value, `${label} draft`);
        if (value !== Number(original)) {
          dirty();
        }
      }
      await type(input, original);
      restored();
    }
    async function probeSelect(input) {
      const original = input.value;
      for (const option of Array.from(input.options)) {
        await select(input, option.value);
        if (option.value !== original) {
          dirty();
        }
      }
      await select(input, original);
    }
    async function probeCombobox(label) {
      const input = field('input[role="combobox"]', label);
      const original = input.value;
      const restored = pending() ? dirty : clean;
      const options = async () => {
        input.click();
        return wait(() => {
          if (input.getAttribute('aria-expanded') !== 'true') {
            return false;
          }
          const list = document.getElementById(input.getAttribute('aria-controls'));
          const entries = list ? query('[role="option"]', list) : [];
          return entries.length > 0 && entries;
        }, `${label} options`);
      };
      const entries = await options();
      const labels = entries.map((entry) => entry.textContent.trim());
      for (const [index, value] of [...labels, original].entries()) {
        const visible = index === 0 ? entries : await options();
        const option = visible.find((entry) => entry.textContent.trim() === value);
        if (!option) {
          throw new Error(`${label} is missing '${value}'`);
        }
        option.click();
        await wait(
          () => input.value === value && input.getAttribute('aria-expanded') !== 'true',
          `${label} set to ${value}`
        );
        if (value !== original) {
          dirty();
        }
      }
      restored();
    }
    try {
      await perform({
        document,
        button,
        check,
        wait,
        settle,
        tab,
        key,
        panel,
        field,
        select,
        flip,
        probeNumber,
        probeSelect,
        probeCombobox,
        dirty,
        clean,
      });
    } catch (error) {
      document.documentElement.setAttribute('data-device-settings-failure', String(error));
      throw error;
    }
    const prior = document.documentElement.getAttribute('data-device-settings-tested');
    document.documentElement.setAttribute(
      'data-device-settings-tested',
      prior ? `${prior}|${name}` : name
    );
  });
}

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
  'Global EQ': async ({ field, panel, flip, check, dirty, settle }) => {
    const link = field('[role="switch"]', 'EQ A/B Link');
    const originalLink = link.checked;
    if (originalLink) {
      await flip(link);
    }
    const channel = async (name) => {
      field('input[type="radio"]', `Channel ${name}`).labels[0].click();
      await settle();
      check(
        panel().querySelector('h3').textContent.trim(),
        `Global EQ ${name}`,
        'EQ channel heading'
      );
    };
    await channel('B');
    const originalB = field('[role="switch"]', 'Equalizer').checked;
    await flip(field('[role="switch"]', 'Equalizer'));
    dirty();
    const graphic = field('input[type="radio"]', 'Graphic');
    const originalGraphic = graphic.checked;
    const chooseMode = async (name) => {
      field('input[type="radio"]', name).labels[0].click();
      await settle();
      check(field('input[type="radio"]', name).checked, true, 'EQ mode');
    };
    await chooseMode(originalGraphic ? 'Parametric' : 'Graphic');
    await channel('A');
    const originalA = field('[role="switch"]', 'Equalizer').checked;
    await channel('B');
    check(
      field('[role="switch"]', 'Equalizer').checked,
      !originalB,
      'EQ B draft survives channel switch'
    );
    check(
      field('input[type="radio"]', 'Graphic').checked,
      !originalGraphic,
      'EQ B mode draft survives channel switch'
    );
    await chooseMode(originalGraphic ? 'Graphic' : 'Parametric');
    await flip(field('[role="switch"]', 'Equalizer'));
    await channel('A');
    check(field('[role="switch"]', 'Equalizer').checked, originalA, 'EQ A unaffected by B edits');
    await flip(field('[role="switch"]', 'Equalizer'));
    dirty();
    await flip(field('[role="switch"]', 'Equalizer'));
    await flip(link);
    check(panel().querySelector('h3').textContent.trim(), 'Global EQ A/B', 'linked EQ heading');
    if (!originalLink) {
      await flip(link);
    }
  },
};

const eqProbes = [
  {
    name: 'Parametric gains',
    mode: 'Parametric',
    gains: ['Low gain', 'Low-mid gain', 'High-mid gain', 'High gain', 'Level'],
  },
  { name: 'Low-mid filter', mode: 'Parametric', choices: ['Low-mid frequency', 'Low-mid Q'] },
  { name: 'High-mid filter', mode: 'Parametric', choices: ['High-mid frequency', 'High-mid Q'] },
  {
    name: 'Graphic low bands',
    mode: 'Graphic',
    gains: ['31.5 Hz', '63 Hz', '125 Hz', '250 Hz', '500 Hz'],
  },
  {
    name: 'Graphic high bands and level',
    mode: 'Graphic',
    gains: ['1 kHz', '2 kHz', '4 kHz', '8 kHz', '16 kHz', 'Level'],
  },
];

function eqProbe(channel, { mode, gains = [], choices = [] }) {
  return async ({ tab, wait, field, flip, probeNumber, probeCombobox, clean }) => {
    const eqTab = tab('Global EQ');
    eqTab.click();
    await wait(() => eqTab.getAttribute('aria-selected') === 'true', 'Global EQ selected');
    const link = field('[role="switch"]', 'EQ A/B Link');
    const linked = link.checked;
    if (linked) {
      await flip(link);
    }
    async function radio(label) {
      const input = field('input[type="radio"]', label);
      input.labels[0].click();
      await wait(() => input.checked, `${label} selected`);
    }
    await radio(`Channel ${channel}`);
    const originalMode = field('input[type="radio"]', 'Graphic').checked ? 'Graphic' : 'Parametric';
    await radio(mode);
    for (const control of gains) {
      await probeNumber(`${control} (dB) value`, -20, 20);
    }
    for (const control of choices) {
      await probeCombobox(control);
    }
    await radio(originalMode);
    if (linked) {
      await flip(link);
    }
    clean();
  };
}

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

const idle = registerCustomAction('idle', async () => {});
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
  return pending.length ? pending : [idle()];
});
export const reversibleSettingsEdits = eventually(() =>
  [...tests.keys()].every((name) => progress.current?.includes(name))
).within(55, 'seconds');
