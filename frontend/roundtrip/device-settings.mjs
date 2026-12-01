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
  const { kind, label, profile, before, after, afterChoice } = control;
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
      await target.selectOption({ label: afterChoice });
    } else if (kind === 'switch') {
      await setSwitch(target, Boolean(after));
    } else {
      await setNumber(target, after);
    }
    assert.equal(await readValue(), after, label);
  }
  if (kind === 'choice') {
    assert.equal(await target.locator('option:checked').textContent(), afterChoice, label);
  }

  if (editingLinkedOutput) {
    assert(await field(page, 'combobox', 'Output B Type').isDisabled());
  }
}

async function checkNavigationAndDraft(page, inputPreference) {
  const inputTab = settingsTab(page, 'Input');
  const outputTab = settingsTab(page, 'Output Select');
  await inputTab.press('ArrowDown');
  assert.equal(await outputTab.getAttribute('aria-selected'), 'true');
  await outputTab.press('End');
  assert.equal(
    await settingsTab(page, 'MIDI Program Change Map').getAttribute('aria-selected'),
    'true'
  );
  await settingsTab(page, 'MIDI Program Change Map').press('Home');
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

  await volume.press('Control+a');
  await volume.pressSequentially('102');
  await volume.press('Enter');
  assert.equal(await volume.getAttribute('aria-invalid'), 'true', 'invalid text before reopen');
  await page.getByRole('button', { name: 'Open backup', exact: true }).click();
  await volume.and(page.locator('input:not([aria-invalid="true"])')).waitFor();
  assert.equal(await settingsTab(page, 'Phones').getAttribute('aria-selected'), 'true');
  assert.equal(await volume.inputValue(), original, 'reopening the same ALB clears invalid text');
  assert(await saveButton(page).isDisabled());
}

async function checkReversedMemoryRange(page, folder) {
  await settingsTab(page, 'Memory Extent').click();
  const min = field(page, 'textbox', 'Min Memory');
  const max = field(page, 'textbox', 'Max Memory');
  const originalMin = Number(await min.inputValue());
  const originalMax = Number(await max.inputValue());
  await setNumber(min, 100);
  await setNumber(max, 10);
  await saveButton(page).click();
  await page
    .getByRole('alert')
    .filter({ hasText: /Memory Extent: minimum memory 100 exceeds maximum memory 10/ })
    .waitFor();
  assert.equal(await min.inputValue(), '100', 'rejected save keeps the minimum draft');
  assert.equal(await max.inputValue(), '10', 'rejected save keeps the maximum draft');
  assert(!(await saveButton(page).isDisabled()), 'the draft is still editable after rejection');
  assert.equal(await page.getByRole('button', { name: 'Recovery copy', exact: true }).count(), 0);
  assert.deepEqual(
    readFileSync(join(folder, 'device-settings.alb')),
    readFileSync(join(folder, 'baseline.alb')),
    'rejected save must leave the entire ALB unchanged'
  );
  await setNumber(min, originalMin);
  await setNumber(max, originalMax);
  assert(await saveButton(page).isDisabled());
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
  const readGain = async (label) => Number(await field(page, 'textbox', label).inputValue());
  for (const [index, channel] of ['A', 'B'].entries()) {
    await setRadio(page, `Channel ${channel}`);
    const startingMode = verify && channel === 'B' ? 'Graphic' : 'Parametric';
    assert(await field(page, 'radio', startingMode).isChecked(), `Global EQ ${channel} mode`);
    const enabled = channel === 'A' ? verify : !verify;
    assert.equal(await on().isChecked(), enabled, `Global EQ ${channel} switch`);
    if (!verify) {
      await setSwitch(on(), !enabled);
    }
    for (const mode of ['Parametric', 'Graphic']) {
      await setRadio(page, mode);
      for (const { label, kind, before, after } of plan.eq.filter(
        (control) => control.graphic === (mode === 'Graphic')
      )) {
        const description = `Channel ${channel} ${mode} ${label}`;
        if (kind === 'gain') {
          const input = field(page, 'textbox', label);
          assert.equal(await readGain(label), (verify ? after : before)[index], description);
          if (!verify) {
            await setNumber(input, after[index]);
          }
        } else {
          const input = field(page, 'combobox', label);
          const display = (value) => (kind === 'frequency' ? `${value} Hz` : String(value));
          assert.equal(
            await input.inputValue(),
            display((verify ? after : before)[index]),
            description
          );
          if (!verify) {
            const target = display(after[index]);
            await input.click();
            await page.getByRole('option', { name: target, exact: true }).click();
            assert.equal(await input.inputValue(), target, description);
          }
        }
      }
    }
    await setRadio(page, channel === 'A' ? 'Parametric' : 'Graphic');
  }
  await setSwitch(link, true);
  assert.equal(await field(page, 'radio', 'Channel B').count(), 0);
  assert(await field(page, 'radio', 'Parametric').isChecked(), 'Linked EQ displays Channel A');
  assert.equal(await readGain(plan.eq[0].label), plan.eq[0].after[0]);
  await setSwitch(link, false);
  await setRadio(page, 'Channel B');
  assert(
    await field(page, 'radio', 'Graphic').isChecked(),
    'Unlinking restores the Channel B mode'
  );
  const band = plan.eq.find((control) => control.label === '1 kHz (dB) value');
  assert.equal(await readGain(band.label), band.after[1]);
  await setSwitch(link, true);
}

async function checkRecoveryCopy(page, folder) {
  const recovery = page.getByRole('button', { name: 'Recovery copy', exact: true });
  const openRecovery = page.getByRole('button', { name: 'Open recovery copy', exact: true });
  const focused = page.locator(':focus');
  await recovery.press('Enter');
  await openRecovery.and(focused).waitFor();
  await page.keyboard.press('Escape');
  await recovery.and(focused).waitFor();
  await recovery.press('Enter');
  const recoveryPath = await page
    .getByText('Original backup', { exact: true })
    .locator('..')
    .locator('p')
    .textContent();
  assert.deepEqual(readFileSync(recoveryPath), readFileSync(join(folder, 'baseline.alb')));
  await openRecovery.and(focused).waitFor();
  await page.keyboard.press('Enter');
  await page.getByText('Recovery copy · read-only', { exact: true }).waitFor();
  await page.getByRole('button', { name: 'Open backup', exact: true }).and(focused).waitFor();
  assert(await saveButton(page).isDisabled());
  await settingsTab(page, 'Phones').click();
  const volume = field(page, 'textbox', 'Headphone Volume');
  assert(await volume.isDisabled());
  await settingsTab(page, 'Global EQ').click();
  assert(await field(page, 'switch', 'EQ A/B Link').isDisabled());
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
      await checkReversedMemoryRange(page, folder);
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
      await save.press('Enter');
      await page.getByText('File saved', { exact: true }).waitFor();
      await save.and(page.locator(':focus')).waitFor();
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
