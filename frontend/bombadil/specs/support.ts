import { always } from '@antithesishq/bombadil';
import { extract, getFingerprint, registerCustomAction } from '@antithesishq/bombadil/browser';

const failure = extract((state) =>
  state.document.documentElement?.getAttribute('data-device-settings-failure')
);
export const noSettingsProbeFailed = always(() => !failure.current);

export function clickTarget(element) {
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

export function settingsUI(document, window, sample = 2) {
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
  const labelText = (input, label) => {
    const descriptions = input.getAttribute('aria-describedby')?.split(/\s+/) ?? [];
    const text = descriptions.reduce((text, id) => {
      const description = document.getElementById(id);
      return description && label.contains(description)
        ? text.replace(description.textContent, '')
        : text;
    }, label.textContent);
    return text.trim();
  };
  const named = (root, selector, label) =>
    query(selector, root).find(
      (element) =>
        element.getAttribute('aria-label') === label ||
        element.textContent.trim() === label ||
        Array.from(element.labels ?? []).some((entry) => labelText(element, entry) === label)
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
  return {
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
    type,
    dirty,
    clean,
  };
}

export function checkedAction(name, perform) {
  return registerCustomAction(name, async (document, window, ...args) => {
    try {
      await perform(document, window, ...args);
    } catch (error) {
      document.documentElement.setAttribute('data-device-settings-failure', String(error));
      throw error;
    }
  });
}

export function step(name, perform) {
  return checkedAction(name, async (document, window, sample = 2) => {
    await perform(settingsUI(document, window, sample), sample);
    const prior = document.documentElement.getAttribute('data-device-settings-tested');
    document.documentElement.setAttribute(
      'data-device-settings-tested',
      prior ? `${prior}|${name}` : name
    );
  });
}
