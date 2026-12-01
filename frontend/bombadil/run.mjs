import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import {
  appendFileSync,
  copyFileSync,
  cpSync,
  mkdtempSync,
  readFileSync,
  writeFileSync,
} from 'node:fs';
import { createConnection, createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { createInterface } from 'node:readline';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import settingsProfiles from './settings-profiles.json' with { type: 'json' };

const args = process.argv.slice(2);
const campaign = [
  '--mixed',
  '--keyboard',
  '--controls',
  '--patch-menu',
  '--usb-irs',
  '--settings',
].includes(args[0])
  ? args.shift()
  : null;
const profile = campaign === '--settings' ? args.shift() : null;
if (campaign === '--settings') {
  assert(
    Object.hasOwn(settingsProfiles, profile),
    `Settings profile must be one of: ${Object.keys(settingsProfiles).join(', ')}`
  );
}
const mixed = campaign === '--mixed';
const usbIRs = campaign === '--usb-irs';
const prepareIRFixture = usbIRs || campaign === '--patch-menu';
const [source, bombadil, certificates, replay] = args;
const specification =
  {
    '--mixed': 'mixed.ts',
    '--keyboard': 'keyboard.ts',
    '--controls': 'controls.ts',
    '--patch-menu': 'patch-menu.ts',
    '--usb-irs': 'usb-irs.ts',
    '--settings': 'settings/index.ts',
  }[campaign] ?? 'index.ts';
assert(process.platform === 'win32', 'The native Bombadil campaign requires Windows');
assert(
  source && bombadil && certificates,
  'Usage: node frontend/bombadil/run.mjs [--mixed | --keyboard | --controls | --patch-menu | --usb-irs | --settings <profile>] <ALB> <Linux Bombadil binary> <CA bundle> [trace to replay]'
);

const root = fileURLToPath(new URL('../../', import.meta.url));
const suite = fileURLToPath(new URL('.', import.meta.url));
const wslDistro = process.env.BIR200_BOMBADIL_WSL_DISTRO;
const artifactRoot = process.env.RUNNER_TEMP || tmpdir();
const directory = mkdtempSync(join(artifactRoot, 'bir200-device-bombadil-'));
const fixture = join(directory, 'settings.alb');
const executable = join(directory, 'desktop.exe');
const usbTrace = join(directory, 'usb-reads.log');
const usbExport = join(directory, 'usb-export.alb');
let baseline = readFileSync(resolve(source));
copyFileSync(resolve(source), fixture);
if (mixed) {
  copyFileSync(fixture, join(directory, 'baseline.alb'));
}
copyFileSync(resolve(bombadil), join(directory, 'bombadil'));
copyFileSync(resolve(certificates), join(directory, 'ca-bundle.crt'));
if (!wslDistro) {
  copyFileSync(join(suite, 'relay.mjs'), join(directory, 'relay.mjs'));
}
cpSync(join(suite, 'specs'), join(directory, 'specs'), { recursive: true });
if (profile) {
  writeFileSync(
    join(directory, 'specs', 'settings', 'profile.json'),
    JSON.stringify({
      tabs: settingsProfiles[profile],
      registeredTabs: Object.values(settingsProfiles).flat(),
    })
  );
}
if (replay) {
  copyFileSync(resolve(replay), join(directory, 'replay.trace'));
}
process.stdout.write(`Bombadil artifacts: ${directory}\n`);

function run(command, args, capture = false, env = process.env) {
  const result = spawnSync(command, args, {
    cwd: root,
    encoding: 'utf8',
    env,
    stdio: ['ignore', capture ? 'pipe' : 'inherit', 'inherit'],
  });
  if (result.error) {
    throw result.error;
  }
  assert.equal(result.status, 0, `${command} exit status`);
  return result.stdout?.trim();
}

run('wails3', ['task', 'frontend:build']);
run('go', ['test', '-c', '-o', executable, '.']);

if (prepareIRFixture) {
  run(executable, ['-test.run=^TestPrepareBombadilPatchMenu$'], false, {
    ...process.env,
    BIR200_TEST_ALB: '',
    BIR200_BOMBADIL_PATCH_MENU_ALB: fixture,
  });
  baseline = readFileSync(fixture);
}

function checkMixedALB(prepare) {
  run(executable, ['-test.run=^TestBombadilMixedALB$', '-test.v'], false, {
    ...process.env,
    BIR200_TEST_ALB: '',
    BIR200_BOMBADIL_MIXED_DIR: directory,
    BIR200_BOMBADIL_PREPARE: prepare ? '1' : '',
  });
}

if (mixed) {
  checkMixedALB(true);
}
const socket = createServer().listen(0, '127.0.0.1');
await once(socket, 'listening');
const { port } = socket.address();
await new Promise((done) => socket.close(done));

const app = spawn(executable, [], {
  cwd: directory,
  windowsHide: true,
  stdio: ['pipe', 'inherit', 'inherit'],
  env: {
    ...process.env,
    BIR200_TEST_ALB: fixture,
    BIR200_TEST_CDP_PORT: String(port),
    BIR200_TEST_DELAY_PICKER: campaign === '--keyboard' ? '1' : '',
    BIR200_TEST_WEBVIEW_PROFILE: join(directory, 'webview'),
    BIR200_TEST_USB_IR_READS: usbIRs ? usbTrace : '',
    BIR200_TEST_USB_EXPORT: usbIRs ? usbExport : '',
  },
});
const appExited = once(app, 'exit');
app.stdin.on('error', () => {});

async function waitForApp() {
  for (let attempt = 0; attempt < 100; attempt++) {
    try {
      const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
      const target = targets.find((entry) => entry.url.startsWith('http://wails.localhost/'));
      if (target) {
        return target.url;
      }
    } catch {}
    assert.equal(app.exitCode, null, 'Wails exited while starting');
    await delay(100);
  }
  throw new Error('Wails did not expose the WebView2 test page');
}

let clipboardBrowser;
async function isolateClipboard() {
  clipboardBrowser = await chromium.connectOverCDP(`http://127.0.0.1:${port}`);
  const [page] = clipboardBrowser.contexts()[0].pages();
  let text = '';
  await page.route('**/wails/runtime', async (route) => {
    const request = route.request();
    const call = request.method() === 'POST' ? request.postDataJSON() : null;
    if (call?.object !== 1) {
      await route.fallback();
    } else if (call.method === 0) {
      text = call.args.text;
      if (usbIRs) {
        const kind = text.startsWith('BIR-200 Patch with User IRs:')
          ? 'bundle'
          : text.startsWith('BIR-200 Patch:')
            ? 'settings'
            : 'unknown';
        appendFileSync(usbTrace, `clipboard:${kind}\n`);
      }
      await route.fulfill({ body: '' });
    } else {
      await route.fulfill({ body: text });
    }
  });
}

let container;
let control;
function campaignArgs(work, debuggerURL, url) {
  return [
    'browser',
    'test-external',
    '--remote-debugger',
    debuggerURL,
    '--chrome-grant-permissions=',
    '--instrument-javascript=',
    ...(replay
      ? ['--reproduce', `${work}/replay.trace`]
      : [
          '--time-limit',
          profile || campaign === '--patch-menu' ? '60s' : campaign ? '35s' : '90s',
          '--exit-on-violation',
        ]),
    '--output-path',
    `${work}/bombadil.trace`,
    url,
    `${work}/specs/${specification}`,
  ];
}

function startWSLTester(url) {
  const wsl = ['--distribution', wslDistro, '--exec'];
  const work = run('wsl.exe', [...wsl, 'wslpath', '-a', directory], true);
  return spawn(
    'wsl.exe',
    [
      ...wsl,
      'env',
      `SSL_CERT_FILE=${work}/ca-bundle.crt`,
      'RUST_LOG=info',
      `${work}/bombadil`,
      ...campaignArgs(work, `http://127.0.0.1:${port}`, url),
    ],
    { stdio: 'inherit' }
  );
}

async function startDockerTester(url) {
  container = run(
    'docker',
    [
      'run',
      '-d',
      '--rm',
      '-p',
      '127.0.0.1::9490',
      '--mount',
      `type=bind,source=${directory},target=/work`,
      'node:24-trixie-slim',
      'node',
      '/work/relay.mjs',
    ],
    true
  );
  const address = run('docker', ['port', container, '9490/tcp'], true);
  const relayPort = Number(address.split(':').at(-1));
  await delay(700);
  control = createConnection(relayPort, '127.0.0.1');
  await once(control, 'connect');
  control.on('error', () => control.destroy());
  control.write('CONTROL\n');
  createInterface({ input: control }).on('line', (id) => {
    const relay = createConnection(relayPort, '127.0.0.1');
    const debuggerSocket = createConnection(port, '127.0.0.1');
    relay.on('error', () => debuggerSocket.destroy());
    debuggerSocket.on('error', () => relay.destroy());
    relay.on('close', () => debuggerSocket.destroy());
    debuggerSocket.on('close', () => relay.destroy());
    relay.on('connect', () => {
      relay.write(`${id}\n`);
      relay.pipe(debuggerSocket).pipe(relay);
    });
  });
  await delay(250);
  return spawn(
    'docker',
    [
      'exec',
      '-e',
      'SSL_CERT_FILE=/work/ca-bundle.crt',
      '-e',
      'RUST_LOG=info',
      container,
      '/work/bombadil',
      ...campaignArgs('/work', 'http://127.0.0.1:9491', url),
    ],
    { stdio: 'inherit' }
  );
}

try {
  const url = await waitForApp();
  if (prepareIRFixture) {
    await isolateClipboard();
  }
  const tester = wslDistro ? startWSLTester(url) : await startDockerTester(url);
  const [status] = await once(tester, 'exit');
  assert.equal(status, 0, 'Bombadil exit status');
  if (mixed) {
    checkMixedALB(false);
  } else {
    assert(
      readFileSync(fixture).equals(baseline),
      'The reversible campaign changed the disposable ALB'
    );
    process.stdout.write('Disposable ALB is byte-for-byte unchanged.\n');
    if (usbIRs) {
      const reads = readFileSync(usbTrace, 'utf8').trim().split(/\r?\n/);
      assert.deepEqual(reads, [
        'catalog',
        'clipboard:settings',
        'ir:7',
        'clipboard:bundle',
        'all-irs',
        'backup',
      ]);
      assert(
        readFileSync(usbExport).equals(baseline),
        'USB export must contain the complete stored backup'
      );
      process.stdout.write('USB catalog, deferred slot read, and complete export verified.\n');
    }
  }
} finally {
  control?.destroy();
  try {
    if (container) {
      run('docker', ['stop', '--timeout', '1', container], true);
    }
  } finally {
    if (app.exitCode === null) {
      app.stdin.end('q');
      await Promise.race([appExited, delay(3500)]);
      if (app.exitCode === null) {
        app.kill();
      }
      await appExited;
    }
    await clipboardBrowser?.close();
  }
}
