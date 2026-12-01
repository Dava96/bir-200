import { always, eventually } from '@antithesishq/bombadil';
import { actions, extract } from '@antithesishq/bombadil/browser';
import { checkedAction, settingsUI } from './support.ts';

export { noUncaughtExceptions } from '@antithesishq/bombadil/browser/defaults/properties';
export { noSettingsProbeFailed } from './support.ts';

const attribute = 'data-bombadil-patch-menu';
const menuItems = ['Duplicate', 'Copy', 'Paste', 'Delete'];
const copyWithIRs = 'Copy Patch with User IRs';
const pasteWithIRs = 'Paste with User IRs';
const dialogTitles = {
  Duplicate: 'Duplicate patch',
  Paste: 'Replace selected patch?',
  Delete: 'Delete patch?',
  [pasteWithIRs]: 'Replace selected patch?',
};
const scenarios = ['Duplicate', 'Paste', 'Delete'].flatMap((action) =>
  ['cancel', 'confirm'].map((outcome) => ({ action, outcome }))
);
const irScenarios = [copyWithIRs, pasteWithIRs].flatMap((action) =>
  ['cancel', 'confirm'].map((outcome) => ({ action, outcome }))
);
const keys = { Tab: 9, Enter: 13, Escape: 27, ArrowUp: 38, ArrowDown: 40 };

const menu = (ui) => ui.document.querySelector('[role="menu"]');
const dialog = (ui) => ui.document.querySelector('[role="dialog"]');
const rows = (ui) => Array.from(ui.document.querySelectorAll('button[data-memory]'));
const row = (ui, memory) => rows(ui).find((entry) => entry.dataset.memory === memory);
const label = (entry) => entry.getAttribute('aria-label');
const slot = (entry) => entry.dataset.slot.padStart(3, '0');
const item = (ui, name) =>
  menu(ui)?.querySelector(
    `[role="menuitem"][value="${name === copyWithIRs ? 'copy-with-user-irs' : name.toLowerCase()}"]`
  );
const read = (document) => JSON.parse(document.documentElement.getAttribute(attribute) ?? 'null');
const write = (document, state) =>
  document.documentElement.setAttribute(attribute, JSON.stringify(state));

const snapshot = extract(({ document, lastAction }) => ({
  state: read(document),
  count: document.querySelectorAll('button[data-memory]').length,
  lastAction,
}));

function checkRows(ui, state, changed = null) {
  ui.check(rows(ui).length, state.count, 'fixed patch count');
  for (const entry of rows(ui)) {
    const memory = entry.dataset.memory;
    if (memory === changed) {
      ui.check(label(entry).endsWith(', unsaved changes'), true, 'replacement is staged');
    } else {
      ui.check(label(entry), state.labels[memory], `unaffected memory ${memory}`);
    }
  }
  ui.check(
    ui.button('Save to File').getAttribute('aria-disabled') === 'true',
    changed === null,
    'save availability'
  );
}

async function focusIs(ui, target, name) {
  await ui.wait(() => target() === ui.document.activeElement, `focus on ${name}`);
}

async function dialogCloses(ui, memory) {
  await ui.wait(() => !dialog(ui), 'closed confirmation');
  await focusIs(ui, () => row(ui, memory), `memory ${memory} after confirmation`);
}

const open = checkedAction('open patch menu fixture', async (document, window) => {
  const ui = settingsUI(document, window);
  ui.button('Open .alb backup').click();
  await ui.wait(() => document.querySelector('#patch-inspector'), 'opened patch inspector');
  const patches = rows(ui);
  if (patches.length < 2) {
    throw new Error('The patch menu campaign requires two readable memories');
  }
  write(document, {
    count: patches.length,
    labels: Object.fromEntries(patches.map((entry) => [entry.dataset.memory, label(entry)])),
    memories: patches.slice(0, 2).map((entry) => entry.dataset.memory),
    clipboard: null,
    completed: [],
  });
});

