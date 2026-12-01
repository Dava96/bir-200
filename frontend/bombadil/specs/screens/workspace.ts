import { eventually } from '@antithesishq/bombadil';
import { actions, extract } from '@antithesishq/bombadil/browser';
import { checkedAction, settingsUI } from '../support.ts';
import { sweepComplete } from './device-settings.ts';
import { settingField, settingSections, workspaceSettings } from './workspace-settings.ts';

const attribute = 'data-bombadil-workspace';
const patchNames = ['Draft One', 'Draft Two'];
const unnamed = 'Unnamed patch';
const openBackup = 'Open backup';

function readDraft(document) {
  return JSON.parse(document.documentElement?.getAttribute(attribute) ?? 'null');
}

function writeDraft(document, draft) {
  document.documentElement.setAttribute(attribute, JSON.stringify(draft));
}

function isInPatches(document) {
  return (
    document.querySelector('nav button[aria-label="Patches"]')?.getAttribute('aria-current') ===
    'page'
  );
}

function selectedTab(document) {
  return document.querySelector('[role="tab"][aria-selected="true"]')?.textContent.trim();
}

function patchRows(document) {
  return Array.from(document.querySelectorAll('aside[aria-label="Patches"] button[data-memory]'));
}

function patchRow(document, memory) {
  return patchRows(document).find((row) => row.getAttribute('data-memory') === memory);
}

function selectedMemory(document) {
  return document
    .querySelector('aside[aria-label="Patches"] [aria-current="true"]')
    ?.getAttribute('data-memory');
}

function rowName(row) {
  return row?.querySelector('span[title]')?.getAttribute('title');
}

function renameButton(document) {
  return document.querySelector('button[aria-label^="Rename patch "]');
}

function dirtyEntries(entries) {
  return entries.filter(({ original, expected }) => original !== expected);
}

function assertWorkspace(ui, draft) {
  const { document } = ui;
  const deviceDirty = dirtyEntries(draft.settings).length > 0;
  const patchDirty = dirtyEntries(draft.patches).length > 0;
  const inPatches = isInPatches(document);
  const active = selectedMemory(document);
  const activePatch = draft.patches.find(({ memory }) => memory === active);
  const status = Array.from(document.querySelectorAll('output'), (output) =>
    output.textContent.trim()
  );
  const save = ui.button('Save to File');
  const canSave = !save.disabled && save.getAttribute('aria-disabled') !== 'true';
  const activeDirty = activePatch && activePatch.expected !== activePatch.original;
  ui.check(status.includes('File saved'), false, 'workspace never saves');
  ui.check(status.includes('Unsaved device settings'), deviceDirty, 'device draft status');
  ui.check(
    status.includes('Unsaved backup edits'),
    patchDirty && !deviceDirty && !(inPatches && activeDirty),
    'patch draft status'
  );
  ui.check(canSave, deviceDirty || patchDirty, 'workspace Save availability');

  if (inPatches) {
    for (const { memory, original, expected } of draft.patches) {
      const row = patchRow(document, memory);
      ui.check(rowName(row), expected, `memory ${memory} list name`);
      ui.check(
        row?.getAttribute('aria-label').endsWith(', unsaved changes'),
        expected !== original,
        `memory ${memory} dirty indicator`
      );
    }
    if (activePatch && renameButton(document)) {
      ui.check(
        renameButton(document).textContent.trim(),
        activePatch.expected,
        'selected patch name'
      );
    }
    return;
  }
  const tab = selectedTab(document);
  for (const [index, control] of workspaceSettings.entries()) {
    if (control.section === tab) {
      const field = settingField(document, control);
      ui.check(field && control.read(field), draft.settings[index].expected, control.label);
    }
  }
}

function workspaceAction(name, perform) {
  return checkedAction(name, async (document, window, ...args) => {
    const ui = settingsUI(document, window);
    const draft = readDraft(document);
    await perform(ui, draft, ...args);
    await ui.settle();
    assertWorkspace(ui, draft);
    if (draft.discardChecks.length) {
      const checked = isInPatches(document) ? 'Patches' : selectedTab(document);
      draft.discardChecks = draft.discardChecks.filter((destination) => destination !== checked);
      draft.discardedMixedDraft ||= draft.discardChecks.length === 0;
    }
    writeDraft(document, draft);
  });
}

const start = checkedAction('capture workspace baseline', async (document, window) => {
  const ui = settingsUI(document, window);
  const settings = workspaceSettings.map((control) => {
    const field = settingField(document, control);
    if (!field) {
      throw new Error(`Missing workspace control: ${control.label}`);
    }
    const original = control.read(field);
    return { original, expected: original, values: control.values(field) };
  });
  const patches = patchRows(document)
    .slice(0, 2)
    .map((row) => {
      const original = rowName(row);
      return { memory: row.getAttribute('data-memory'), original, expected: original };
    });
  ui.check(patches.length, 2, 'workspace needs two readable memories');
  const draft = {
    settings,
    patches,
    switchedWithMixedDraft: false,
    keptMixedDraft: false,
    discardedMixedDraft: false,
    discardChecks: [],
  };
  assertWorkspace(ui, draft);
  writeDraft(document, draft);
});

const changeScreen = workspaceAction('switch workspace screen', async (ui, _draft, name) => {
  ui.button(name).click();
  await ui.wait(() => ui.button(name).getAttribute('aria-current') === 'page', `${name} screen`);
});

