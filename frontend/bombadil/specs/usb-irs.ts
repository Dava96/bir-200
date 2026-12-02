import { eventually } from '@antithesishq/bombadil';
import { actions, extract } from '@antithesishq/bombadil/browser';
import { checkedAction, clickTarget, settingsUI } from './support.ts';

export { noUncaughtExceptions } from '@antithesishq/bombadil/browser/defaults/properties';
export { noSettingsProbeFailed } from './support.ts';

const attribute = 'data-bombadil-usb-ir-step';
const name = 'Bombadil IR';
const option = (document) =>
  Array.from(document.querySelectorAll('[role="option"]')).find(
    (item) => item.textContent.includes(name) && item.getClientRects().length
  );
const snapshot = extract(({ document, lastAction }) => {
  const step = Number(document.documentElement.getAttribute(attribute));
  const target = step === 0 ? document.querySelector('button[data-device-toolbar]') : null;
  return { step, click: clickTarget(target), lastAction };
});
const row = (ui) => ui.document.querySelector('button[data-memory="2"]');
const cabinet = (ui) => ui.document.querySelector('#cab-selection');
const copyWithIRs = 'Copy Patch with User IRs';

const menuItem = (ui, text) =>
  ui.wait(
    () =>
      Array.from(ui.document.querySelectorAll('[role="menuitem"]')).find(
        (item) => item.textContent.trim() === text && item.getClientRects().length
      ),
    text
  );

async function openPatchMenu(ui, window) {
  row(ui).focus();
  row(ui).dispatchEvent(
    new window.KeyboardEvent('keydown', {
      key: 'F10',
      shiftKey: true,
      bubbles: true,
      cancelable: true,
    })
  );
  return menuItem(ui, copyWithIRs);
}

const probes = [
  [
    'Connect to the fixture-backed IR-200',
    async (ui) => {
      await ui.wait(() => ui.button('Device'), 'connected device menu');
      await ui.wait(() => row(ui) && ui.document.querySelector('#patch-inspector'), 'patch editor');
    },
  ],
  [
    'Open the cabinet editor for the second memory',
    async (ui) => {
      row(ui).click();
      await ui.wait(() => row(ui).getAttribute('aria-current') === 'true', 'memory 002 selected');
      const block = await ui.wait(
        () => ui.document.querySelector('button[aria-label^="Cabinet A/B,"]'),
        'linked cabinet block'
      );
      block.click();
      await ui.wait(() => cabinet(ui), 'cabinet selector');
    },
  ],
  [
    'Find the user IR in the cabinet catalog',
    async (ui) => {
      cabinet(ui).click();
      await ui.wait(() => option(ui.document), 'user IR in the catalog');
    },
  ],
  [
    'Assign the catalog IR to the draft',
    async (ui) => {
      option(ui.document).click();
      await ui.wait(() => cabinet(ui).value.includes(name), 'assigned user IR');
      ui.check(row(ui).getAttribute('aria-label').endsWith(', unsaved changes'), true, 'IR draft');
    },
  ],
  [
    'Cancel a copy with user IRs',
    async (ui, window) => {
      (await openPatchMenu(ui, window)).click();
      const cancel = await ui.wait(() => ui.button('Cancel'), 'copy confirmation');
      cancel.click();
      await ui.wait(() => !ui.document.querySelector('[role="dialog"]'), 'dismissed copy');
    },
  ],
  [
    'Copy patch settings before requesting audio',
    async (ui, window) => {
      await openPatchMenu(ui, window);
      (await menuItem(ui, 'Copy')).click();
      await ui.wait(
        () =>
          Array.from(ui.document.querySelectorAll('output')).some(
            (item) =>
              item.textContent.startsWith('Copied memory 002') &&
              !item.textContent.includes('with its user IRs')
          ),
        'settings-only clipboard confirmation'
      );
    },
  ],
  [
    'Confirm the copy with its user IR',
    async (ui, window) => {
      (await openPatchMenu(ui, window)).click();
      (await ui.wait(() => ui.button('Copy patch'), 'copy confirmation')).click();
      await ui.wait(
        () =>
          Array.from(ui.document.querySelectorAll('output')).some((item) =>
            item.textContent.includes('with its user IRs to the clipboard')
          ),
        'bundle clipboard confirmation'
      );
    },
  ],
  [
    'Check slot reuse when pasting a bundled patch',
    async (ui, window) => {
      await openPatchMenu(ui, window);
      (await menuItem(ui, 'Paste')).click();
      const dialog = await ui.wait(
        () => ui.document.querySelector('[role="dialog"]'),
        'paste confirmation'
      );
      ui.check(
        dialog.textContent.includes('already has matching user IRs'),
        true,
        'reused IR slot'
      );
      ui.button('Cancel').click();
      await ui.wait(() => !ui.document.querySelector('[role="dialog"]'), 'dismissed paste');
    },
  ],
  [
    'Export the complete stored backup with a draft still open',
    async (ui) => {
      ui.button('Device').click();
      (await menuItem(ui, 'Export backup (.alb)…')).click();
      await ui.wait(
        () =>
          Array.from(ui.document.querySelectorAll('output')).some(
            (item) => item.textContent === 'Exported usb-export.alb'
          ),
        'USB backup export'
      );
      ui.check(
        row(ui).getAttribute('aria-label').endsWith(', unsaved changes'),
        true,
        'preserved IR draft'
      );
    },
  ],
  [
    'Disconnect and discard the draft',
    async (ui) => {
      ui.button('Device').click();
      (await menuItem(ui, 'Disconnect')).click();
      (await ui.wait(() => ui.button('Discard changes'), 'discard confirmation')).click();
      await ui.wait(() => ui.button('Connect via USB'), 'disconnected editor');
    },
  ],
];

const probesByStep = probes.map(([description, probe], index) =>
  checkedAction(description, async (document, window) => {
    await probe(settingsUI(document, window), window);
    document.documentElement.setAttribute(attribute, String(index + 1));
  })
);

export const usbIRActions = actions(() => {
  const { step = 0, click, lastAction } = snapshot.current ?? {};
  const next = probesByStep[step];
  if (!next) {
    return ['Wait'];
  }
  if (step === 0 && !lastAction?.Click) {
    return click ? [click] : ['Wait'];
  }
  return [next()];
});

export const usbIRWorkflowCompleted = eventually(
  () => snapshot.current?.step === probes.length
).within(30, 'seconds');
