import { always, eventually } from '@antithesishq/bombadil';
import { actions, extract } from '@antithesishq/bombadil/browser';
import { checkedAction, settingsUI, step } from './support.ts';

export { noUncaughtExceptions } from '@antithesishq/bombadil/browser/defaults/properties';
export { noSettingsProbeFailed } from './support.ts';

const opened = 'open control fixture';
const memorySource = '0';
const systemSource = '1';
const memoryPicker = 'Memory to edit';
const expressionSource = 'Expression pedal settings source';
const expressionAction = 'Expression pedal function';
const program = 'Program change';
const destination = 'Destination memory';

const selectField = (ui, label) => ui.field('select', label);
const read = (ui, label) => selectField(ui, label).value;
const select = (ui, label, value) => ui.select(selectField(ui, label), value);

function options(ui, label) {
  return Array.from(selectField(ui, label).options, (item) => item.value);
}

function sampleValue(values, original, sample) {
  const alternatives = values.filter((value) => value !== original);
  if (!alternatives.length) {
    throw new Error('The fixture must offer at least two options');
  }
  const fractions = [0, 0.5, 1];
  const fraction = fractions[(sample - 1) % fractions.length];
  return alternatives[Math.round((alternatives.length - 1) * fraction)];
}

async function chooseMemory(ui, memory, action) {
  if (read(ui, memoryPicker) === memory) {
    return;
  }
  const previous = selectField(ui, action);
  await select(ui, memoryPicker, memory);
  await ui.wait(() => {
    try {
      return selectField(ui, action) !== previous;
    } catch {
      return false;
    }
  }, `memory ${memory} assignment loaded`);
}

function checkDraft(ui, memory, device) {
  const outputs = [...ui.document.querySelectorAll('output')].map((item) =>
    item.textContent.trim()
  );
  const save = ui.button('Save to File');
  ui.check(outputs.includes('Unsaved device settings'), device, 'device draft feedback');
  ui.check(outputs.includes('Unsaved backup edits'), memory && !device, 'memory draft feedback');
  ui.check(
    !save.disabled && save.getAttribute('aria-disabled') !== 'true',
    memory || device,
    'save availability'
  );
}

const footswitchParameters = {
  Memory: 'memory target',
  'Amplifier Solo': 'solo mode',
  Equalizer: 'equalizer channels',
};

function checkFootswitchParameter(ui, action) {
  if (action === expressionAction) {
    return;
  }
  const input = selectField(ui, action);
  const selected = input.selectedOptions[0].label;
  const labels = Array.from(input.closest('section').querySelectorAll('select')).flatMap((select) =>
    Array.from(select.labels, (label) => label.textContent.trim())
  );
  const control = action.slice(0, -' action'.length);
  for (const parameter of Object.values(footswitchParameters)) {
    ui.check(
      labels.includes(`${control} ${parameter}`),
      parameter === footswitchParameters[selected],
      `${action} shows the right parameter for ${selected}`
    );
  }
}

async function probeScopes(ui, source, action, sample) {
  const originalSource = read(ui, source);
  await select(ui, source, systemSource);
  const systemValue = read(ui, action);
  await select(ui, source, memorySource);
  const first = read(ui, memoryPicker);
  const second = sampleValue(options(ui, memoryPicker).slice(-4), first, sample);
  const firstValue = read(ui, action);
  await chooseMemory(ui, second, action);
  const secondValue = read(ui, action);
  const memoryEdit = sampleValue(options(ui, action), secondValue, sample);
  await select(ui, action, memoryEdit);
  checkFootswitchParameter(ui, action);
  checkDraft(ui, true, originalSource !== memorySource);
  await chooseMemory(ui, first, action);
  ui.check(read(ui, action), firstValue, 'another memory retains its original assignment');

  await select(ui, source, systemSource);
  ui.check(read(ui, action), systemValue, 'memory edit does not affect the system assignment');
  const systemEdit = sampleValue(options(ui, action), systemValue, sample + 1);
  await select(ui, action, systemEdit);
  checkFootswitchParameter(ui, action);
  checkDraft(ui, true, true);
  await select(ui, source, memorySource);
  ui.check(read(ui, action), firstValue, 'system edit does not affect the selected memory');
  await chooseMemory(ui, second, action);
  ui.check(read(ui, action), memoryEdit, 'memory draft survives changing scope and memory');
  await select(ui, action, secondValue);

  await select(ui, source, systemSource);
  ui.check(read(ui, action), systemEdit, 'system draft survives switching to Memory');
  await select(ui, action, systemValue);
  await select(ui, source, memorySource);
  await chooseMemory(ui, first, action);
  await select(ui, source, originalSource);
  checkDraft(ui, false, false);
}

