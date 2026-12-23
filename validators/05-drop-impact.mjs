import fs from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { HairPhysics } from '../fixtures/reference-character/hair-physics.mjs';
import { DropMotion } from '../fixtures/reference-character/drop-demo.mjs';

const glbUrl = new URL('../fixtures/reference-character/reference-rigged.glb', import.meta.url);
const outUrl = new URL('../results/05-drop-impact.json', import.meta.url);

const bytes = fs.readFileSync(glbUrl);
const results = [];

for (const fps of [30, 60, 144]) {
  for (const height of [3, 6, 10]) {
    for (const jump of [false, true]) {
      const { scene: rig, animations } = await new GLTFLoader().parseAsync(
        bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
        ''
      );
      const mixer = new THREE.AnimationMixer(rig);
      mixer.clipAction(animations.find((c) => c.name === 'Idle')).play();
      mixer.update(0);

      const hp = new HairPhysics(rig);
      const drop = new DropMotion(rig, hp);
      const bones = [...hp.chains.flatMap((c) => c.bones), ...hp.tail.bones];
      drop.start(height, jump);

      let acc = 0;
      let maxStep = 0;
      let maxAngle = 0;
      let finite = true;
      const prev = bones.map((b) => b.quaternion.clone());
      let rootError = 0;
      let minClearance = Infinity;
      const maxima = bones.map(() => 0);

      for (let frame = 0; frame < fps * 9; frame++) {
        acc += 1 / fps;
        while (acc >= 1 / 120) {
          acc -= 1 / 120;
          mixer.update(1 / 120);
          drop.update(1 / 120);
          hp.update(1 / 120);
          bones.forEach((b, i) => {
            const delta = b.quaternion.angleTo(prev[i]);
            maxStep = Math.max(maxStep, delta);
            maxima[i] = Math.max(maxima[i], delta);
            maxAngle = Math.max(maxAngle, b.quaternion.angleTo(new THREE.Quaternion()));
            finite &&= b.quaternion.toArray().every(Number.isFinite);
            prev[i].copy(b.quaternion);
          });
          for (const c of hp.chains) {
            rootError = Math.max(
              rootError,
              c.bones[0].getWorldPosition(new THREE.Vector3()).distanceTo(c.local[0].clone().applyMatrix4(c.anchor.matrixWorld))
            );
          }
          minClearance = Math.min(minClearance, hp.tail.clearance());
        }
      }

      const residual = Math.max(
        ...hp.chains.flatMap((c) => c.bones.map((b) => b.quaternion.angleTo(new THREE.Quaternion())))
      );
      drop.stop();
      const stopGround = rig.position.y === 0;

      results.push({
        fps,
        height,
        jump,
        maxStepRadians: maxStep,
        largestStepBone: bones[maxima.indexOf(Math.max(...maxima))].name,
        maxAngle,
        finite,
        rootError,
        minTailClearance: minClearance,
        residual,
        stopGround,
        pass: finite && rootError < 1e-6 && minClearance >= -1e-5 && residual < 0.03 && maxStep < 0.12 && stopGround
      });
    }
  }
}

const report = {
  validator: '05-drop-impact',
  scenarios: results.length,
  pass: results.every((r) => r.pass),
  results,
  scope: '18 drop/jump impact scenarios (3 heights x drop/jump x 30/60/144 FPS at 1/120s fixed substepping)'
};

fs.mkdirSync(new URL('../results/', import.meta.url), { recursive: true });
fs.writeFileSync(outUrl, JSON.stringify(report, null, 2));
console.log(JSON.stringify({ validator: report.validator, scenarios: report.scenarios, passed: results.filter((r) => r.pass).length, pass: report.pass }));
if (!report.pass) process.exitCode = 1;
