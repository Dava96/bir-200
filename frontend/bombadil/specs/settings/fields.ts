const controlSelector =
  'select, input[data-commit-on-blur], input[role="switch"], input[role="combobox"]';
const viewSelectors = ['Setting', 'Memory to edit', 'Program change', 'Global EQ channel'];

export function labelOf(element) {
  const descriptions = element.getAttribute('aria-describedby')?.split(/\s+/) ?? [];
  const label = element.labels?.[0];
  return (
    element.getAttribute('aria-label') ??
    descriptions
      .reduce((text, id) => {
        const description = element.ownerDocument.getElementById(id);
        return description && label?.contains(description)
          ? text.replace(description.textContent, '')
          : text;
      }, label?.textContent ?? '')
      .trim()
  );
}

function assignmentScope(element, memory) {
  const section = element.closest('section[aria-labelledby^="device-section-"]');
  const source = Array.from(section?.querySelectorAll('select') ?? []).find((field) =>
    labelOf(field).endsWith(' settings source')
  );
  if (!source) {
    return null;
  }
  const group = section.getAttribute('aria-labelledby');
  if (element === source) {
    return ['device', group];
  }
  const owner = source.value === '0' ? `memory ${memory}` : 'device';
  const label = labelOf(element);
  const parameter =
    label === 'Minimum' || label === 'Maximum'
      ? Array.from(section.querySelectorAll('select')).find(
          (field) => labelOf(field) === 'Expression pedal function'
        )?.value
      : null;
  return [owner, group, parameter];
}

function fieldsInPanel(panel, tab) {
  const elements = Array.from(panel.querySelectorAll(controlSelector));
  const find = (name) => elements.find((element) => labelOf(element) === name);
  const heading = tab === 'Global EQ' ? panel.querySelector('h3')?.textContent.trim() : '';
  const channel = heading === 'Global EQ B' ? 'B' : 'A';
  const mode = panel.querySelector('[aria-label="EQ type"] input:checked')?.value;
  const memory = find('Memory to edit')?.value;

  return elements
    .map((element) => {
      const label = labelOf(element);
      const role = element.getAttribute('role');
      const kind =
        role === 'switch'
          ? 'switch'
          : role === 'combobox'
            ? 'combobox'
            : element.tagName === 'SELECT'
              ? 'select'
              : 'number';
      const draft = !viewSelectors.includes(label);
      let scope = assignmentScope(element, memory);
      if (!scope && tab === 'Global EQ' && label !== 'EQ A/B Link') {
        scope = ['device', channel, label === 'Equalizer' ? null : mode];
      }
      if (label === 'Destination memory') {
        scope = ['device', find('Program change')?.value];
      }
      return {
        element,
        label,
        kind,
        draft,
        id: JSON.stringify([tab, label, ...(scope ?? [])]),
        memory: scope?.[0]?.startsWith('memory ') ?? false,
        value: kind === 'switch' ? element.checked : element.value,
      };
    })
    .concat(
      Array.from(panel.querySelectorAll('[role="radiogroup"]'), (element) => {
        const label = element.getAttribute('aria-label');
        return {
          element,
          label,
          kind: 'radio',
          draft: label === 'EQ type',
          memory: false,
          id: JSON.stringify([tab, label, label === 'EQ type' ? channel : null]),
          value: element.querySelector('input:checked')?.value,
        };
      })
    );
}

function numericChoices(control, controls) {
  const { label, value } = control;
  const current = Number(value);
  if (label === 'Min Memory') {
    const max = Number(controls.find((entry) => entry.label === 'Max Memory').value);
    return [1, max, current - 1, current + 1]
      .filter((candidate) => candidate >= 1 && candidate <= max)
      .map(String);
  }
  if (label === 'Max Memory') {
    const min = Number(controls.find((entry) => entry.label === 'Min Memory').value);
    return [min, 128, current - 1, current + 1]
      .filter((candidate) => candidate >= min && candidate <= 128)
      .map(String);
  }
  if (label === 'LCD Contrast') {
    return ['1', '8', '16'];
  }
  // All other Device Settings number fields accept both 0 and 1.
  return ['0', '1', '50'].filter((candidate) => candidate !== '50' || current >= 50);
}

export function settingsControls(ui, tab) {
  return fieldsInPanel(ui.panel(), tab).filter(({ label, value }) => label && value !== undefined);
}

export function optionsFor(control, controls) {
  const { element, kind, value } = control;
  if (element.disabled) {
    return [];
  }
  switch (kind) {
    case 'number':
      return numericChoices(control, controls);
    case 'switch':
      return [!value];
    case 'select':
      return Array.from(element.options)
        .filter((option) => !option.disabled)
        .map(({ value }) => value);
    case 'radio':
      return Array.from(element.querySelectorAll('input:not(:disabled)'), ({ value }) => value);
    case 'combobox':
      return null;
  }
}

export async function comboboxOptions(ui, element) {
  element.click();
  return ui.wait(() => {
    const list = ui.document.getElementById(element.getAttribute('aria-controls'));
    const options =
      list && Array.from(list.querySelectorAll('[role="option"]:not([aria-disabled="true"])'));
    return element.getAttribute('aria-expanded') === 'true' && options?.length && options;
  }, 'settings combobox options');
}

export async function editControl(ui, { element, kind, label }, value) {
  switch (kind) {
    case 'number':
      await ui.type(element, value);
      ui.check(element.hasAttribute('aria-invalid'), false, `${label} accepts ${value}`);
      break;
    case 'switch':
      await ui.flip(element);
      break;
    case 'select':
      await ui.select(element, value);
      break;
    case 'radio': {
      const input = Array.from(element.querySelectorAll('input')).find(
        (radio) => radio.value === value
      );
      input.labels[0].click();
      await ui.wait(() => input.checked, `${label} selects ${value}`);
      break;
    }
    case 'combobox': {
      const options = await comboboxOptions(ui, element);
      const option = options.find((entry) => entry.textContent.trim() === value);
      option.click();
      await ui.wait(
        () => element.value === value && element.getAttribute('aria-expanded') !== 'true',
        `${label} selects ${value}`
      );
      break;
    }
  }
}
