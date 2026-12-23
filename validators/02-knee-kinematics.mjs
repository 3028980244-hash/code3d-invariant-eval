import fs from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const glbUrl = new URL('../fixtures/reference-character/reference-rigged.glb', import.meta.url);
const outUrl = new URL('../results/02-knee-kinematics.json', import.meta.url);

const bytes = fs.readFileSync(glbUrl);
const { scene: rig, animations } = await new GLTFLoader().parseAsync(
  bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
  ''
);

let samples = 0;
let forwardBends = 0;
const mixer = new THREE.AnimationMixer(rig);
mixer.clipAction(animations.find((c) => c.name === 'Rig_Test')).play();

function checkPose() {
  rig.updateMatrixWorld(true);
  for (const side of ['L', 'R']) {
    const thigh = rig.getObjectByName('thigh' + side);
    const shin = rig.getObjectByName('shin' + side);
    const foot = rig.getObjectByName('foot' + side);
    const invThigh = thigh.matrixWorld.clone().invert();
    const knee = shin.getWorldPosition(new THREE.Vector3()).applyMatrix4(invThigh);
    const ankle = foot.getWorldPosition(new THREE.Vector3()).applyMatrix4(invThigh);
    if (ankle.z > knee.z + 1e-6) forwardBends++;
    samples++;
  }
}

for (let i = 0; i <= 120; i++) {
  mixer.setTime(i / 60);
  checkPose();
}

mixer.stopAllAction();
for (let i = 0; i <= 120; i++) {
  for (const [side, sign] of [['L', 1], ['R', -1]]) {
    rig.getObjectByName('thigh' + side).rotation.x = sign * 0.45 * Math.sin((i / 60) * 10);
    rig.getObjectByName('shin' + side).rotation.x = 0.5 * Math.max(0, sign * Math.sin((i / 60) * 10));
  }
  checkPose();
}

const report = {
  validator: '02-knee-kinematics',
  samples,
  toleranceModelUnits: 1e-6,
  forwardBends,
  pass: forwardBends === 0,
  scope: 'Thigh-local knee hinge invariant (ankle.z <= knee.z + 1e-6) across Rig_Test clip and synthetic gait sweep'
};

fs.mkdirSync(new URL('../results/', import.meta.url), { recursive: true });
fs.writeFileSync(outUrl, JSON.stringify(report, null, 2));
console.log(JSON.stringify(report));
if (!report.pass) process.exitCode = 1;
