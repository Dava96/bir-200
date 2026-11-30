import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

export const deviceSettingsDomain = 'device-settings';

const saveButton = (page) => page.getByRole('button', { name: 'Save to File', exact: true });
const settingsNavigation = (page) =>
  page.getByRole('button', { name: 'Device Settings', exact: true });
const settingsTab = (page, name) => page.getByRole('tab', { name, exact: true });
const field = (page, role, name) =>
  page.getByRole('tabpanel').getByRole(role, { name, exact: true });

async function setRadio(page, name) {
  const panel = page.getByRole('tabpanel');
  await panel.getByText(name, { exact: true }).click();
  assert(await panel.getByRole('radio', { name, exact: true }).isChecked(), name);
}

async function setSwitch(target, checked) {
  if ((await target.isChecked()) !== checked) {
    await target.press('Space');
  }
  assert.equal(await target.isChecked(), checked, await target.getAttribute('id'));
}

async function setNumber(target, value) {
  await target.fill(String(value));
  await target.press('Enter');
  assert.equal(await target.getAttribute('aria-invalid'), null);
  assert.equal(Number(await target.inputValue()), value);
}

async function editControl(page, control, verify, editingLinkedOutput) {
  const { kind, label, profile, before, after } = control;
  if (profile) {
    await field(page, 'combobox', 'Setting').selectOption({ label: `Setting ${profile}` });
  }
  const role = { choice: 'combobox', switch: 'switch', number: 'textbox' }[kind];
  const target = field(page, role, label);
  const readValue = async () =>
    kind === 'switch' ? Number(await target.isChecked()) : Number(await target.inputValue());

  assert.equal(await readValue(), verify ? after : before, label);
  if (!verify) {
    if (kind === 'choice') {
      await target.selectOption(String(after));
    } else if (kind === 'switch') {
      await setSwitch(target, Boolean(after));
    } else {
      await setNumber(target, after);
    }
    assert.equal(await readValue(), after, label);
  }

  if (editingLinkedOutput) {
    assert(await field(page, 'combobox', 'Output B Type').isDisabled());
  }
}

