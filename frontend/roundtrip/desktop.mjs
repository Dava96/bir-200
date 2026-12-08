export function installDriver() {
  const settle = () => new Promise((resolve) => setTimeout(resolve, 0));
  const query = (selector, root = document) => Array.from(root.querySelectorAll(selector));
  const inspector = () => document.querySelector('#patch-inspector');
  const labelText = (element) =>
    Array.from(element.labels ?? [], (label) => label.textContent.trim());
  const fail = (message) => {
    throw new Error(message);
  };
  const need = (element, name) => element ?? fail(`Missing ${name}`);
  const check = (actual, want, name) => {
    if (actual !== want) {
      fail(`${name} expected ${want}, got ${actual}`);
    }
  };

  async function waitFor(find, name) {
    const deadline = Date.now() + 8000;
    while (Date.now() < deadline) {
      const result = find();
      if (result) {
        return result;
      }
      await new Promise((resolve) => setTimeout(resolve, 8));
    }
    return fail(`Timed out waiting for ${name}`);
  }

  const input = (name) =>
    need(
      query('input', inspector()).find(
        (element) =>
          element.getAttribute('aria-label') === name || labelText(element).includes(name)
      ),
      name
    );
  const inputValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;

  async function number(name, want, verify) {
    const field = input(name);
    if (!verify && Number(field.value) !== want) {
      field.focus({ preventScroll: true });
      const value = String(want);
      inputValue.call(field, value);
      field.dispatchEvent(
        new InputEvent('input', { bubbles: true, inputType: 'insertReplacementText', data: value })
      );
      await settle();
      field.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })
      );
      await settle();
    }
    check(Number(input(name).value), want, name);
    check(input(name).getAttribute('aria-invalid') === 'true', false, `${name} validation`);
  }

  const toggle = (name) =>
    need(
      query('input[role=switch]', inspector()).find((element) =>
        labelText(element).some((text) => text.startsWith(name))
      ),
      name
    );

  async function switchValue(name, want, verify) {
    const field = toggle(name);
    if (!verify && field.checked !== want) {
      field.click();
      await settle();
    }
    check(toggle(name).checked, want, name);
  }

  const radioButton = (name) =>
    need(
      query('input[type=radio]', inspector()).find((element) => labelText(element).includes(name)),
      name
    );

  async function radio(name, verify) {
    const field = radioButton(name);
    if (!verify && !field.checked) {
      field.labels[0].click();
      await settle();
    }
    check(radioButton(name).checked, true, name);
  }

  const options = () =>
    query('[role=option]').filter(
      (option) =>
        option.getClientRects().length &&
        option.getAttribute('aria-disabled') !== 'true' &&
        !option.hasAttribute('data-combobox-disabled')
    );
  const optionLabel = (option) =>
    (option.querySelector('[data-sound-label]') ?? option).textContent.trim();

  async function choose(name, want, verify) {
    if (!verify && input(name).value !== want) {
      input(name).click();
      const option = await waitFor(
        () => options().find((entry) => optionLabel(entry) === want),
        want
      );
      option.click();
      await settle();
    }
    check(input(name).value, want, name);
  }

  async function selectMemory(memory) {
    const button = need(
      document.querySelector(`button[data-memory="${memory}"]`),
      `memory ${memory}`
    );
    button.click();
    await settle();
    await waitFor(
      () =>
        button.getAttribute('aria-current') === 'true' &&
        document.querySelector('#patch-signal-chain button[data-section]'),
      `memory ${memory}`
    );
  }

  async function section(key, channel) {
    const button = await waitFor(
      () =>
        query('#patch-signal-chain button[data-section]').find(
          (element) =>
            element.dataset.section === key && (!channel || element.dataset.channel === channel)
        ),
      channel ? `${key} channel ${channel}` : key
    );
    button.click();
    await settle();
    check(button.getAttribute('aria-pressed'), 'true', key);
  }

  let cabinetLabels;
  async function cabinetLabel(field, choice, order) {
    if (!cabinetLabels) {
      const target = input(field.label);
      target.focus({ preventScroll: true });
      target.click();
      const entries = await waitFor(
        () => options().length === order.length && options(),
        'cabinet options'
      );
      cabinetLabels = new Map(entries.map((option, index) => [order[index], optionLabel(option)]));
      target.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })
      );
      await settle();
    }
    return need(cabinetLabels.get(choice), `cabinet option ${choice}`);
  }

  async function apply(fields, values, verify, order) {
    for (const field of fields ?? []) {
      if (!Object.hasOwn(values, field.key)) {
        continue;
      }
      const value = values[field.key];
      const label = field.options?.[value] ?? String(value) + (field.unit ?? '');
      switch (field.kind) {
        case 'number':
          await number(field.label, value / (field.divisor ?? 1), verify);
          break;
        case 'switch':
          await switchValue(field.label, value !== 0, verify);
          break;
        case 'radio':
          await radio(label, verify);
          break;
        case 'choice':
          await choose(field.label, label, verify);
          break;
        case 'cabinet':
          await choose(field.label, await cabinetLabel(field, value, order), verify);
          break;
        default:
          fail(`Unknown control kind ${field.kind}`);
      }
    }
  }

  async function readModes(side, modes, values, verify) {
    const value = values[`${side}.graphic`];
    const mode =
      value === undefined
        ? radioButton('Graphic').checked
          ? 'Graphic'
          : 'Parametric'
        : value
          ? 'Graphic'
          : 'Parametric';
    if (verify) {
      await radio(mode, true);
    }
    for (const group of modes) {
      await radio(group.label, false);
      const fields = group.fields.map((field) => ({ ...field, key: `${side}.${field.key}` }));
      await apply(fields, values, verify);
    }
    await radio(mode, false);
  }

  window.runPatchRoundtrip = async ({ row, domain, verify }) => {
    const { memory, values } = row;
    await selectMemory(memory);
    await section(domain.section);
    await apply(domain.fields, values, verify);
    if (!domain.channels) {
      return;
    }

    const linked = values.linked === undefined ? toggle(domain.link).checked : values.linked !== 0;
    if (verify) {
      await switchValue(domain.link, linked, true);
    }
    await switchValue(domain.link, false, false);
    for (const [index, fields] of domain.channels.entries()) {
      const side = index === 0 ? 'a' : 'b';
      await section(domain.section, side);
      await apply(fields, values, verify, domain.cabinetChoices);
      if (domain.modes) {
        await readModes(side, domain.modes, values, verify);
      }
    }
    await switchValue(domain.link, linked, false);
  };
}