async function probeExpression(ui, sample) {
  await probeScopes(ui, expressionSource, expressionAction, sample);
  const originalSource = read(ui, expressionSource);
  await select(ui, expressionSource, systemSource);
  const originalAction = read(ui, expressionAction);
  const returns = Array.from(selectField(ui, expressionAction).options).find(
    (item) => item.label === 'Effects Loop Return Level'
  );
  await select(ui, expressionAction, returns.value);
  const minimum = ui.field('input[data-commit-on-blur]', 'Minimum');
  const maximum = ui.field('input[data-commit-on-blur]', 'Maximum');
  const originalMinimum = minimum.value;
  const originalMaximum = maximum.value;
  const deviceDraft = originalSource !== systemSource || originalAction !== returns.value;
  await ui.type(maximum, '201');
  ui.check(maximum.getAttribute('aria-invalid'), 'true', 'out-of-range endpoint is rejected');
  checkDraft(ui, false, deviceDraft);
  ui.key(maximum, 'Escape');
  await ui.wait(
    () => maximum.value === originalMaximum && !maximum.hasAttribute('aria-invalid'),
    'Escape restores the endpoint'
  );
  const value = sampleValue(['0', '50', '100', '150', '200'], originalMaximum, sample);
  await ui.type(maximum, value);
  ui.check(maximum.getAttribute('aria-invalid'), null, 'valid expression endpoint is accepted');
  ui.check(minimum.value, originalMinimum, 'editing maximum preserves minimum');
  checkDraft(ui, false, true);
  await ui.type(maximum, originalMaximum);
  await select(ui, expressionAction, originalAction);
  await select(ui, expressionSource, originalSource);
  checkDraft(ui, false, false);
}

async function probeMIDI(ui, sample) {
  const switches = [
    'Receive program changes',
    'Transmit program changes',
    'Receive control changes',
    'Transmit control changes',
  ].map((name) => ui.field('[role="switch"]', name));
  for (const target of switches) {
    const others = switches.filter((item) => item !== target);
    const original = others.map((item) => item.checked);
    await ui.flip(target);
    checkDraft(ui, false, true);
    others.forEach((item, index) =>
      ui.check(item.checked, original[index], 'other MIDI switch states are preserved')
    );
    await ui.flip(target);
    checkDraft(ui, false, false);
  }
  for (const name of [
    'Receive channel',
    'Transmit channel',
    'MIDI Thru',
    'USB Thru',
    'Down footswitch',
  ]) {
    const original = read(ui, name);
    await select(ui, name, sampleValue(options(ui, name), original, sample));
    checkDraft(ui, false, true);
    await select(ui, name, original);
    checkDraft(ui, false, false);
  }
}

