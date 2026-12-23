import fs from 'node:fs';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { palette } from '../fixtures/reference-character/model.mjs';
import { attachExpressions, names, blinkTemplates, templates } from '../fixtures/reference-character/expressions.mjs';

const glbUrl = new URL('../fixtures/reference-character/reference-rigged.glb', import.meta.url);
const outUrl = new URL('../results/03-expressions-immutability.json', import.meta.url);

const bytes = fs.readFileSync(glbUrl);
const gltf = await new GLTFLoader().parseAsync(
  bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
  ''
);

const rig = gltf.scene;
const face = rig.getObjectByName('Face');
const original = face.geometry;

const hasColor = (hex) => {
  const target = new THREE.Color(hex);
  const a = original.attributes.color;
  return Array.from({ length: a.count }, (_, i) => i).some(
    (i) =>
      Math.abs(a.getX(i) - target.r) < 1e-6 &&
      Math.abs(a.getY(i) - target.g) < 1e-6 &&
      Math.abs(a.getZ(i) - target.b) < 1e-6
  );
};

for (const hex of [palette.eyeWhite, palette.eyeHighlight]) {
  assert(hasColor(hex), 'Exported GLB missing expected eye color: ' + hex);
}

const digest = (g) =>
  crypto
    .createHash('sha256')
    .update(Buffer.from(g.attributes.position.array.buffer))
    .update(Buffer.from(g.attributes.color.array.buffer))
    .digest('hex');

const before = new Map();
let triangles = 0;
let vertices = 0;
let meshes = 0;
const materials = new Set();

rig.traverse((o) => {
  if (o.isMesh) {
    before.set(o.uuid, { o, hash: digest(o.geometry) });
    triangles += o.geometry.index.count / 3;
    vertices += o.geometry.attributes.position.count;
    meshes++;
    materials.add(o.material);
  }
});

assert.deepEqual(Object.keys(names), ['Normal', 'Angry', 'Closed']);

const api = attachExpressions(rig, palette);
const states = {};
for (const name of Object.keys(names)) {
  api.set(name);
  states[name] = { ...api.stats(), layers: api.state.layers };
  for (const m of api.group.children) {
    assert([...m.geometry.attributes.position.array].every(Number.isFinite));
  }
  const eye = api.group.getObjectByName('ExpressionEyes');
  assert(eye, 'ExpressionEyes mesh must exist');
  for (const key of Object.keys(api.layers)) {
    api.toggle(key, true);
    assert(api.layers[key].visible);
    api.toggle(key, false);
    assert(!api.layers[key].visible);
  }
}

api.set('Angry');
assert(api.layers.redGlow.visible, 'Angry must enable redGlow aura by default');
api.set('Normal');
assert.equal(face.geometry, original);
api.set('Closed');
const expectedSkin = new THREE.Color(palette.skin);
const skinColors = face.geometry.attributes.color;
for (let i = 0; i < skinColors.count; i++) {
  assert(Math.abs(skinColors.getX(i) - expectedSkin.r) < 1e-6);
  assert(Math.abs(skinColors.getY(i) - expectedSkin.g) < 1e-6);
  assert(Math.abs(skinColors.getZ(i) - expectedSkin.b) < 1e-6);
}
api.set('Normal');
assert.deepEqual(blinkTemplates.shut.rows, templates.Closed.rows);

const blinkResults = [];
for (const fps of [30, 60, 144]) {
  api.set('Normal');
  const cached = api.group.children.map((m) => m.geometry.uuid);
  const seen = new Set();
  api.blink();
  for (let i = 0; i < Math.ceil(0.4 * fps); i++) {
    seen.add(api.state.blinkFrame);
    api.update(1 / fps);
  }
  assert(seen.has('half') && seen.has('shut') && seen.has('open'));
  assert.equal(face.geometry, original);
  assert.deepEqual(api.group.children.map((m) => m.geometry.uuid), cached, 'Blink must not allocate geometry');
  blinkResults.push({ fps, pass: true, frames: [...seen], geometryAllocationsDuringBlink: 0 });
}

for (const { o, hash } of before.values()) {
  assert.equal(digest(o.geometry), hash, 'Original geometry/color modified: ' + o.name);
}

const report = {
  validator: '03-expressions-immutability',
  pass: true,
  immutableMeshesVerified: before.size,
  blinkResults,
  sourceSHA256: crypto.createHash('sha256').update(bytes).digest('hex'),
  baseline: {
    triangles,
    vertices,
    meshes,
    materials: materials.size,
    bones: rig.getObjectByName('Face').skeleton.bones.length
  },
  scope: 'SHA-256 vertex position+color immutability on all base meshes plus zero-allocation blink cycling at 30/60/144 FPS'
};

fs.mkdirSync(new URL('../results/', import.meta.url), { recursive: true });
fs.writeFileSync(outUrl, JSON.stringify(report, null, 2));
console.log(JSON.stringify({ validator: report.validator, pass: report.pass, immutableMeshesVerified: report.immutableMeshesVerified, blinkFps: blinkResults.map((b) => b.fps) }));
