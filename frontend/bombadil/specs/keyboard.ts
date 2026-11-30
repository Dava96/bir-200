import { eventually } from '@antithesishq/bombadil';
import { actions, extract } from '@antithesishq/bombadil/browser';
import { checkedAction, settingsUI } from './support.ts';

export { noUncaughtExceptions } from '@antithesishq/bombadil/browser/defaults/properties';
export { noSettingsProbeFailed } from './support.ts';

const attribute = 'data-bombadil-keyboard';
const keys = { Tab: 9, Enter: 13, Escape: 27 };

function readState(document) {
  return JSON.parse(document.documentElement?.getAttribute(attribute) ?? 'null');
}

function writeState(document, state) {
  document.documentElement.setAttribute(attribute, JSON.stringify(state));
}

const snapshot = extract(({ document, lastAction }) => ({
  state: readState(document),
  lastAction,
}));
const volume = (ui) => ui.field('input[data-commit-on-blur]', 'Headphone Volume');
const opener = (ui) => ui.button('Open backup');
const dialog = (ui) => ui.document.querySelector('[role="dialog"]');

function selectVolume(ui) {
  const field = volume(ui);
  field.focus();
  field.select();
}

async function focusIs(ui, target, description) {
  await ui.wait(() => target() === ui.document.activeElement, description);
}

function checkVolume(ui, value, dirty) {
  ui.check(volume(ui).value, value, 'Headphone Volume');
  if (dirty) {
    ui.dirty();
  } else {
    ui.clean();
  }
}

async function dialogOpens(ui) {
  await ui.wait(() => dialog(ui), 'discard dialog opens');
  await focusIs(ui, () => ui.button('Keep editing'), 'discard dialog focuses Keep editing');
}

async function dialogCloses(ui, outcome) {
  await ui.wait(() => !dialog(ui), `discard dialog closes after ${outcome}`);
  await focusIs(ui, () => opener(ui), `focus returns to Open backup after ${outcome}`);
}

function press(key, check) {
  const code = keys[key];
  return {
    action: () => ({ PressKey: { code } }),
    matches: (lastAction) => lastAction?.PressKey?.code === code,
    check,
  };
}

function type(valueKey, dirty) {
  return {
    action: (values) => ({ TypeText: { text: { Regexp: values[valueKey] } } }),
    matches: (lastAction, values) => lastAction?.TypeText?.text === values[valueKey],
    check: (ui, values) => checkVolume(ui, values[valueKey], dirty),
  };
}

const steps = [
  type('edited', false),
  press('Enter', async (ui, { edited }) => {
    checkVolume(ui, edited, true);
    await focusIs(ui, () => volume(ui), 'Enter leaves focus on Headphone Volume');
    selectVolume(ui);
  }),
  type('cancelled', true),
  press('Escape', async (ui, { edited }) => {
    checkVolume(ui, edited, true);
    await focusIs(ui, () => volume(ui), 'Escape leaves focus on Headphone Volume');
    selectVolume(ui);
  }),
  type('original', true),
  press('Tab', async (ui, { original }) => {
    await focusIs(
      ui,
      () => ui.field('[role="switch"]', 'Headphone Surround'),
      'Tab moves focus to Headphone Surround'
    );
    checkVolume(ui, original, false);
    selectVolume(ui);
  }),
  type('edited', false),
  press('Enter', (ui, { edited }) => {
    checkVolume(ui, edited, true);
    opener(ui).focus();
  }),
  press('Enter', dialogOpens),
  press('Enter', async (ui, { edited }) => {
    await dialogCloses(ui, 'Keep editing');
    checkVolume(ui, edited, true);
  }),
  press('Enter', dialogOpens),
  press('Tab', (ui) =>
    focusIs(ui, () => ui.button('Discard changes'), 'Tab moves to Discard changes inside dialog')
  ),
  press('Tab', (ui) =>
    ui.wait(
      () => dialog(ui)?.contains(ui.document.activeElement),
      'Tab stays inside discard dialog'
    )
  ),
  press('Escape', async (ui, { edited }) => {
    await dialogCloses(ui, 'Escape');
    checkVolume(ui, edited, true);
  }),
  press('Enter', dialogOpens),
  press('Tab', (ui) =>
    focusIs(ui, () => ui.button('Discard changes'), 'Discard changes receives focus')
  ),
  press('Enter', async (ui, { original }) => {
    await ui.wait(
      () => !opener(ui).disabled && volume(ui).value === original,
      'discard reopens the backup and restores the original value'
    );
    await dialogCloses(ui, 'Discard changes');
    checkVolume(ui, original, false);
  }),
];

const open = checkedAction('open keyboard fixture', async (document, window) => {
  const ui = settingsUI(document, window);
  await ui
    .wait(() => ui.button('Open .alb backup'), 'backup picker')
    .then((button) => button.click());
  await ui.wait(() => document.querySelector('#patch-inspector'), 'opened patch inspector');
  ui.button('Device Settings').click();
  const phones = await ui.wait(() => ui.tab('Phones'), 'Phones tab');
  phones.click();
  await ui.wait(() => phones.getAttribute('aria-selected') === 'true', 'Phones selected');
  const original = volume(ui).value;
  const [edited, cancelled] = ['41', '42', '43'].filter((candidate) => candidate !== original);
  selectVolume(ui);
  writeState(document, { index: 0, values: { original, edited, cancelled } });
});

const verify = checkedAction('verify keyboard step', async (document, window) => {
  const state = readState(document);
  await steps[state.index].check(settingsUI(document, window), state.values);
  writeState(document, { ...state, index: state.index + 1 });
});

export const keyboardActions = actions(() => {
  const { state, lastAction } = snapshot.current ?? {};
  if (!state) {
    return [open()];
  }
  const step = steps[state.index];
  if (!step) {
    return ['Wait'];
  }
  return [step.matches(lastAction, state.values) ? verify() : step.action(state.values)];
});

export const keyboardAndFocusChecked = eventually(
  () => snapshot.current?.state?.index === steps.length
).within(30, 'seconds');