async function probeProgramMap(ui, sample) {
  const initialProgram = read(ui, program);
  const first = options(ui, program).at(-1);
  const second = sampleValue(options(ui, program).slice(0, -1).slice(0, 4), first, sample);
  await select(ui, program, first);
  const firstValue = read(ui, destination);
  await select(ui, program, second);
  const secondValue = read(ui, destination);
  await select(ui, program, first);
  const values = options(ui, destination);
  const firstEdit = sampleValue([values[0], values[42], values.at(-1)], firstValue, sample);
  await select(ui, destination, firstEdit);
  checkDraft(ui, false, true);
  await select(ui, program, second);
  ui.check(
    read(ui, destination),
    secondValue,
    'first program edit does not change another mapping'
  );
  const secondEdit = sampleValue(values.slice(-4), secondValue, sample);
  await select(ui, destination, secondEdit);
  await select(ui, program, first);
  ui.check(read(ui, destination), firstEdit, 'another program edit preserves the first mapping');
  await select(ui, destination, firstValue);
  checkDraft(ui, false, true);
  await select(ui, program, second);
  ui.check(
    read(ui, destination),
    secondEdit,
    'restoring the first program preserves the second draft'
  );
  await select(ui, destination, secondValue);
  await select(ui, program, initialProgram);
  checkDraft(ui, false, false);
}

const probes = new Map([
  [
    'Down and Up Footswitches',
    step('Down and Up Footswitches', async (ui, sample) => {
      await probeScopes(ui, 'Down settings source', 'Down action', sample);
      await probeScopes(ui, 'Up settings source', 'Up action', sample);
    }),
  ],
  [
    'External Footswitches',
    step('External Footswitches', async (ui, sample) => {
      for (const number of [1, 2]) {
        const label = `External footswitch ${number}`;
        await probeScopes(ui, `${label} settings source`, `${label} action`, sample);
      }
    }),
  ],
  ['Expression Pedal', step('Expression Pedal', probeExpression)],
  ['MIDI Settings', step('MIDI Settings', probeMIDI)],
  ['MIDI Program Change Map', step('MIDI Program Change Map', probeProgramMap)],
]);

const open = step(opened, async (ui) => {
  await ui
    .wait(() => ui.button('Open .alb backup'), 'backup picker')
    .then((button) => button.click());
  await ui.wait(() => ui.document.querySelector('#patch-inspector'), 'opened memory');
  ui.button('Device Settings').click();
  await ui.wait(() => ui.tab('Input'), 'Device Settings tabs');
  checkDraft(ui, false, false);
});

const navigate = checkedAction('open control settings section', async (document, window, label) => {
  const ui = settingsUI(document, window);
  const target = ui.tab(label);
  target.focus();
  target.click();
  await ui.wait(() => target.getAttribute('aria-selected') === 'true', `${label} selected`);
  ui.check(document.activeElement, target, 'focus follows the selected tab');
});

const snapshot = extract(({ document }) => {
  const completed = (
    document.documentElement?.getAttribute('data-device-settings-tested') ?? ''
  ).split('|');
  const active =
    document.querySelector('[role="tab"][aria-selected="true"]')?.textContent.trim() ?? '';
  const outputs = Array.from(document.querySelectorAll('output'), (item) =>
    item.textContent.trim()
  );
  const save = Array.from(document.querySelectorAll('button')).find(
    (item) => item.textContent.trim() === 'Save to File'
  );
  return {
    completed,
    active,
    clean:
      !outputs.includes('Unsaved device settings') &&
      !outputs.includes('Unsaved backup edits') &&
      !outputs.includes('File saved') &&
      save?.getAttribute('aria-disabled') === 'true',
  };
});

export const controlActions = actions(() => {
  const { active, completed } = snapshot.current ?? { active: '', completed: [] };
  if (!completed.includes(opened)) {
    return [open()];
  }
  const pending = [...probes.keys()].filter((label) => !completed.includes(label));
  const probe = probes.get(active);
  const samples = probe ? [probe(1), probe(2), probe(3)] : [];
  if (pending.length) {
    return pending.includes(active) ? samples : pending.map((label) => navigate(label));
  }
  return [
    ...samples,
    ...[...probes.keys()].filter((label) => label !== active).map((label) => navigate(label)),
  ];
});

export const controlDraftsAreReversible = always(
  () => !snapshot.current?.completed.includes(opened) || snapshot.current.clean
);

export const allControlSectionsChecked = eventually(() =>
  [...probes.keys()].every((label) => snapshot.current?.completed.includes(label))
).within(30, 'seconds');