const begin = checkedAction(
  'open actions for a memory',
  async (document, window, scenario, memory) => {
    const ui = settingsUI(document, window);
    const state = read(document);
    checkRows(ui, state);
    const target = row(ui, memory);
    target.focus();
    target.dispatchEvent(
      new window.KeyboardEvent('keydown', {
        key: 'F10',
        shiftKey: true,
        bubbles: true,
        cancelable: true,
      })
    );
    const popup = await ui.wait(() => menu(ui), 'patch action menu');
    await ui.wait(() => popup.getAttribute('aria-busy') !== 'true', 'user IR availability checked');
    const withIR = memory === state.memories[0];
    ui.check(popup.getAttribute('aria-label'), `Actions for memory ${slot(target)}`, 'menu name');
    ui.check(target.getAttribute('aria-expanded'), 'true', 'open menu state');
    ui.check(target.getAttribute('aria-current'), 'true', 'active memory');
    ui.check(
      Array.from(popup.querySelectorAll('[role="menuitem"]'), (entry) =>
        entry.textContent.trim()
      ).join(','),
      (withIR ? ['Duplicate', 'Copy', copyWithIRs, 'Paste', 'Delete'] : menuItems).join(','),
      'menu actions and roles'
    );
    await focusIs(ui, () => item(ui, 'Duplicate'), 'Duplicate on menu open');
    write(document, { ...state, current: { ...scenario, memory, withIR, index: 0 } });
  }
);

function press(key, verify) {
  return { code: keys[key], verify };
}

function stepsFor(current) {
  const { action, memory, outcome, withIR } = current;
  const downTo = (name) => press('ArrowDown', (ui) => focusIs(ui, () => item(ui, name), name));
  const navigation = {
    Copy: [downTo('Copy')],
    Paste: [downTo('Copy'), ...(withIR ? [downTo(copyWithIRs)] : []), downTo('Paste')],
    [pasteWithIRs]: [downTo('Copy'), downTo('Paste')],
    Delete: [press('ArrowUp', (ui) => focusIs(ui, () => item(ui, 'Delete'), 'Delete'))],
    Duplicate: [],
  };
  const steps = navigation[action];
  if (action === copyWithIRs) {
    return [
      downTo('Copy'),
      downTo(copyWithIRs),
      press('Enter', async (ui) => {
        const panel = await ui.wait(() => dialog(ui), 'permission reminder');
        ui.check(panel.textContent.includes('permission to redistribute'), true, 'IR reminder');
        await focusIs(ui, () => ui.button('Cancel'), 'cancel by default');
      }),
      ...(outcome === 'confirm'
        ? [press('Tab', (ui) => focusIs(ui, () => ui.button('Copy patch'), 'copy action'))]
        : []),
      press('Enter', async (ui, state) => {
        await dialogCloses(ui, memory);
        if (outcome === 'confirm') {
          const message = `Copied memory ${state.labels[memory]} with its user IRs to the clipboard.`;
          await ui.wait(
            () =>
              Array.from(ui.document.querySelectorAll('output')).some(
                (entry) => entry.textContent === message
              ),
            'user IR copy confirmation'
          );
        }
        checkRows(ui, state);
      }),
    ];
  }
  if (action === 'Copy') {
    return [
      ...steps,
      press('Enter', async (ui, state) => {
        const message = `Copied memory ${state.labels[memory]} to the clipboard.`;
        await ui.wait(
          () =>
            Array.from(ui.document.querySelectorAll('output')).some(
              (entry) => entry.textContent === message
            ),
          'clipboard success status'
        );
        await focusIs(ui, () => row(ui, memory), 'copied memory');
        checkRows(ui, state);
      }),
    ];
  }
  const cancel = action === 'Delete' ? 'No' : 'Cancel';
  const confirm = action === 'Delete' ? 'Yes, delete' : 'Replace patch';
  return [
    ...steps,
    press('Enter', async (ui, state) => {
      const panel = await ui.wait(() => dialog(ui), dialogTitles[action]);
      const title = await ui.wait(
        () => ui.document.getElementById(panel.getAttribute('aria-labelledby') ?? ''),
        'dialog title'
      );
      ui.check(title.textContent, dialogTitles[action], 'dialog name');
      ui.check(panel.getAttribute('aria-modal'), 'true', 'modal semantics');
      await focusIs(ui, () => ui.button(cancel), 'safe action on dialog open');
      ui.check(
        row(ui, memory).getAttribute('aria-expanded'),
        'false',
        'menu state after opening dialog'
      );
      checkRows(ui, state);
      if (action === pasteWithIRs) {
        ui.check(
          panel.textContent.includes('already has matching user IRs'),
          true,
          'matching IR reuse'
        );
      }
      if (action === 'Duplicate') {
        const select = panel.querySelector('select');
        ui.check(select.labels[0].textContent, 'Destination memory', 'destination field label');
        ui.check(ui.button(confirm).disabled, true, 'duplicate requires a destination');
        if (outcome === 'confirm') {
          await ui.select(
            select,
            state.memories.find((entry) => entry !== memory)
          );
        }
      } else {
        ui.check(
          panel.textContent.includes(`memory ${slot(row(ui, memory))}`),
          true,
          'named destination'
        );
      }
    }),
    press('Tab', async (ui) => {
      if (action === 'Duplicate' && outcome === 'cancel') {
        await focusIs(
          ui,
          () => ui.button('Close patch confirmation'),
          'wrap past disabled Replace patch'
        );
      } else {
        await focusIs(ui, () => ui.button(confirm), 'affirmative action inside modal');
      }
    }),
    ...(outcome === 'cancel'
      ? [
          press('Escape', async (ui, state) => {
            await dialogCloses(ui, memory);
            checkRows(ui, state);
          }),
        ]
      : [
          press('Enter', async (ui, state) => {
            await dialogCloses(ui, memory);
            const target =
              action === 'Duplicate' ? state.memories.find((entry) => entry !== memory) : memory;
            checkRows(ui, state, target);
            if (action !== 'Delete') {
              const source = action === 'Duplicate' ? memory : state.clipboard;
              ui.check(
                label(row(ui, target)),
                `${slot(row(ui, target))} ${state.labels[source].slice(slot(row(ui, source)).length + 1)}, unsaved changes`,
                'replacement uses the source patch'
              );
            }
            ui.button('Open backup').click();
            await ui.wait(() => ui.button('Discard changes'), 'discard confirmation');
            await focusIs(ui, () => ui.button('Keep editing'), 'keep editing before discard');
          }),
          press('Tab', (ui) => focusIs(ui, () => ui.button('Discard changes'), 'discard action')),
          press('Enter', async (ui, state) => {
            await ui.wait(
              () =>
                !dialog(ui) &&
                label(row(ui, state.memories[0])) === state.labels[state.memories[0]] &&
                state.memories.every((entry) => label(row(ui, entry)) === state.labels[entry]),
              'original patches after discard'
            );
            checkRows(ui, state);
          }),
        ]),
  ];
}