const changeTab = workspaceAction('switch workspace settings tab', async (ui, _draft, name) => {
  ui.tab(name).click();
  await ui.wait(() => ui.tab(name).getAttribute('aria-selected') === 'true', `${name} tab`);
});

const editSetting = workspaceAction('edit workspace setting', async (ui, draft, index, value) => {
  const control = workspaceSettings[index];
  await control.edit(ui, settingField(ui.document, control), value);
  draft.settings[index].expected = value;
});

const selectMemory = workspaceAction('select workspace memory', async (ui, draft, memory) => {
  const { document } = ui;
  patchRow(document, memory).click();
  await ui.wait(
    () => selectedMemory(document) === memory && renameButton(document),
    `memory ${memory} editor`
  );
  if (
    dirtyEntries(draft.settings).length &&
    dirtyEntries(draft.patches).some((entry) => entry.memory !== memory)
  ) {
    draft.switchedWithMixedDraft = true;
  }
});

const rename = workspaceAction(
  'rename workspace memory',
  async (ui, draft, memory, displayName) => {
    const { document } = ui;
    ui.check(selectedMemory(document), memory, 'rename target memory');
    renameButton(document).click();
    const input = await ui.wait(
      () => document.querySelector('input[aria-label="Patch name"]'),
      'patch name input'
    );
    await ui.type(input, displayName === unnamed ? '' : displayName);
    await ui.wait(() => renameButton(document), 'patch name committed');
    draft.patches.find((patch) => patch.memory === memory).expected = displayName;
  }
);

const openConfirmation = workspaceAction('open workspace discard confirmation', async (ui) => {
  ui.button(openBackup).click();
  await ui.wait(() => ui.button('Keep editing'), 'discard confirmation');
});

function hasMixedDraft(draft) {
  return dirtyEntries(draft.settings).length > 0 && dirtyEntries(draft.patches).length > 0;
}

const keep = workspaceAction('keep workspace edits', async (ui, draft) => {
  ui.button('Keep editing').click();
  await ui.wait(
    () => !ui.document.querySelector('[role="dialog"]'),
    'keep editing closes confirmation'
  );
  draft.keptMixedDraft ||= hasMixedDraft(draft) && draft.switchedWithMixedDraft;
});

const discard = workspaceAction('discard workspace edits', async (ui, draft) => {
  const { document } = ui;
  const control = workspaceSettings.find(({ section }) => section === selectedTab(document));
  const previous = settingField(document, control);
  ui.button('Discard changes').click();
  await ui.wait(() => {
    const field = settingField(document, control);
    return !ui.button(openBackup).disabled && field && field !== previous;
  }, 'workspace reopened the original backup');
  draft.discardChecks = [...settingSections, 'Patches'];
  for (const entry of [...draft.settings, ...draft.patches]) {
    entry.expected = entry.original;
  }
});

const workspace = extract(({ document }) => {
  const draft = readDraft(document);
  if (!draft) {
    return null;
  }
  return {
    draft,
    dialog: Boolean(document.querySelector('[role="dialog"]')),
    inPatches: isInPatches(document),
    activeTab: selectedTab(document),
    activeMemory: selectedMemory(document),
    canRename: Boolean(renameButton(document)),
  };
});

export const workspaceActions = actions(() => {
  if (!sweepComplete()) {
    return [];
  }
  const state = workspace.current;
  if (!state) {
    return [start()];
  }

  const { draft, dialog, inPatches, activeTab, activeMemory, canRename } = state;
  const mixed = hasMixedDraft(draft);
  if (dialog) {
    return !inPatches && mixed && draft.keptMixedDraft ? [keep(), discard()] : [keep()];
  }
  if (draft.discardChecks.length) {
    return draft.discardChecks.map((destination) =>
      destination === 'Patches'
        ? changeScreen('Patches')
        : inPatches
          ? changeScreen('Device Settings')
          : changeTab(destination)
    );
  }

  const candidates = [changeScreen(inPatches ? 'Device Settings' : 'Patches')];
  if (mixed && draft.switchedWithMixedDraft) {
    candidates.push(openConfirmation());
  }
  if (inPatches) {
    for (const { memory, original, expected } of draft.patches) {
      if (memory !== activeMemory) {
        candidates.push(selectMemory(memory));
      } else if (canRename) {
        for (const name of new Set([...patchNames, original])) {
          if (name !== expected) {
            candidates.push(rename(memory, name));
          }
        }
      }
    }
  } else {
    for (const section of settingSections) {
      if (section !== activeTab) {
        candidates.push(changeTab(section));
      }
    }
    for (const [index, control] of workspaceSettings.entries()) {
      if (control.section !== activeTab) {
        continue;
      }
      const { original, expected, values } = draft.settings[index];
      for (const value of new Set([...values, original])) {
        if (value !== expected) {
          candidates.push(editSetting(index, value));
        }
      }
    }
  }
  return candidates;
});

export const mixedDraftSwitchesMemory = eventually(
  () => workspace.current?.draft.switchedWithMixedDraft === true
).within(80, 'seconds');

export const mixedDraftKept = eventually(
  () => workspace.current?.draft.keptMixedDraft === true
).within(83, 'seconds');

export const mixedDraftDiscarded = eventually(
  () => workspace.current?.draft.discardedMixedDraft === true
).within(85, 'seconds');
