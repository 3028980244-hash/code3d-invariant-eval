import fs from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { HairPhysics } from '../fixtures/reference-character/hair-physics.mjs';
import { palette } from '../fixtures/reference-character/model.mjs';

const glbUrl = new URL('../fixtures/reference-character/reference-rigged.glb', import.meta.url);
const outUrl = new URL('../results/06-chain-settling.json', import.meta.url);

const bytes = fs.readFileSync(glbUrl);
const { scene: rig, animations } = await new GLTFLoader().parseAsync(
  bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
  ''
);

const hp = new HairPhysics(rig);
const mixer = new THREE.AnimationMixer(rig);
mixer.clipAction(animations.find((c) => c.name === 'Idle')).play();

const max = hp.chains.map(() => 0);
let finite = true;

for (let i = 0; i < 960; i++) {
  const t = i / 60;
  mixer.update(1 / 60);
  rig.rotation.y = t < 6 ? 0.6 * Math.sin(t * 2) : 0;
  rig.position.y = t < 6 ? 0.04 * Math.sin(t * 10) : 0;
  if (i === 60) hp.kick();
  hp.update(1 / 60);
  hp.chains.forEach((c, k) => {
    max[k] = Math.max(max[k], ...c.bones.map((b) => b.quaternion.angleTo(new THREE.Quaternion())));
    finite &&= c.bones.every((b) => b.quaternion.toArray().every(Number.isFinite));
  });
}

mixer.stopAllAction();
rig.rotation.set(0, 0, 0);
for (let i = 0; i < 600; i++) hp.update(1 / 60);
const rest = hp.chains.map((c) => Math.max(...c.bones.map((b) => b.quaternion.angleTo(new THREE.Quaternion()))));

hp.enabled = false;
hp.update(1 / 60);
const off = hp.chains.every((c) => c.bones.every((b) => b.quaternion.angleTo(new THREE.Quaternion()) < 1e-7));
hp.enabled = true;
hp.update(1);
const reset = hp.chains.every((c) => c.bones.every((b) => b.quaternion.angleTo(new THREE.Quaternion()) < 1e-7));

const face = rig.getObjectByName('Face').geometry.attributes.color;
const expected = new THREE.Color(palette.eyeHighlight);
let highlights = 0;
for (let i = 0; i < face.count; i++) {
  if (
    Math.abs(face.getX(i) - expected.r) < 1e-6 &&
    Math.abs(face.getY(i) - expected.g) < 1e-6 &&
    Math.abs(face.getZ(i) - expected.b) < 1e-6
  ) {
    highlights++;
  }
}

const report = {
  validator: '06-chain-settling',
  chainCount: hp.chains.length,
  chains: hp.chains.map((c, i) => ({
    bones: c.bones.map((b) => b.name),
    maxAngle: max[i],
    settledAngle: rest[i],
    pass: max[i] > 0.001 && max[i] < 0.5 && rest[i] < 0.01
  })),
  finite,
  off,
  reset,
  whiteHighlightVertices: highlights,
  pass: finite && off && reset && highlights > 0 && max.every((v) => v > 0.001 && v < 0.5) && rest.every((v) => v < 0.01),
  scope: '14 spring chains under body turn/bounce/impulse, strict rest settling, disable and long-pause reset, exported eye highlights'
};

fs.mkdirSync(new URL('../results/', import.meta.url), { recursive: true });
fs.writeFileSync(outUrl, JSON.stringify(report, null, 2));
console.log(JSON.stringify({ validator: report.validator, chainCount: report.chainCount, whiteHighlightVertices: report.whiteHighlightVertices, pass: report.pass }));
if (!report.pass) process.exitCode = 1;
