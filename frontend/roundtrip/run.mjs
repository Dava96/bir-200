import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { chromium } from 'playwright-core';
import { installDriver } from './desktop.mjs';
import { deviceSettingsDomain, runDeviceSettingsUI } from './device-settings.mjs';
import { domains } from './domains.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const delay = (ms) => new Promise((done) => setTimeout(done, ms));

function run(command, args, cwd, capture = false, env = process.env) {
  const result = spawnSync(command, args, {
    cwd,
    encoding: 'utf8',
    env,
    stdio: capture ? ['ignore', 'pipe', 'inherit'] : 'inherit',
  });
  if (result.error) {
    throw result.error;
  }
  if (result.status !== 0) {
    throw new Error(`${command} exited with ${result.status}`);
  }
  return result.stdout?.trim();
}

async function readDevToolsEndpoint(file) {
  try {
    const [port, socket] = (await readFile(file, 'utf8')).trim().split(/\r?\n/);
    if (/^\d+$/.test(port) && socket?.startsWith('/devtools/browser/')) {
      return `ws://127.0.0.1:${port}${socket}`;
    }
  } catch (error) {
    if (error.code !== 'ENOENT' && error.code !== 'EBUSY') {
      throw error;
    }
  }
}

async function launch(binary, directory, fixture) {
  const profile = mkdtempSync(join(directory, 'webview-'));
  const endpointFile = join(profile, 'EBWebView', 'DevToolsActivePort');
  const child = spawn(binary, [], {
    cwd: directory,
    windowsHide: true,
    stdio: ['pipe', 'inherit', 'inherit'],
    env: {
      ...process.env,
      BIR200_TEST_ALB: fixture,
      BIR200_TEST_CDP_PORT: '0',
      BIR200_TEST_WEBVIEW_PROFILE: profile,
    },
  });
  const exited = new Promise((done) => child.once('exit', done));
  child.stdin.on('error', () => {});
  let browser;
  let launchError;
  child.once('error', (error) => {
    launchError = error;
  });
  try {
    const startupTimeout = 45000;
    const deadline = Date.now() + startupTimeout;
    let connectionError;
    while (!browser && Date.now() < deadline) {
      if (launchError) {
        throw launchError;
      }
      if (child.exitCode !== null) {
        throw new Error(`Wails exited with ${child.exitCode}`);
      }
      const endpoint = await readDevToolsEndpoint(endpointFile);
      if (endpoint) {
        try {
          browser = await chromium.connectOverCDP(endpoint, { timeout: 5000 });
        } catch (error) {
          connectionError = error;
        }
      }
      if (!browser) {
        await delay(125);
      }
    }
    if (!browser) {
      const detail = connectionError?.message ?? `no DevTools endpoint at ${endpointFile}`;
      throw new Error(`WebView2 startup timed out after ${startupTimeout / 1000}s: ${detail}`);
    }
    const [context] = browser.contexts();
    assert(context, 'The Wails WebView did not expose a browser context');
    const page = context.pages()[0] ?? (await context.waitForEvent('page', { timeout: 20000 }));
    page.setDefaultTimeout(8000);
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.getByRole('button', { name: 'Open .alb backup', exact: true }).click();
    await page.locator('#patch-signal-chain button[data-section]').first().waitFor();
    await page.evaluate(installDriver);
    return {
      page,
      errors,
      async close(clean) {
        if (clean) {
          child.stdin.end('q');
          await Promise.race([exited, delay(5000)]);
          if (child.exitCode === null) {
            child.kill();
            await browser.close();
            throw new Error('Wails did not exit after saving or reopening the bank');
          }
        } else {
          child.kill();
        }
        await browser.close();
        if (clean) {
          assert.equal(child.exitCode, 0, 'Wails exit status');
        }
      },
    };
  } catch (error) {
    child.kill();
    await browser?.close();
    throw error;
  }
}

