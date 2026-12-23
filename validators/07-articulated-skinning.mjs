import fs from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { HairPhysics } from '../fixtures/reference-character/hair-physics.mjs';

const glbUrl = new URL('../fixtures/reference-character/reference-rigged.glb', import.meta.url);
const outUrl = new URL('../results/07-articulated-skinning.json', import.meta.url);

const bytes = fs.readFileSync(glbUrl);
const results = [];

for (const fps of [30, 60, 144]) {
  const { scene: rig } = await new GLTFLoader().parseAsync(
    bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
    ''
  );
  const hp = new HairPhysics(rig);
  const max = hp.chains.map(() => 0);
  let rootError = 0;
  let finite = true;

  const influenced = new Set();
  rig.traverse((m) => {
    if (m.isSkinnedMesh) {
      for (let i = 0; i < m.geometry.attributes.skinWeight.count; i++) {
        for (let j = 0; j < 4; j++) {
          if (m.geometry.attributes.skinWeight.getComponent(i, j) > 1e-5) {
            influenced.add(m.skeleton.bones[m.geometry.attributes.skinIndex.getComponent(i, j)].name);
          }
        }
      }
    }
  });

  for (let i = 0; i < fps * 12; i++) {
    const t = i / fps;
    const active = t < 5;
    rig.rotation.y = active ? 0.6 * Math.sin(t * 2) : 0;
    rig.position.y = active ? 0.04 * Math.sin(t * 10) : 0;
    hp.head.rotation.y = active ? 0.2 * Math.sin(t * 3) : 0;

    for (const [side, sign] of [['L', 1], ['R', -1]]) {
      rig.getObjectByName('upper_arm' + side).rotation.z = -sign * 0.78;
      rig.getObjectByName('upper_arm' + side).rotation.x = active ? sign * 0.35 * Math.sin(t * 10) : 0;
      rig.getObjectByName('forearm' + side).rotation.y = active ? -sign * 0.3 * Math.sin(t * 7) : 0;
      rig.getObjectByName('thigh' + side).rotation.x = active ? sign * 0.45 * Math.sin(t * 10) : 0;
      rig.getObjectByName('shin' + side).rotation.x = active ? 0.5 * Math.max(0, sign * Math.sin(t * 10)) : 0;
    }

    if (i === fps) hp.kick();
    hp.update(1 / fps);

    hp.chains.forEach((c, k) => {
      max[k] = Math.max(max[k], ...c.bones.map((b) => b.quaternion.angleTo(new THREE.Quaternion())));
      rootError = Math.max(
        rootError,
        c.bones[0].getWorldPosition(new THREE.Vector3()).distanceTo(c.local[0].clone().applyMatrix4(c.anchor.matrixWorld))
      );
      finite &&= c.bones.every((b) => b.quaternion.toArray().every(Number.isFinite));
    });
  }

  const chains = hp.chains.map((c, k) => ({
    bones: c.bones.map((b) => b.name),
    max: max[k],
    settled: Math.max(...c.bones.map((b) => b.quaternion.angleTo(new THREE.Quaternion()))),
    weighted: c.bones.every((b) => influenced.has(b.name))
  }));

  rig.position.x = 5;
  hp.update(1 / fps);
  const teleport = hp.chains.every((c) => c.bones.every((b) => b.quaternion.angleTo(new THREE.Quaternion()) < 1e-7));

  const pass =
    finite &&
    rootError < 1e-6 &&
    teleport &&
    chains.every((c) => c.weighted && c.max > 0.001 && c.max < 0.3 && c.settled < 0.01);

  results.push({ fps, chains, rootError, finite, teleport, pass });
}

const report = {
  validator: '07-articulated-skinning',
  pass: results.every((r) => r.pass),
  results,
  scope: '30/60/144 FPS full-body articulated gait verifying nonzero skin weights on all spring bones, fixed anchors (<1e-6), settling, and teleport reset'
};

fs.mkdirSync(new URL('../results/', import.meta.url), { recursive: true });
fs.writeFileSync(outUrl, JSON.stringify(report, null, 2));
console.log(JSON.stringify({ validator: report.validator, pass: report.pass, fpsSummary: results.map((r) => ({ fps: r.fps, rootError: r.rootError, teleport: r.teleport, pass: r.pass })) }));
if (!report.pass) process.exitCode = 1;
