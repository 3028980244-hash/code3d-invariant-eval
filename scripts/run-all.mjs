import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const validators = [
  'validators/01-head-closure.mjs',
  'validators/02-knee-kinematics.mjs',
  'validators/03-expressions-immutability.mjs',
  'validators/04-secondary-physics.mjs',
  'validators/05-drop-impact.mjs',
  'validators/06-chain-settling.mjs',
  'validators/07-articulated-skinning.mjs'
];

const suiteStart = performance.now();
const runs = [];
let allPassed = true;

console.log('=== code3d-invariant-eval :: Running 7 deterministic 3D validators ===\n');

for (const relPath of validators) {
  const fullPath = path.join(root, relPath);
  const t0 = performance.now();
  try {
    const stdout = execFileSync(process.execPath, [fullPath], {
      cwd: root,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe']
    }).trim();
    const durationMs = Math.round(performance.now() - t0);
    runs.push({ validator: relPath, pass: true, durationMs, output: stdout });
    console.log(`[PASS] ${relPath} (${durationMs} ms)`);
  } catch (err) {
    allPassed = false;
    const durationMs = Math.round(performance.now() - t0);
    const stderr = (err.stderr || err.message || '').toString().trim();
    runs.push({ validator: relPath, pass: false, durationMs, error: stderr });
    console.error(`[FAIL] ${relPath} (${durationMs} ms)\n${stderr}`);
  }
}

const totalMs = Math.round(performance.now() - suiteStart);
const summary = {
  suite: 'code3d-invariant-eval',
  timestamp: new Date().toISOString(),
  nodeVersion: process.version,
  passedCount: runs.filter((r) => r.pass).length,
  totalCount: runs.length,
  allPassed,
  totalDurationMs: totalMs,
  runs
};

fs.mkdirSync(path.join(root, 'results'), { recursive: true });
fs.writeFileSync(path.join(root, 'results', 'latest-summary.json'), JSON.stringify(summary, null, 2));

console.log(`\n=== Summary: ${summary.passedCount}/${summary.totalCount} passed in ${(totalMs / 1000).toFixed(2)}s ===`);
if (!allPassed) process.exitCode = 1;
