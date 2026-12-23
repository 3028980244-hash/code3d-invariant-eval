import fs from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const glbUrl = new URL('../fixtures/reference-character/reference-rigged.glb', import.meta.url);
const outUrl = new URL('../results/01-head-closure.json', import.meta.url);

const bytes = fs.readFileSync(glbUrl);
const { scene: rig } = await new GLTFLoader().parseAsync(
  bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
  ''
);

rig.updateMatrixWorld(true);
const head = rig.getObjectByName('head');
const mesh = rig.getObjectByName('Head');
const inverse = head.matrixWorld.clone().invert();

const poses = [
  [0, 0],
  [0, 45],
  [0, -45],
  [25, 35],
  [-25, -35]
];

const misses = [];
let samples = 0;

for (const [pitch, yaw] of poses) {
  head.rotation.set((pitch * Math.PI) / 180, (yaw * Math.PI) / 180, 0);
  rig.updateMatrixWorld(true);
  mesh.skeleton.update();
  const transform = head.matrixWorld.clone().multiply(inverse);

  for (let x = -4; x <= 4; x++) {
    for (let z = -3; z <= 3; z++) {
      const target = new THREE.Vector3(x * 0.085, 28 * 0.085, z * 0.085).applyMatrix4(transform);
      const origin = new THREE.Vector3(x * 0.085, 28 * 0.085 - 0.05, z * 0.085).applyMatrix4(transform);
      const direction = target.clone().sub(origin).normalize();
      const hits = new THREE.Raycaster(origin, direction, 0, 0.08).intersectObject(mesh, false);
      samples++;
      if (!hits[0] || hits[0].point.distanceTo(target) > 1e-5) {
        misses.push({ pitch, yaw, x, z });
      }
    }
  }
}

const report = {
  validator: '01-head-closure',
  samples,
  toleranceModelUnits: 1e-5,
  missingCount: misses.length,
  missing: misses.slice(0, 12),
  pass: misses.length === 0,
  scope: 'Exported skinned Head underside: 63 neck/collar footprint raycasts x 5 extreme head pitch/yaw poses'
};

fs.mkdirSync(new URL('../results/', import.meta.url), { recursive: true });
fs.writeFileSync(outUrl, JSON.stringify(report, null, 2));
console.log(JSON.stringify(report));
if (!report.pass) process.exitCode = 1;