const verify = checkedAction('verify patch menu keyboard step', async (document, window) => {
  const state = read(document);
  const { current } = state;
  const steps = stepsFor(current);
  await steps[current.index].verify(settingsUI(document, window), state);
  if (current.index + 1 < steps.length) {
    write(document, { ...state, current: { ...current, index: current.index + 1 } });
  } else {
    write(document, {
      ...state,
      current: null,
      clipboard:
        current.action === 'Copy' ||
        (current.action === copyWithIRs && current.outcome === 'confirm')
          ? current.memory
          : state.clipboard,
      completed:
        current.action === 'Copy'
          ? state.completed
          : [...state.completed, `${current.action} ${current.outcome}`],
    });
  }
});

export const patchMenuActions = actions(() => {
  const { state, lastAction } = snapshot.current ?? {};
  if (!state) {
    return [open()];
  }
  if (state.current) {
    const { code } = stepsFor(state.current)[state.current.index];
    return [lastAction?.PressKey?.code === code ? verify() : { PressKey: { code } }];
  }
  if (!state.clipboard) {
    return state.memories.map((memory) => begin({ action: 'Copy' }, memory));
  }
  const remaining = scenarios.filter(
    ({ action, outcome }) => !state.completed.includes(`${action} ${outcome}`)
  );
  if (remaining.length) {
    return remaining.flatMap((scenario) => {
      const memories =
        scenario.action === 'Paste'
          ? state.memories.filter((memory) => memory !== state.clipboard)
          : state.memories;
      return memories.map((memory) => begin(scenario, memory));
    });
  }
  const nextIR = irScenarios.find(
    ({ action, outcome }) => !state.completed.includes(`${action} ${outcome}`)
  );
  return nextIR ? [begin(nextIR, state.memories[nextIR.action === copyWithIRs ? 0 : 1])] : ['Wait'];
});

export const patchMenuKeepsMemoryCount = always(
  () => !snapshot.current?.state || snapshot.current.count === snapshot.current.state.count
);

export const allPatchConfirmationsChecked = eventually(
  () => snapshot.current?.state?.completed.length === scenarios.length + irScenarios.length
).within(55, 'seconds');
