import { always, eventually } from '@antithesishq/bombadil';
import { actions, extract, getFingerprint } from '@antithesishq/bombadil/browser';
import { checkedAction, settingsUI } from '../support.ts';
import { sweepComplete } from './device-settings.ts';

const controls = [
  { section: 'Phones', label: 'Headphone Volume', values: [0, 25, 50, 75, 100] },
  { section: 'Other', label: 'LCD Contrast', values: [1, 4, 8, 12, 16] },
];
const draftAttribute = 'data-bombadil-workspace-draft';
const busyAttribute = 'data-bombadil-workspace-busy';

function readDraft(document) {
  return JSON.parse(document.documentElement?.getAttribute(draftAttribute) ?? 'null');
}

function writeDraft(document, draft) {
  document.documentElement.setAttribute(draftAttribute, JSON.stringify(draft));
}

function clickTarget(element) {
  const rect = element?.getBoundingClientRect();
  if (!rect?.width || !rect.height) {
    return null;
  }
  const fingerprint = getFingerprint(element);
  if (fingerprint.role === 'tab') {
    fingerprint.id = null;
  }
  return {
    Click: {
      fingerprint,
      point: { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 },
    },
  };
}

function getTabs(document) {
  const tabs = [...document.querySelectorAll('[role="tab"]')];
  return controls.map(({ section }) => tabs.find((tab) => tab.textContent.trim() === section));
}

function findFields(document, tabs = getTabs(document)) {
  return controls.map(({ label }, index) => {
    const panel = document.getElementById(tabs[index]?.getAttribute('aria-controls') ?? '');
    const associatedLabel =
      panel &&
      [...panel.querySelectorAll('label')].find((item) => item.textContent.trim() === label);
    return document.getElementById(associatedLabel?.getAttribute('for') ?? '');
  });
}

const workspace = extract(({ document }) => {
  const draft = readDraft(document);
  if (!draft || document.documentElement.hasAttribute(busyAttribute)) {
    return null;
  }
  const patches = document.querySelector('nav button[aria-label="Patches"]');
  const device = document.querySelector('nav button[aria-label="Device Settings"]');
  const inPatches = patches?.getAttribute('aria-current') === 'page';
  const sections = getTabs(document);
  const active = sections.findIndex((tab) => tab?.getAttribute('aria-selected') === 'true');
  const outputs = [...document.querySelectorAll('output')].map((output) =>
    output.textContent.trim()
  );
  const save = [...document.querySelectorAll('button')].find(
    (button) => button.textContent.trim() === 'Save to File'
  );
  return {
    draft,
    actual: inPatches
      ? null
      : (findFields(document, sections)[active]?.getAttribute('value') ?? null),
    pending: outputs.includes('Unsaved device settings'),
    saved: outputs.includes('File saved'),
    canSave:
      save && !save.hasAttribute('disabled') && save.getAttribute('aria-disabled') !== 'true',
    active,
    inPatches,
    switchScreen: clickTarget(inPatches ? device : patches),
    tabs: sections.map(clickTarget),
  };
});

const start = checkedAction('capture workspace settings', async (document) => {
  const fields = findFields(document);
  const original = fields.map((element) => element.value);
  writeDraft(document, {
    original,
    expected: original,
    visitedPatches: false,
    discards: 0,
  });
});

const edit = checkedAction('edit workspace setting', async (document, window, index, value) => {
  const draft = readDraft(document);
  const field = findFields(document)[index];
  document.documentElement.setAttribute(busyAttribute, '');
  await settingsUI(document, window).type(field, value);
  draft.expected[index] = value;
  writeDraft(document, draft);
  document.documentElement.removeAttribute(busyAttribute);
});

const visit = checkedAction('record mixed draft on Patches', async (document) => {
  const draft = readDraft(document);
  draft.visitedPatches = true;
  writeDraft(document, draft);
});

const discard = checkedAction('discard workspace draft', async (document, window) => {
  const ui = settingsUI(document, window);
  const draft = readDraft(document);
  const previous = findFields(document);
  document.documentElement.setAttribute(busyAttribute, '');
  ui.button('Open backup').click();
  const confirm = await ui.wait(() => ui.button('Discard changes'), 'discard confirmation');
  confirm.click();
  const fields = await ui.wait(() => {
    const reopened = findFields(document);
    return reopened.every((field, index) => field && field !== previous[index]) && reopened;
  }, 'new settings fields after reopening');
  ui.clean();
  fields.forEach((field, index) =>
    ui.check(field.value, draft.original[index], 'discard restores the original setting')
  );
  writeDraft(document, {
    ...draft,
    expected: draft.original,
    visitedPatches: false,
    discards: draft.discards + 1,
  });
  document.documentElement.removeAttribute(busyAttribute);
});

function editsIn(draft) {
  return draft.expected.filter((value, index) => value !== draft.original[index]).length;
}

export const workspaceActions = actions(() => {
  if (!sweepComplete()) {
    return [];
  }
  const state = workspace.current;
  if (!state) {
    return [start()];
  }
  const { active, draft, inPatches, switchScreen, tabs } = state;
  const edits = editsIn(draft);
  if (inPatches) {
    return draft.visitedPatches ? [switchScreen].filter(Boolean) : [visit()];
  }
  const candidates = tabs.filter((tab, index) => tab && index !== active);
  if (active >= 0) {
    const values = [...new Set([...controls[active].values.map(String), draft.original[active]])];
    for (const value of values) {
      if (
        value !== draft.expected[active] &&
        (draft.visitedPatches || value !== draft.original[active])
      ) {
        candidates.push(edit(active, value));
      }
    }
  }
  if (edits === controls.length && switchScreen) {
    candidates.push(switchScreen);
  }
  if (edits && draft.visitedPatches) {
    candidates.push(discard());
  }
  return candidates;
});

export const workspaceDraftMatches = always(() => {
  const state = workspace.current;
  if (!state) {
    return true;
  }
  const dirty = editsIn(state.draft) !== 0;
  return (
    !state.saved &&
    state.pending === dirty &&
    state.canSave === dirty &&
    (state.inPatches || state.active < 0 || state.actual === state.draft.expected[state.active])
  );
});

export const mixedDraftVisitsPatches = eventually(
  () => workspace.current?.draft.visitedPatches === true
).within(85, 'seconds');
export const draftDiscarded = eventually(() => workspace.current?.draft.discards > 0).within(
  85,
  'seconds'
);