async function checkNavigationAndDraft(page, inputPreference) {
  const inputTab = settingsTab(page, 'Input');
  const outputTab = settingsTab(page, 'Output Select');
  await inputTab.press('ArrowRight');
  assert.equal(await outputTab.getAttribute('aria-selected'), 'true');
  await outputTab.press('End');
  assert.equal(await settingsTab(page, 'Modules').getAttribute('aria-selected'), 'true');
  await settingsTab(page, 'Modules').press('Home');
  assert.equal(await inputTab.getAttribute('aria-selected'), 'true');

  await editControl(page, inputPreference, false, false);
  await page.getByText('Unsaved device settings', { exact: true }).waitFor();
  await page.getByRole('button', { name: 'Patches', exact: true }).click();
  await page.getByText('Unsaved device settings', { exact: true }).waitFor();
  await settingsNavigation(page).press('Enter');
  assert.equal(
    Number(await field(page, 'combobox', 'Input Preference').inputValue()),
    inputPreference.after
  );

  await page.getByRole('button', { name: 'Open backup', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Discard unsaved changes?' });
  await dialog.getByRole('button', { name: 'Keep editing', exact: true }).press('Enter');
  assert.equal(
    Number(await field(page, 'combobox', 'Input Preference').inputValue()),
    inputPreference.after
  );
  await page.getByRole('button', { name: 'Open backup', exact: true }).click();
  await dialog.getByRole('button', { name: 'Discard changes', exact: true }).press('Enter');
  await page.getByText('Unsaved device settings', { exact: true }).waitFor({ state: 'hidden' });
  assert.equal(
    Number(await field(page, 'combobox', 'Input Preference').inputValue()),
    inputPreference.before
  );
  assert(await saveButton(page).isDisabled());

  await settingsTab(page, 'Phones').click();
  const volume = field(page, 'textbox', 'Headphone Volume');
  const original = await volume.inputValue();
  await volume.fill('101');
  await volume.press('Enter');
  assert.equal(await volume.getAttribute('aria-invalid'), 'true');
  assert(await saveButton(page).isDisabled());
  await volume.press('Escape');
  assert.equal(await volume.inputValue(), original);
  assert.equal(await volume.getAttribute('aria-invalid'), null);
}

async function editScalarSettings(page, controls, verify) {
  const tabs = Map.groupBy(controls, (control) => control.tab);
  for (const [name, tabControls] of tabs) {
    await settingsTab(page, name).click();
    if (name === 'Output Select' && verify) {
      const link = field(page, 'switch', 'A/B Link');
      assert(await link.isChecked());
      assert(await field(page, 'combobox', 'Output B Type').isDisabled());
      await setSwitch(link, false);
      for (const control of tabControls.filter((entry) => entry.kind !== 'switch')) {
        await editControl(page, control, verify, false);
      }
      await setSwitch(link, true);
      continue;
    }
    for (const control of tabControls) {
      await editControl(page, control, verify, control.label === 'A/B Link');
    }
  }
}

async function editGlobalEQ(page, plan, verify) {
  await settingsTab(page, 'Global EQ').click();
  const link = field(page, 'switch', 'EQ A/B Link');
  assert.equal(await link.isChecked(), verify);
  assert.equal(await field(page, 'radio', 'Channel B').count(), verify ? 0 : 1);
  if (verify) {
    await setSwitch(link, false);
  }

  const on = () => field(page, 'switch', 'Equalizer');
  const parametric = () => field(page, 'radio', 'Parametric');
  const graphic = () => field(page, 'radio', 'Graphic');
  assert(await parametric().isChecked(), 'Global EQ A mode');
  assert.equal(await on().isChecked(), verify, 'Global EQ A switch');
  await editControl(page, { ...plan.eqALowGain, kind: 'number' }, verify, false);
  if (!verify) {
    await setSwitch(on(), true);
  }

  await setRadio(page, 'Graphic');
  assert.equal(
    Number(await field(page, 'textbox', plan.eqBGraphicGain.label).inputValue()),
    plan.eqAInactiveGain
  );
  await setRadio(page, 'Parametric');
  await setRadio(page, 'Channel B');
  assert.equal(await graphic().isChecked(), verify, 'Global EQ B mode');
  assert.equal(await on().isChecked(), !verify, 'Global EQ B switch');
  if (!verify) {
    await setSwitch(on(), false);
    await setRadio(page, 'Graphic');
  }
  await editControl(page, { ...plan.eqBGraphicGain, kind: 'number' }, verify, false);

  await setRadio(page, 'Parametric');
  assert.equal(
    Number(await field(page, 'textbox', plan.eqALowGain.label).inputValue()),
    plan.eqBInactiveGain
  );
  await setRadio(page, 'Graphic');
  await setSwitch(link, true);
  assert.equal(await field(page, 'radio', 'Channel B').count(), 0);
  assert(await parametric().isChecked(), 'Linked EQ displays Channel A');
  assert.equal(
    Number(await field(page, 'textbox', plan.eqALowGain.label).inputValue()),
    plan.eqALowGain.after
  );
  await setSwitch(link, false);
  await setRadio(page, 'Channel B');
  assert(await graphic().isChecked(), 'Unlinking restores the Channel B mode');
  assert.equal(
    Number(await field(page, 'textbox', plan.eqBGraphicGain.label).inputValue()),
    plan.eqBGraphicGain.after
  );
  await setSwitch(link, true);
}

async function checkRecoveryCopy(page, folder) {
  await page.getByRole('button', { name: 'Recovery copy', exact: true }).click();
  const recoveryPath = await page
    .getByText('Original backup', { exact: true })
    .locator('..')
    .locator('p')
    .textContent();
  assert.deepEqual(readFileSync(recoveryPath), readFileSync(join(folder, 'baseline.alb')));
}

export async function runDeviceSettingsUI(app, folder, plan, verify) {
  const { page } = app;
  let complete = false;
  try {
    const save = saveButton(page);
    assert(await save.isDisabled());
    await settingsNavigation(page).press('Enter');
    if (!verify) {
      await checkNavigationAndDraft(page, plan.controls[0]);
    }
    await editScalarSettings(page, plan.controls, verify);
    await editGlobalEQ(page, plan, verify);
    const dirty = page.getByText('Unsaved device settings', { exact: true });
    if (verify) {
      await dirty.waitFor({ state: 'hidden' });
      assert(await save.isDisabled(), 'checking the reopened settings left a draft');
      await page.screenshot({ path: join(folder, 'reopened-global-eq.png') });
    } else {
      await dirty.waitFor();
      await save.click();
      await page.getByText('File saved', { exact: true }).waitFor();
      await dirty.waitFor({ state: 'hidden' });
      assert(await save.isDisabled());
      await checkRecoveryCopy(page, folder);
    }
    assert.deepEqual(app.errors, []);
    complete = true;
  } catch (error) {
    await page
      .screenshot({ path: join(folder, verify ? 'reopen-error.png' : 'edit-error.png') })
      .catch(() => {});
    throw error;
  } finally {
    await app.close(complete);
  }
}
