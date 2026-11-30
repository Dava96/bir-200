import { eventually } from '@antithesishq/bombadil';
import { actions, extract } from '@antithesishq/bombadil/browser';
import plan from './mixed-plan.json' with { type: 'json' };
import { checkedAction, clickTarget, settingsUI } from './support.ts';

export { noUncaughtExceptions } from '@antithesishq/bombadil/browser/defaults/properties';
export { noSettingsProbeFailed } from './support.ts';

const attribute = 'data-bombadil-mixed';
const initialStage = 'edit before discard';
const editStages = new Set([initialStage, 'edit before save']);
const unsavedStages = new Set([...editStages, 'kept']);

function readSession(document) {
  return JSON.parse(document.documentElement?.getAttribute(attribute) ?? 'null');
}

function writeSession(document, stage, checked = {}) {
  document.documentElement.setAttribute(attribute, JSON.stringify({ stage, checked }));
}

function patchRow(document, memory) {
  return document.querySelector(`aside[aria-label="Patches"] button[data-memory="${memory}"]`);
}

function draftStatus(document) {
  const outputs = [...document.querySelectorAll('output')].map((item) => item.textContent.trim());
  const save = [...document.querySelectorAll('button')].find(
    (item) => item.textContent.trim() === 'Save to File'
  );
  return {
    device: outputs.includes('Unsaved device settings'),
    saved: outputs.includes('File saved'),
    canSave: !save.disabled && save.getAttribute('aria-disabled') !== 'true',
  };
}

const snapshot = extract(({ document }) => {
  const session = readSession(document);
  if (!session) {
    return null;
  }
  const rail = document.querySelector('nav[aria-label="Workspace"]');
  const patches = rail.querySelector('button[aria-label="Patches"]');
  const settings = rail.querySelector('button[aria-label="Device Settings"]');
  const inPatches = patches.getAttribute('aria-current') === 'page';
  return { session, inPatches, destination: clickTarget(inPatches ? settings : patches) };
});

const open = checkedAction('open mixed fixture', async (document, window) => {
  const ui = settingsUI(document, window);
  await ui
    .wait(() => ui.button('Open .alb backup'), 'backup picker')
    .then((button) => button.click());
  await ui.wait(() => document.querySelector('#patch-inspector'), 'opened patch inspector');
  writeSession(document, initialStage);
});

async function checkMemory(ui, memory, expected, dirty, rename = false) {
  const row = await ui.wait(() => patchRow(ui.document, memory), `memory ${memory} row`);
  if (row.getAttribute('aria-current') !== 'true') {
    row.click();
  }
  const button = await ui.wait(() => {
    const selected = row.getAttribute('aria-current') === 'true';
    const name = ui.document.querySelector('button[aria-label^="Rename patch "]');
    return selected && ui.document.querySelector('#patch-inspector') && name;
  }, `memory ${memory} editor`);
  if (rename) {
    button.click();
    const input = await ui.wait(
      () => ui.document.querySelector('input[aria-label="Patch name"]'),
      'patch name input'
    );
    await ui.type(input, expected);
  }
  await ui.wait(
    () =>
      ui.button(expected || 'Unnamed patch') &&
      row.textContent.includes(expected || 'Unnamed patch'),
    `memory ${memory} displays its expected name`
  );
  ui.check(
    row.getAttribute('aria-label').endsWith(', unsaved changes'),
    dirty,
    `memory ${memory} dirty state`
  );
}

const patch = checkedAction('check mixed patch', async (document, window) => {
  const ui = settingsUI(document, window);
  const { stage, checked } = readSession(document);
  const expected = stage === 'discarded' ? plan.originalName : plan.editedName;
  await checkMemory(ui, plan.memory, expected, unsavedStages.has(stage), editStages.has(stage));
  await checkMemory(ui, plan.otherMemory, plan.otherName, false);
  await checkMemory(ui, plan.memory, expected, unsavedStages.has(stage));
  writeSession(document, stage, { ...checked, patch: true });
});

const settings = checkedAction('check mixed device setting', async (document, window) => {
  const ui = settingsUI(document, window);
  const { stage, checked } = readSession(document);
  const tab = ui.tab('Phones');
  tab.click();
  await ui.wait(() => tab.getAttribute('aria-selected') === 'true', 'Phones selected');
  const field = ui.field('input[data-commit-on-blur]', 'Headphone Volume');
  const expected = String(stage === 'discarded' ? plan.originalVolume : plan.editedVolume);
  if (editStages.has(stage)) {
    await ui.type(field, expected);
  }
  ui.check(field.value, expected, 'Headphone Volume');
  ui.check(draftStatus(document).device, unsavedStages.has(stage), 'device dirty state');
  writeSession(document, stage, { ...checked, settings: true });
});

async function chooseDiscardDialog(ui, choice) {
  ui.button('Open backup').click();
  const button = await ui.wait(() => ui.button(choice), `discard dialog offers ${choice}`);
  button.click();
  await ui.wait(() => !ui.document.querySelector('[role="dialog"]'), 'discard dialog closed');
}

const keep = checkedAction('keep both edits', async (document, window) => {
  const ui = settingsUI(document, window);
  await chooseDiscardDialog(ui, 'Keep editing');
  const status = draftStatus(document);
  ui.check(status.device && status.canSave && !status.saved, true, 'mixed draft kept');
  writeSession(document, 'kept');
});

const discard = checkedAction('discard both edits', async (document, window) => {
  const ui = settingsUI(document, window);
  await chooseDiscardDialog(ui, 'Discard changes');
  await ui.wait(() => {
    const { device, canSave } = draftStatus(document);
    return !device && !canSave && !ui.button('Open backup').disabled;
  }, 'discard clears the mixed draft');
  ui.clean();
  writeSession(document, 'discarded');
});

const editAgain = checkedAction('start second mixed draft', async (document) => {
  writeSession(document, 'edit before save');
});

const saveAndReopen = checkedAction('save and reopen both edits', async (document, window) => {
  const ui = settingsUI(document, window);
  ui.button('Save to File').click();
  await ui.wait(() => draftStatus(document).saved, 'mixed ALB saved');
  ui.clean();
  ui.button('Open backup').click();
  await ui.wait(() => !draftStatus(document).saved, 'saved ALB reopened');
  ui.clean();
  writeSession(document, 'reopened');
});

const transitions = {
  [initialStage]: keep,
  kept: discard,
  discarded: editAgain,
  'edit before save': saveAndReopen,
};

export const mixedActions = actions(() => {
  const state = snapshot.current;
  if (!state) {
    return [open()];
  }
  const { stage, checked } = state.session;
  if (checked.patch && checked.settings) {
    return [transitions[stage]?.() ?? 'Wait'];
  }
  const candidates = [];
  if (state.inPatches && !checked.patch) {
    candidates.push(patch());
  }
  if (!state.inPatches && !checked.settings) {
    candidates.push(settings());
  }
  if (state.destination && (state.inPatches ? !checked.settings : !checked.patch)) {
    candidates.push(state.destination);
  }
  return candidates;
});

export const mixedEditsSurviveSaveAndReopen = eventually(() => {
  const session = snapshot.current?.session;
  return (
    session?.stage === 'reopened' &&
    session.checked.patch === true &&
    session.checked.settings === true
  );
}).within(30, 'seconds');