async function verifyNumericDraft(page, memory, domain) {
  await page.locator(`button[data-memory="${memory}"]`).click();
  await page.locator(`#patch-signal-chain button[data-section="${domain.section}"]`).click();

  const label = domain.numericDraft;
  const field = page.getByRole('textbox', { name: `${label} value`, exact: true });
  const control = page
    .getByRole('slider', { name: `${label} knob`, exact: true })
    .or(page.getByRole('slider', { name: label, exact: true }));
  const original = await field.inputValue();
  const maximum = Number(
    (await control.getAttribute('max')) ?? (await control.getAttribute('aria-valuemax'))
  );
  const atMaximum = Number(original) === maximum;
  await field.fill(String(maximum + 1));
  await field.press('Enter');
  assert.equal(await field.getAttribute('aria-invalid'), 'true', `${label} rejected input`);

  await control.press(atMaximum ? 'ArrowLeft' : 'ArrowRight');
  assert.equal(
    await field.inputValue(),
    String(Number(original) + (atMaximum ? -1 : 1)),
    `${label} follows the parameter control`
  );
  assert.notEqual(await field.getAttribute('aria-invalid'), 'true');

  await control.press(atMaximum ? 'ArrowRight' : 'ArrowLeft');
  assert.equal(await field.inputValue(), original, `${label} must show the restored value`);
  assert.notEqual(await field.getAttribute('aria-invalid'), 'true', `${label} stayed valid`);
  assert(await page.getByRole('button', { name: 'Save to File', exact: true }).isDisabled());
}

async function editBank(binary, folder, bank, domain, verify) {
  const app = await launch(binary, folder, join(folder, bank.file));
  let complete = false;
  try {
    if (!verify && domain.numericDraft) {
      await verifyNumericDraft(app.page, bank.rows[0].memory, domain);
    }
    for (const row of bank.rows) {
      try {
        await app.page.evaluate((request) => window.runPatchRoundtrip(request), {
          row,
          domain,
          verify,
        });
      } catch (error) {
        throw new Error(
          `${bank.file} memory ${row.memory}${verify ? ' reopen' : ' edit'}: ${error.message}`
        );
      }
    }
    const save = app.page.getByRole('button', { name: 'Save to File', exact: true });
    if (verify) {
      assert(
        await save.isDisabled(),
        'Inspection left a draft after restoring the channel and mode controls'
      );
    } else if (!(await save.isDisabled())) {
      await save.click();
      await app.page.getByText('File saved', { exact: true }).waitFor();
    }
    assert.deepEqual(app.errors, []);
    complete = true;
  } catch (error) {
    await app.page
      .screenshot({ path: join(folder, `${bank.file + (verify ? '-reopen' : '-edit')}.png`) })
      .catch(() => {});
    throw error;
  } finally {
    await app.close(complete);
  }
}

async function runDeviceSettings(editor, coreDirectory, folder, baseline) {
  mkdirSync(folder, { recursive: true });
  const env = { ...process.env, BIR200_SETTINGS_ROUNDTRIP_DIR: folder };
  const seed = baseline
    ? resolve(baseline)
    : join(coreDirectory, 'internal', 'patchroundtrip', 'testdata', 'FRESH.alb');
  const oracleArgs = ['-test.run=^TestDeviceSettingsRoundTripALB$', '-test.v'];
  run(editor, oracleArgs, root, false, { ...env, BIR200_SETTINGS_ROUNDTRIP_SEED: seed });
  const plan = JSON.parse(readFileSync(join(folder, 'plan.json'), 'utf8'));
  const bank = join(folder, 'device-settings.alb');
  for (const verify of [false, true]) {
    await runDeviceSettingsUI(await launch(editor, folder, bank), folder, plan, verify);
  }
  process.stdout.write(
    `${deviceSettingsDomain}: saved and reopened ${plan.controls.length} scalar settings and ${plan.eq.length * 2} Global EQ parameters\n`
  );
  run(editor, oracleArgs, root, false, { ...env, BIR200_SETTINGS_ROUNDTRIP_SEED: '' });
}

