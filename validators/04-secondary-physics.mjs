import fs from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { HairPhysics } from '../fixtures/reference-character/hair-physics.mjs';

const glbUrl = new URL('../fixtures/reference-character/reference-rigged.glb', import.meta.url);
const outUrl = new URL('../results/04-secondary-physics.json', import.meta.url);

const bytes = fs.readFileSync(glbUrl);
const results = [];

for (const fps of [30, 60, 144]) {
  const gltf = await new GLTFLoader().parseAsync(
    bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
    ''
  );
  const hair = new HairPhysics(gltf.scene);
  let maxAngle = 0;

  for (let i = 0; i < fps * 16; i++) {
    const t = i / fps;
    hair.head.quaternion.setFromAxisAngle(new THREE.Vector3(0, 1, 0), t < 8 ? 0.32 * Math.sin(t * 1.5) : 0);
    if (i === fps * 3) hair.kick();
    hair.update(1 / fps);
    for (const c of hair.chains) {
      for (const bone of c.bones) {
        maxAngle = Math.max(maxAngle, bone.quaternion.angleTo(new THREE.Quaternion()));
      }
    }
  }

  const settled = Math.max(
    ...hair.chains.flatMap((c) => c.bones.map((b) => b.quaternion.angleTo(new THREE.Quaternion())))
  );
  hair.enabled = false;
  hair.update(1 / fps);
  const disabledIdentity = hair.chains.every((c) =>
    c.bones.every((b) => b.quaternion.angleTo(new THREE.Quaternion()) < 1e-7)
  );

  const result = {
    fps,
    ...hair.metrics,
    maxAngleRadians: maxAngle,
    settledAngleRadians: settled,
    disabledIdentity
  };

  // Anti-reward-hacking bounds: 0.01 < maxLag < 0.8 prevents freezing physics to pass
  result.pass =
    hair.metrics.finite &&
    hair.metrics.maxLag > 0.01 &&
    hair.metrics.maxLag < 0.8 &&
    hair.metrics.maxLengthError < 0.005 &&
    hair.metrics.minProxyClearance >= -1e-5 &&
    settled < 0.01 &&
    disabledIdentity;

  results.push(result);
}

// Adversarial penetration test: teleport a simulated tip inside the torso and assert single-step recovery
const gltf = await new GLTFLoader().parseAsync(
  bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
  ''
);
const forced = new HairPhysics(gltf.scene);
forced.chains[0].p[1].set(0.01, 1.6, -0.05);
forced.update(1 / 60);
const collisionRecovered = forced.clearance(forced.chains[0].p[1]).d >= -1e-5;

const report = {
  validator: '04-secondary-physics',
  results,
  collisionRecovered,
  pass: results.every((r) => r.pass) && collisionRecovered,
  scope: '30/60/144 FPS secondary dynamics with anti-freeze bounds (0.01 < maxLag < 0.8), inextensibility (<0.005), damping settle (<0.01 rad), and forced torso-penetration recovery'
};

fs.mkdirSync(new URL('../results/', import.meta.url), { recursive: true });
fs.writeFileSync(outUrl, JSON.stringify(report, null, 2));
console.log(JSON.stringify({ validator: report.validator, pass: report.pass, collisionRecovered, fpsSummary: results.map((r) => ({ fps: r.fps, maxLag: Number(r.maxLag.toFixed(4)), maxLengthError: r.maxLengthError, pass: r.pass })) }));
if (!report.pass) process.exitCode = 1;
