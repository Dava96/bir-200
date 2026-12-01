import { eventually } from '@antithesishq/bombadil';
import { actions, extract } from '@antithesishq/bombadil/browser';
import { checkedAction, settingsUI } from '../support.ts';
import { comboboxOptions, editControl, optionsFor, settingsControls } from './fields.ts';
import profile from './profile.json' with { type: 'json' };

export { noUncaughtExceptions } from '@antithesishq/bombadil/browser/defaults/properties';
export { noSettingsProbeFailed } from '../support.ts';

const attribute = 'data-bombadil-settings-workflow';
const { tabs, registeredTabs } = profile;

function read(document) {
  return JSON.parse(document.documentElement?.getAttribute(attribute) ?? 'null');
}

function activeTab(ui) {
  return ui.document.querySelector('[role="tab"][aria-selected="true"]')?.textContent.trim();
}

async function selectTab(ui, name) {
  const tab = ui.tab(name);
  ui.check(Boolean(tab), true, `fixture has the ${name} tab`);
  tab.click();
  await ui.wait(() => activeTab(ui) === name, `${name} tab selected`);
}

async function observe(ui, state) {
  await ui.settle();
  const tab = activeTab(ui);
  await ui.wait(
    () => !ui.panel().textContent.includes('Loading memory settings…'),
    'memory settings loaded'
  );
  const controls = settingsControls(ui, tab);
  ui.check(
    new Set(controls.map(({ id }) => id)).size,
    controls.length,
    `unique control identities on ${tab}`
  );
  ui.check(
    controls.some(({ draft }) => draft),
    true,
    `fixture has editable settings on ${tab}`
  );

  const visible = new Set(controls.filter(({ draft }) => draft).map(({ id }) => id));
  for (const id of state.visible) {
    if (!visible.has(id) && state.entries[id].original !== state.entries[id].expected) {
      state.entries[id].leftWhileDirty = true;
    }
  }
  for (const { id, label, draft, memory, value } of controls) {
    if (!draft) {
      continue;
    }
    state.entries[id] ??= { original: value, expected: value, memory };
    const entry = state.entries[id];
    ui.check(value, entry.expected, `${tab} · ${label} ${id}`);
    if (entry.leftWhileDirty && entry.original !== entry.expected) {
      state.retained = true;
    }
  }

  const dirty = Object.values(state.entries).filter((entry) => entry.original !== entry.expected);
  const deviceDirty = dirty.some(({ memory }) => !memory);
  const memoryDirty = dirty.some(({ memory }) => memory);
  const output = Array.from(ui.document.querySelectorAll('output'), (item) =>
    item.textContent.trim()
  );
  ui.check(output.includes('Unsaved device settings'), deviceDirty, 'device draft status');
  ui.check(
    output.includes('Unsaved backup edits'),
    memoryDirty && !deviceDirty,
    'memory draft status'
  );
  const save = ui.button('Save to File');
  ui.check(
    !save.disabled && save.getAttribute('aria-disabled') !== 'true',
    dirty.length > 0,
    'Save availability'
  );

  state.tab = tab;
  state.visible = [...visible];
  state.controls = controls
    .map((control) => {
      const { id, value, label } = control;
      const options = optionsFor(control, controls);
      const original = state.entries[id]?.original;
      const restore =
        original !== undefined && control.kind === 'number' && !label.endsWith(' Memory');
      const choices =
        options &&
        [...new Set(restore ? [...options, original] : options)].filter(
          (choice) => choice !== value
        );
      return { id, choices };
    })
    .filter(({ choices }) => choices === null || choices.length);
  ui.document.documentElement.setAttribute(attribute, JSON.stringify(state));
}

const start = checkedAction('open settings workflow fixture', async (document, window) => {
  const ui = settingsUI(document, window);
  ui.button('Device Settings').click();
  const open = await ui.wait(
    () => document.querySelector('section[aria-labelledby="device-settings-title"] button'),
    'backup picker'
  );
  open.click();
  await ui.wait(() => ui.tab('Input'), 'device settings ready');
  const unregisteredTabs = Array.from(document.querySelectorAll('[role="tab"]'), (tab) =>
    tab.textContent.trim()
  ).filter((tab) => !registeredTabs.includes(tab));
  ui.check(unregisteredTabs.join(', '), '', 'settings tabs missing a campaign profile');
  await selectTab(ui, tabs[0]);
  await observe(ui, { entries: {}, visible: [], editedTabs: [], retained: false, pending: null });
});

const navigate = checkedAction('visit settings tab', async (document, window, tab) => {
  const ui = settingsUI(document, window);
  await selectTab(ui, tab);
  await observe(ui, read(document));
});

const choose = checkedAction('choose settings control', async (document, window, id) => {
  const ui = settingsUI(document, window);
  const state = read(document);
  const candidate = state.controls.find((control) => control.id === id);
  let choices = candidate.choices;
  if (!choices) {
    const { element, value } = settingsControls(ui, state.tab).find((control) => control.id === id);
    const options = await comboboxOptions(ui, element);
    choices = options
      .map((option) => option.textContent.trim())
      .filter((option) => option !== value);
    element.click();
    await ui.wait(
      () => element.getAttribute('aria-expanded') !== 'true',
      'settings combobox closed'
    );
  }
  state.pending = choices.length ? { id, choices } : null;
  document.documentElement.setAttribute(attribute, JSON.stringify(state));
});

const apply = checkedAction('change settings control', async (document, window, value) => {
  const ui = settingsUI(document, window);
  const state = read(document);
  const control = settingsControls(ui, state.tab).find(({ id }) => id === state.pending.id);
  await editControl(ui, control, value);
  if (control.draft) {
    state.entries[control.id].expected = value;
    if (!state.editedTabs.includes(state.tab)) {
      state.editedTabs.push(state.tab);
    }
  }
  state.pending = null;
  await observe(ui, state);
});

const workflow = extract(({ document }) => read(document));

export const settingsWorkflowActions = actions(() => {
  const state = workflow.current;
  if (!state) {
    return [start()];
  }
  if (state.pending) {
    return state.pending.choices.map((choice) => apply(choice));
  }
  const missing = tabs.filter((tab) => !state.editedTabs.includes(tab));
  if (missing.length && !missing.includes(state.tab)) {
    return missing.map((tab) => navigate(tab));
  }
  const edits = state.controls.map(({ id }) => choose(id));
  return missing.length
    ? edits
    : [...edits, ...tabs.filter((tab) => tab !== state.tab).map((tab) => navigate(tab))];
});

export const allSelectedTabsEdited = eventually(() =>
  tabs.every((tab) => workflow.current?.editedTabs.includes(tab))
).within(40, 'seconds');

export const draftRetainedAfterNavigation = eventually(
  () => workflow.current?.retained === true
).within(55, 'seconds');
