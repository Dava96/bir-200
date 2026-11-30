import { eventually } from '@antithesishq/bombadil';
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

function step(name, perform) {
  return registerCustomAction(name, async (document, window) => {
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
      type,
      flip,
      dirty,
      clean,
    });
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
  Input: async ({ field, select, type, check, dirty, clean }) => {
    const profile = field('select', 'Setting');
    const originalProfile = profile.value;
    const preference = field('select', 'Input Preference');
    const originalPreference = preference.value;
    for (let index = 1; index <= 10; index++) {
      await select(profile, `input${index}`);
      clean();
      const level = field('input', `Setting ${index} Level (dB)`);
      const original = level.value;
      await type(level, String(Number(original) === 0 ? 1 : 0));
      dirty();
      await type(level, original);
      check(level.value, original, `input profile ${index} restored`);
      clean();
    }
    await select(profile, originalProfile);
    await select(preference, originalPreference === '10' ? '0' : '10');
    dirty();
    await select(preference, originalPreference);
  },
  'Output Select': async ({ field, select, flip, check, dirty }) => {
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
    await select(outputB, originalB === '10' ? '0' : '10');
    dirty();
    const editedB = outputB.value;
    await flip(link);
    check(outputB.disabled, true, 'linked Output B disabled');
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
    if (originalLink) {
      await flip(link);
      check(panel().querySelector('h3').textContent.trim(), 'Global EQ A/B', 'linked EQ heading');
    }
  },
};

const numbers = {
  Phones: [
    ['Headphone Volume', 101],
    ['Headphone Ambience Level', 101],
  ],
  'Memory Extent': [
    ['Min Memory', 129],
    ['Max Memory', 129],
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
  ].map((label) => [label, 1000]),
  Other: [['LCD Contrast', 100]],
};
const switches = {
  Phones: ['Headphone Surround'],
  'EXP Hold': ['EXP PDL Hold'],
  USB: ['Vendor Loopback Switch', 'Generic Loopback Switch'],
  Other: ['Panel Lock'],
  Modules: ['Amp On/Off', 'Cabinet On/Off', 'Ambience On/Off'],
};
const choices = { USB: ['USB Mode'], Other: ['Auto Off'] };

const tests = sections.map((label) =>
  step(label, async (context) => {
    const { document, tab, wait, check, field, key, type, flip, select, dirty, clean } = context;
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
    for (const [name, invalid] of numbers[label] ?? []) {
      const input = field('input', name);
      const original = input.value;
      await type(input, String(invalid));
      check(input.getAttribute('aria-invalid'), 'true', `${name} out-of-range rejection`);
      clean();
      key(input, 'Escape');
      await wait(
        () => input.value === original && input.getAttribute('aria-invalid') !== 'true',
        `${name} restored`
      );
      const valid = name === 'Min Memory' ? 2 : Number(original) === 1 ? 2 : 1;
      await type(input, String(Number(original) === valid ? valid + 1 : valid));
      dirty();
      await type(input, original);
      clean();
    }
    for (const name of switches[label] ?? []) {
      const input = field('[role="switch"]', name);
      await flip(input);
      dirty();
      await flip(input);
      clean();
    }
    for (const name of choices[label] ?? []) {
      const input = field('select', name);
      const original = input.value;
      await select(
        input,
        Array.from(input.options).find((option) => option.value !== original).value
      );
      dirty();
      await select(input, original);
      clean();
    }
    clean();
  })
);

const idle = registerCustomAction('idle', async () => {});
export const deviceSettingsActions = actions(() => {
  if (!progress.current?.includes('open')) {
    return [open()];
  }
  const pending = tests.flatMap((test, index) =>
    progress.current.includes(sections[index]) ? [] : [test()]
  );
  return pending.length ? pending : [idle()];
});
export const reversibleSettingsEdits = eventually(() =>
  sections.every((label) => progress.current?.includes(label))
).within(25, 'seconds');
