const number = (section, label, values) => ({
  section,
  label,
  selector: 'input[data-commit-on-blur]',
  values: () => values.map(String),
  read: (field) => field.value,
  edit: (ui, field, value) => ui.type(field, value),
});

const toggle = (section, label) => ({
  section,
  label,
  selector: '[role="switch"]',
  values: () => [false, true],
  read: (field) => field.checked,
  edit: (ui, field) => ui.flip(field),
});

const select = (section, label) => ({
  section,
  label,
  selector: 'select',
  values: (field) => Array.from(field.options, ({ value }) => value),
  read: (field) => field.value,
  edit: (ui, field, value) => ui.select(field, value),
});

export const workspaceSettings = [
  number('Phones', 'Headphone Volume', [0, 50, 100]),
  number('Phones', 'Headphone Ambience Level', [0, 50, 100]),
  toggle('Phones', 'Headphone Surround'),
  toggle('Expression Pedal Hold', 'Hold expression pedal value'),
  number('Other', 'LCD Contrast', [1, 8, 16]),
  toggle('Other', 'Panel Lock'),
  select('Other', 'Auto Off'),
];

export const settingSections = [...new Set(workspaceSettings.map(({ section }) => section))];

export function settingField(document, control) {
  const tab = Array.from(document.querySelectorAll('[role="tab"]')).find(
    (element) => element.textContent.trim() === control.section
  );
  const panel = document.getElementById(tab?.getAttribute('aria-controls') ?? '');
  return Array.from(panel?.querySelectorAll(control.selector) ?? []).find((field) =>
    Array.from(field.labels ?? []).some((label) => label.textContent.trim() === control.label)
  );
}
