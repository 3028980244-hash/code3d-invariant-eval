/**
 * Sanitized Headless Chrome DevTools Protocol (CDP) Combat & Visual Regression Harness.
 *
 * Connects to a local headless Chrome/Chromium instance with --remote-debugging-port=9237,
 * loads a target local HTML 3D combat build, injects deterministic scripted input combos,
 * asserts exact HP/stamina state transitions, traps runtime/console/network errors,
 * and captures PNG keyframes for multimodal failure analysis.
 *
 * Usage:
 *   1. Launch headless Chrome:
 *      chrome --headless=new --remote-debugging-port=9237 --no-sandbox about:blank
 *   2. Run against a local HTML build:
 *      node cdp/cdp-combat-runner.mjs --target /path/to/voxel-duel.html --out results/cdp
 */
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

function parseArgs(argv) {
  const args = { port: 9237, target: '', out: 'results/cdp', width: 1152, height: 750 };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--port' && argv[i + 1]) args.port = Number(argv[++i]);
    else if (argv[i] === '--target' && argv[i + 1]) args.target = argv[++i];
    else if (argv[i] === '--out' && argv[i + 1]) args.out = argv[++i];
  }
  return args;
}

const args = parseArgs(process.argv.slice(2));
if (!args.target) {
  console.error('Usage: node cdp/cdp-combat-runner.mjs --target <local-game.html> [--port 9237] [--out results/cdp]');
  process.exit(2);
}

await mkdir(args.out, { recursive: true });
const tabs = await (await fetch(`http://127.0.0.1:${args.port}/json/list`)).json();
const tab = tabs.find((x) => x.type === 'page');
if (!tab) throw new Error(`No inspectable page tab found on CDP port ${args.port}`);

const ws = new WebSocket(tab.webSocketDebuggerUrl);
await new Promise((resolve, reject) => {
  ws.addEventListener('open', resolve, { once: true });
  ws.addEventListener('error', reject, { once: true });
});

const pending = new Map();
const errors = [];
const externalRequests = [];
let nextId = 0;

ws.addEventListener('message', (event) => {
  const msg = JSON.parse(event.data);
  if (msg.id) {
    const waiter = pending.get(msg.id);
    pending.delete(msg.id);
    if (msg.error) waiter?.reject(msg.error);
    else waiter?.resolve(msg.result);
  }
  if (msg.method === 'Runtime.exceptionThrown') {
    errors.push(msg.params.exceptionDetails.exception?.description || msg.params.exceptionDetails.text);
  }
  if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
    errors.push(msg.params.args.map((x) => x.description || x.value).join(' '));
  }
  if (msg.method === 'Network.requestWillBeSent' && msg.params.request.url.startsWith('http')) {
    externalRequests.push(msg.params.request.url);
  }
});

const send = (method, params = {}) =>
  new Promise((resolve, reject) => {
    const id = ++nextId;
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });

const js = async (expression) => {
  const { result, exceptionDetails } = await send('Runtime.evaluate', { expression, returnByValue: true });
  if (exceptionDetails) throw new Error(exceptionDetails.exception?.description || exceptionDetails.text);
  return result.value;
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const wait = async (expr, timeout = 10000) => {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    if (await js(expr)) return;
    await sleep(90);
  }
  throw new Error(`Timed out waiting for: ${expr} | errors=${errors.join(' ; ')}`);
};

const click = (selector) => js(`document.querySelector(${JSON.stringify(selector)}).click()`);
const screenshot = async (name) => {
  const { data } = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
  await writeFile(path.join(args.out, `${name}.png`), Buffer.from(data, 'base64'));
};
const dispatchKey = async (code, type) => {
  const key = code.startsWith('Key') ? code.at(-1).toLowerCase() : code;
  await send('Input.dispatchKeyEvent', { type, code, key });
};
const tap = async (code, ms = 70) => {
  await dispatchKey(code, 'keyDown');
  await sleep(ms);
  await dispatchKey(code, 'keyUp');
};

const hpExpr = (slot) => `Number(document.querySelector("#hud${slot} .vitals").textContent.split(" / ")[0])`;

try {
  await send('Runtime.enable');
  await send('Network.enable');
  await send('Emulation.setDeviceMetricsOverride', {
    width: args.width,
    height: args.height,
    deviceScaleFactor: 1,
    mobile: false
  });

  const targetUrl = pathToFileURL(path.resolve(args.target)).href;
  await send('Page.navigate', { url: targetUrl });
  await wait('document.querySelector("#start")?.disabled === false', 25000);
  await screenshot('01-menu');

  await click('[data-hero=knight]');
  await click('[data-mode=practice]');
  await click('#start');

  // Assert exact deterministic ultimate hit transition and stamina consumption
  await tap('KeyI');
  await wait(`${hpExpr(1)} === 54`, 10000);
  await screenshot('02-ultimate-hit');

  await tap('KeyL');
  await wait('document.querySelector("#hud0 .energy i").style.transform !== "scaleX(1)"', 5000);
  await screenshot('03-dash-stamina');

  if (errors.length > 0) throw new Error('Runtime/console errors: ' + errors.join(' | '));
  if (externalRequests.length > 0) throw new Error('Unexpected external requests: ' + externalRequests.join(' | '));

  const report = {
    harness: 'cdp-combat-runner',
    target: path.basename(args.target),
    pass: true,
    runtimeErrors: 0,
    externalNetworkRequests: 0,
    capturedFrames: ['01-menu.png', '02-ultimate-hit.png', '03-dash-stamina.png']
  };
  await writeFile(path.join(args.out, 'cdp-report.json'), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report));
} catch (err) {
  await screenshot('failure').catch(() => {});
  console.error('FAIL:', err.message);
  process.exitCode = 1;
} finally {
  ws.close();
}