async function main() {
  if (process.platform !== 'win32') {
    throw new Error('The native desktop round trip requires Windows.');
  }
  const { values } = parseArgs({
    options: {
      domain: { type: 'string', default: process.env.BIR200_TEST_DOMAIN ?? 'all' },
      profile: { type: 'string', default: process.env.BIR200_TEST_PROFILE ?? 'smoke' },
      output: { type: 'string' },
      baseline: { type: 'string' },
    },
  });
  const selected = values.domain === 'all' ? Object.keys(domains) : [values.domain];
  if (values.domain === 'all' && !values.baseline) {
    selected.push(deviceSettingsDomain);
  }
  if (!selected.every((name) => name === deviceSettingsDomain || Object.hasOwn(domains, name))) {
    throw new Error(`Unknown domain: ${values.domain}`);
  }
  if (!['smoke', 'full'].includes(values.profile)) {
    throw new Error(`Unknown profile: ${values.profile}`);
  }
  const output = values.output
    ? resolve(values.output)
    : mkdtempSync(join(tmpdir(), 'bir-200-roundtrip-'));
  mkdirSync(output, { recursive: true });
  process.stdout.write(`Round-trip files: ${output}\n`);

  const suite = mkdtempSync(join(output, 'runner-'));
  const editor = join(suite, 'desktop-test.exe');
  const core = join(suite, 'core-roundtrip.exe');
  const coreDirectory = process.env.BIR200_CORE_DIR
    ? resolve(process.env.BIR200_CORE_DIR)
    : run('go', ['list', '-m', '-f', '{{.Dir}}', 'github.com/Dava96/bir-200-core'], root, true);
  if (selected.some((name) => Object.hasOwn(domains, name))) {
    if (!coreDirectory || !existsSync(join(coreDirectory, 'tools', 'patch-roundtrip'))) {
      throw new Error(
        'Set BIR200_CORE_DIR to a core checkout that contains tools/patch-roundtrip.'
      );
    }
    run('go', ['build', '-buildvcs=false', '-o', core, './tools/patch-roundtrip'], coreDirectory);
  }
  run('go', ['test', '-c', '-tags', 'production', '-o', editor, '.'], root);

  const failures = [];
  for (const name of selected) {
    const folder = join(output, name);
    try {
      if (name === deviceSettingsDomain) {
        await runDeviceSettings(editor, coreDirectory, folder, values.baseline);
        continue;
      }
      const args = ['plan', '-domain', name, '-profile', values.profile, '-dir', folder];
      if (values.baseline) {
        args.push('-baseline', resolve(values.baseline));
      }
      run(core, args, root);
      const plan = JSON.parse(readFileSync(join(folder, 'plan.json'), 'utf8'));
      assert.equal(plan.version, 1);
      assert.equal(plan.domain, name);
      for (const bank of plan.banks) {
        await editBank(
          editor,
          folder,
          bank,
          { ...domains[name], cabinetChoices: plan.cabinetChoices },
          false
        );
        await editBank(
          editor,
          folder,
          bank,
          { ...domains[name], cabinetChoices: plan.cabinetChoices },
          true
        );

        process.stdout.write(
          `${name} ${bank.file}: saved and reopened ${bank.rows.length} memories\n`
        );
      }
      run(core, ['verify', '-dir', folder], root);
    } catch (error) {
      failures.push(name);
      process.stderr.write(`${name}: ${error.message}\n`);
    }
  }
  if (failures.length) {
    throw new Error(`Round-trip failures: ${failures.join(', ')}`);
  }
  if (process.env.GITHUB_OUTPUT) {
    appendFileSync(process.env.GITHUB_OUTPUT, `verified=${JSON.stringify(selected)}\n`);
  }
}

main().catch((error) => {
  process.stderr.write(`${error.message}\n`);

  process.exitCode = 1;
});
