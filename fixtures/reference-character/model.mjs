import * as THREE from 'three';
import { CHARACTER_BASELINE } from './character-baseline.mjs';

export const palette = {
  // Mask purple on palette.skin so expressions.mjs blink/face cover blends seamlessly with the upper mask!
  skin: '#423966',
  skinShade: '#2d2647',
  handSkin: '#ecc0aa',
  handSkinShade: '#d5a188',
  eyeWhite: '#f4f6ff',
  eyeHighlight: '#ffffff',
  irisUpper: '#e0e4ff',
  iris: '#f4f6ff',
  irisLower: '#ffffff',
  dark: '#181524',
  mask: '#423966',
  maskLight: '#564c82',
  maskShade: '#2d2647',
  maskEmblem: '#f5f6ff',
  respBody: '#25232b',
  respRim: '#3e3b47',
  respDark: '#141218',
  horn: '#e6d2ad',
  hornLight: '#f5e8cc',
  hornShade: '#bfa37a',
  hornDeep: '#9c805a',
  hair: '#3e3d47',
  hairLight: '#5a5868',
  hairShade: '#2b2a33',
  hairDeep: '#201f26',
  robe: '#4a3645',
  robeLight: '#60495b',
  robeShade: '#362632',
  robeDeep: '#241922',
  robeInner: '#2a1f28',
  robeTrim: '#574051',
  shoe: '#26242b',
  shoeLight: '#3a3742',
  sole: '#141217',
};

const HOOD_REST_SCALE = 0.01;
const HEAD_JOINT_Y = 2.465 - 0.085;

export function createCharacter() {
  const vox = new Map();
  const s = 0.085;
  const headParts = new Set([
    'Head',
    'Hair',
    'HairSpikes',
    'HairBack_L',
    'HairBack_R',
    'Face',
    'Mask',
    'Horns',
    'HoodUp',
  ]);

  function motionGroup(p) {
    if (p === 'HairSpikes') return 'HairSpikes';
    if (p === 'HoodUp') return 'HoodUp';
    if (headParts.has(p) && !p.startsWith('HairBack_')) return 'head';
    if (p === 'Bodice' || p === 'Collar') return 'chest';
    return p;
  }

  function put(x, y, z, c, p) {
    if (headParts.has(p)) y -= 1;
    vox.set(`${motionGroup(p)}|${x},${y},${z}`, { x, y, z, c, p });
  }

  function box(x0, x1, y0, y1, z0, z1, c, p) {
    const xa = Math.min(x0, x1);
    const xb = Math.max(x0, x1);
    const ya = Math.min(y0, y1);
    const yb = Math.max(y0, y1);
    const za = Math.min(z0, z1);
    const zb = Math.max(z0, z1);
    for (let x = xa; x <= xb; x++) {
      for (let y = ya; y <= yb; y++) {
        for (let z = za; z <= zb; z++) put(x, y, z, c, p);
      }
    }
  }

  // 1. Base chamfered Head block (+Z front): solid y=29..43 for strict neck closure, purple faceplate in front
  for (let x = -8; x <= 8; x++) {
    for (let y = 29; y <= 43; y++) {
      for (let z = -6; z <= 6; z++) {
        if (Math.abs(x) + Math.abs(z) <= 12) {
          let c = 'hairShade';
          if (z >= 4) {
            c = y >= 41 ? 'maskLight' : Math.abs(x) >= 7 ? 'maskShade' : 'mask';
          } else if (z >= 2 && Math.abs(x) <= 6) {
            c = 'maskShade';
          } else if (Math.abs(x) >= 7 && y >= 29 && y <= 32 && z >= -1 && z <= 2) {
            // Subtle exposed jaw/ear skin visible from side view behind the respirator strap
            c = y === 32 ? 'handSkinShade' : 'handSkin';
          }
          put(x, y, z, c, 'Head');
        }
      }
    }
  }

  // 2. White inverted crescent emblem on purple forehead (rows y=38..42 at z=6, cleanly above eyes y=33..34)
  for (const [cx, cy, col] of [
    [-1, 42, 'maskEmblem'], [0, 42, 'maskEmblem'], [1, 42, 'maskEmblem'],
    [-2, 41, 'maskEmblem'], [-1, 41, 'maskEmblem'], [0, 41, 'mask'], [1, 41, 'maskEmblem'], [2, 41, 'maskEmblem'],
    [-3, 40, 'maskEmblem'], [-2, 40, 'maskEmblem'], [2, 40, 'maskEmblem'], [3, 40, 'maskEmblem'],
    [-3, 39, 'maskEmblem'], [3, 39, 'maskEmblem'],
    [-3, 38, 'maskEmblem'], [3, 38, 'maskEmblem'],
  ]) {
    put(cx, cy, 6, col, 'Head');
  }

  // 3. Original chunky 4x3 pure glowing white eyes on Face (y=33..35 ONLY; zero eyebrows/lashes, zero irises/pupils, zero mouth)
  for (const sign of [-1, 1]) {
    const x0 = sign < 0 ? -6 : 3;
    const x1 = sign < 0 ? -3 : 6;
    box(x0, x1, 33, 35, 6, 6, 'eyeWhite', 'Face');
    put(sign * 4, 34, 6, 'eyeHighlight', 'Face');
    put(sign * 5, 34, 6, 'eyeHighlight', 'Face');
  }

  // 4. Lower-face dual-canister black respirator (y=28..32, cleanly below y=33 eyes)
  // Central nose bridge & valve core
  box(-2, 2, 28, 32, 6, 8, 'respBody', 'Mask');
  box(-1, 1, 29, 31, 9, 9, 'respRim', 'Mask');
  put(0, 30, 9, 'respDark', 'Mask');
  put(0, 29, 9, 'respDark', 'Mask');
  put(0, 32, 8, 'respRim', 'Mask');
  // Twin side filter canisters & cheek straps
  for (const sign of [-1, 1]) {
    const x0 = sign > 0 ? 3 : -6;
    const x1 = sign > 0 ? 6 : -3;
    for (let x = x0; x <= x1; x++) {
      for (let y = 28; y <= 31; y++) {
        const edge = (x === x0 || x === x1) && (y === 28 || y === 31);
        if (!edge) {
          box(x, x, y, y, 6, 8, 'respBody', 'Mask');
        }
      }
    }
    const cx = sign > 0 ? 4 : -5;
    box(cx, cx + 1, 29, 30, 8, 9, 'respDark', 'Mask');
    put(sign > 0 ? 3 : -3, 29, 8, 'respRim', 'Mask');
    put(sign > 0 ? 6 : -6, 29, 8, 'respRim', 'Mask');
    put(cx, 31, 8, 'respRim', 'Mask');
    put(cx + 1, 31, 8, 'respRim', 'Mask');
    // Cheek strap wrapping back to temple behind mask (symmetric across -X and +X)
    box(sign > 0 ? 7 : -8, sign > 0 ? 8 : -7, 30, 31, 2, 6, 'respBody', 'Mask');
  }

  // 5. Original v1/v2 chibi dark charcoal hair: skull cap, crown tufts, temple tufts & dynamic nape hair
  // Inner flush band goes to Hair (head); outer/protruding cap & tufts go to HairSpikes (hair_crown) so PutOnHood never clips.
  for (let x = -9; x <= 9; x++) {
    for (let y = 34; y <= 45; y++) {
      for (let z = -8; z <= 5; z++) {
        const corner = Math.abs(x) + Math.abs(z) <= 14;
        const back = z <= -5;
        const side = Math.abs(x) >= 7 && z <= 2;
        const top = y >= 43 && z <= 4;
        if (corner && (back || side || top)) {
          let c = 'hair';
          if (y >= 44) {
            c = 'hairLight';
          } else if (z <= -7) {
            const lockCol = (x >= -6 && x <= -3 && y >= 36) || (x >= 2 && x <= 5 && y >= 35);
            const deepGroove = Math.abs(x) === 1 || Math.abs(x) >= 7;
            c = lockCol ? 'hairLight' : deepGroove ? 'hairShade' : 'hair';
          }
          const part = y >= 44 || Math.abs(x) >= 8 || z <= -7 ? 'HairSpikes' : 'Hair';
          put(x, y, z, c, part);
        }
      }
    }
  }
  // Original modest crown tufts peeking between horns (center + flanking)
  box(-1, 1, 45, 47, -2, 2, 'hair', 'HairSpikes');
  put(0, 48, 0, 'hairLight', 'HairSpikes');
  box(-4, -3, 44, 46, -1, 2, 'hairLight', 'HairSpikes');
  box(3, 4, 44, 46, -1, 2, 'hairLight', 'HairSpikes');
  box(-3, 3, 43, 45, 3, 4, 'hair', 'HairSpikes');
  // Original shaggy temple tufts behind mask edges (symmetric across -X and +X)
  for (const sign of [-1, 1]) {
    box(sign > 0 ? 8 : -9, sign > 0 ? 9 : -8, 33, 39, -5, 1, 'hair', 'HairSpikes');
    put(sign * 10, 36, -3, 'hairLight', 'HairSpikes');
    put(sign * 10, 38, -1, 'hair', 'HairSpikes');
    put(sign * 9, 33, -4, 'hairShade', 'HairSpikes');
  }
  // Original dynamic lower nape hair tufts (HairBack_L/R) above the dropped hood
  for (let x = -8; x <= 8; x++) {
    const spikeDrop = Math.abs(x) % 3 === 0 ? 28 : Math.abs(x) % 2 === 0 ? 29 : 30;
    for (let y = spikeDrop; y <= 33; y++) {
      for (let z = -8; z <= -6; z++) {
        if (Math.abs(x) + Math.abs(z) <= 13) {
          const p = x >= 0 ? 'HairBack_L' : 'HairBack_R';
          const c = y === spikeDrop ? 'hairLight' : (Math.abs(x) % 3 === 0 ? 'hair' : 'hairShade');
          put(x, y, z, c, p);
        }
      }
    }
  }

  // 6. Curved cream/bone ribbed demon horns sweeping out then curling up
  for (const sign of [-1, 1]) {
    const segs = [
      // [absX, y, z, r, ringColor]
      [7, 41, 0, 1, 'hornShade'],
      [8, 41, 0, 1, 'horn'],
      [9, 41, 0, 1, 'hornShade'],
      [10, 41, 0, 1, 'horn'],
      [11, 42, 0, 1, 'hornDeep'],
      [12, 43, 0, 1, 'horn'],
      [12, 44, 1, 1, 'hornShade'],
      [12, 45, 1, 0, 'horn'],
      [12, 46, 2, 0, 'hornLight'],
      [11, 47, 2, 0, 'hornShade'],
      [11, 48, 3, 0, 'hornLight'],
      [10, 48, 3, 0, 'hornLight'],
    ];
    for (const [ax, hy, hz, rad, col] of segs) {
      if (rad === 0) {
        put(sign * ax, hy, hz, col, 'Horns');
        if (hy <= 46) put(sign * (ax + 1), hy, hz, 'horn', 'Horns');
      } else {
        for (let dx = -1; dx <= 1; dx++) {
          for (let dy = -1; dy <= 1; dy++) {
            for (let dz = -1; dz <= 1; dz++) {
              if (Math.abs(dx) + Math.abs(dy) + Math.abs(dz) <= 1) {
                const voxelCol = dy > 0 && col !== 'hornDeep' ? 'hornLight' : dy < 0 ? 'hornShade' : col;
                put(sign * ax + dx, hy + dy, hz + dz, voxelCol, 'Horns');
              }
            }
          }
        }
      }
    }
  }

  // 7. Neck & dark inner robe Bodice / Shorts cavity
  box(-1, 1, 26, 28, -1, 1, 'robeDeep', 'Neck');
  box(-4, 4, 18, 26, -3, 3, 'robeInner', 'Bodice');
  box(-4, 4, 14, 17, -2, 2, 'robeDeep', 'Shorts');

  // 8. Heavy folded cowl Collar & dropped HoodBack
  for (let y = 24; y <= 27; y++) {
    for (let x = -6; x <= 6; x++) {
      for (let z = -4; z <= 4; z++) {
        if (Math.abs(x) <= 3 && Math.abs(z) <= 2) continue;
        // Keep front-upper opening clear below respirator (z>=3, y>=26)
        if (z >= 3 && Math.abs(x) <= 3 && y >= 26) continue;
        if (Math.abs(x) === 6 && Math.abs(z) >= 3) continue;
        const c = y === 27 ? 'robeLight' : z === -4 ? 'robeShade' : 'robe';
        put(x, y, z, c, 'Collar');
      }
    }
  }
  // Dropped folded hood pouch hanging on upper back (y=19..26, z=-8..-4) with crisp diagonal fold rim
  for (let y = 19; y <= 26; y++) {
    const halfW = y >= 22 ? 6 : Math.max(2, 6 - Math.floor((22 - y) * 1.2));
    const backZ = y >= 23 ? -8 : y >= 20 ? -7 : -6;
    for (let x = -halfW; x <= halfW; x++) {
      for (let z = backZ; z <= -4; z++) {
        if (z === backZ || Math.abs(x) === halfW || y === 26 || y === 19) {
          const ridge = (y === 25 && z === -8) || (y === 19) || (Math.abs(x) === halfW && y <= 22);
          const c = ridge ? 'robeLight' : z === -4 || y === 24 ? 'robeDeep' : 'robe';
          put(x, y, z, c, 'HoodBack');
        }
      }
    }
  }

  // 9. Draped Asymmetric Mantle / Shawl-Cape
  // MantleFront: asymmetrical diagonal cowl drape overlapping front chest down to y=15
  for (let y = 15; y <= 25; y++) {
    const xLeft = y >= 21 ? -5 : y >= 18 ? -4 : -2;
    const xRight = y >= 22 ? 5 : y >= 19 ? 4 : y >= 17 ? 2 : 0;
    for (let x = xLeft; x <= xRight; x++) {
      const zOut = y >= 22 ? 5 : 4;
      for (let z = 4; z <= zOut; z++) {
        const fold = (x + y) % 4 === 0;
        const c = fold ? 'robeLight' : y <= 17 ? 'robeShade' : 'robe';
        put(x, y, z, c, 'MantleFront');
      }
    }
  }
  // Shoulder mantle flaps (Mantle_L / Mantle_R) draping gracefully over upper arms without swallowing cuffs
  for (const sign of [-1, 1]) {
    const part = sign > 0 ? 'Mantle_L' : 'Mantle_R';
    for (let y = 17; y <= 24; y++) {
      const outer = y >= 20 ? 7 : 6;
      const inner = 5;
      const zSpan = y >= 20 ? 4 : 3;
      for (let ax = inner; ax <= outer; ax++) {
        for (let z = -zSpan; z <= zSpan; z++) {
          if (ax === outer || y === 17 || Math.abs(z) === zSpan) {
            const c = y === 17 ? 'robeShade' : z > 0 && ax === outer ? 'robeLight' : 'robe';
            put(sign * ax, y, z, c, part);
          }
        }
      }
    }
  }
  // MantleBack: lower back cape tier below dropped hood (y=15..22, z=-6..-5)
  for (let y = 15; y <= 22; y++) {
    const hw = y >= 18 ? 6 : 5;
    for (let x = -hw; x <= hw; x++) {
      for (let z = -6; z <= -5; z++) {
        if (Math.abs(x) <= 2 && y === 15) continue;
        const hem = y === 15 || (Math.abs(x) <= 2 && y === 16);
        const pleat = Math.abs(x) % 3 === 1;
        const c = hem ? 'robeLight' : pleat ? 'robeShade' : 'robe';
        put(x, y, z, c, 'MantleBack');
      }
    }
  }

  // 10. Floor-length Pleated Plum-Brown Robe (y=3..18)
  for (let y = 3; y <= 18; y++) {
    const drop = 18 - y; // 0..15
    const rx = 5 + Math.floor(drop / 7); // 5 -> 7
    const rz = 4 + Math.floor(drop / 7); // 4 -> 6
    for (let x = -rx; x <= rx; x++) {
      for (let z = -rz; z <= rz; z++) {
        const onOuter = Math.abs(x) === rx || Math.abs(z) === rz;
        if (!onOuter) continue;

        if (z === rz && Math.abs(x) <= 1) {
          // Dark center-front recessed inner robe fold
          const c = x === 0 ? 'robeDeep' : 'robeInner';
          put(x, y, z - 1, c, 'RobeFront');
          continue;
        }
        if (z <= -3) {
          const p = x >= 0 ? 'RobeBack_L' : 'RobeBack_R';
          const pleat = Math.abs(x) % 3 === 0 ? 'robeLight' : Math.abs(x) % 3 === 2 ? 'robeShade' : 'robe';
          put(x, y, z, y === 3 ? 'robeShade' : pleat, p);
        } else {
          const p = x >= 0 ? 'Robe_L' : 'Robe_R';
          const pleat =
            y === 3
              ? 'robeShade'
              : z === rz && Math.abs(x) === 2
                ? 'robeLight'
                : (Math.abs(x) + Math.abs(z)) % 3 === 0
                  ? 'robeLight'
                  : 'robe';
          put(x, y, z, pleat, p);
        }
      }
    }
  }

  // 11. HoodUp (solid enclosed plum-brown cowl hiding horns & hair completely; rests shrunk 0.01x inside head core until PutOnHood)
  for (let y = 27; y <= 47; y++) {
    const rx = y >= 46 ? 8 : y >= 44 ? 9 : 10;
    const bz = y >= 44 ? -9 : -8;
    const fz = y >= 44 ? 8 : y >= 42 ? 7 : 6;
    for (let x = -rx; x <= rx; x++) {
      for (let z = bz; z <= fz; z++) {
        // Chamfer outer corners so cowl looks draped rather than boxy
        if (Math.abs(x) === rx && (z === bz || z === fz)) continue;

        const isBack = z <= bz + 1 && Math.abs(x) <= rx - 1;
        const isTop = y >= 45 && z <= 7;
        const isBrowOverhang = y >= 43 && y <= 45 && z >= 5 && Math.abs(x) <= 8;
        const isSideWall = Math.abs(x) >= 8 && z >= bz + 1 && z <= 6;
        const isCheekFrame = Math.abs(x) >= 7 && Math.abs(x) <= 8 && z >= 4 && z <= 7 && y <= 44;
        if (!(isBack || isTop || isBrowOverhang || isSideWall || isCheekFrame)) continue;

        let c = 'robe';
        if (isBrowOverhang && y <= 44 && z >= 6) c = 'robeDeep';
        else if (isCheekFrame && Math.abs(x) === 7 && z >= 5) c = 'robeDeep';
        else if (y >= 46 || (z === fz && (y === 45 || Math.abs(x) === 8))) c = 'robeLight';
        else if (z <= bz || Math.abs(x) === rx) c = 'robeShade';
        put(x, y, z, c, 'HoodUp');
      }
    }
  }
  // Pointed rear hood crest peak on HoodUp
  box(-2, 2, 44, 47, -10, -9, 'robe', 'HoodUp');
  box(-1, 1, 45, 46, -11, -11, 'robeLight', 'HoodUp');

  // Greedy mesh only exposed faces; slice soft hair/cloth along Y so skinning bends smoothly
  const planes = new Map();
  for (const v of vox.values()) {
    for (let axis = 0; axis < 3; axis++) {
      for (const sign of [-1, 1]) {
        const xyz = [v.x, v.y, v.z];
        const nb = [...xyz];
        nb[axis] += sign;
        if (vox.has(`${motionGroup(v.p)}|${nb.join(',')}`)) continue;
        const u = (axis + 1) % 3;
        const w = (axis + 2) % 3;
        const sliceY =
          v.p.startsWith('HairBack_') ||
          v.p.startsWith('HoodBack') ||
          v.p.startsWith('Mantle') ||
          v.p.startsWith('Robe')
            ? Math.floor(v.y / 2)
            : 0;
        const key = [v.p, v.c, axis, sign, xyz[axis] + sign * 0.5, sliceY].join('|');
        if (!planes.has(key)) planes.set(key, new Set());
        planes.get(key).add(`${xyz[u]},${xyz[w]}`);
      }
    }
  }

  const parts = new Map();
  for (const [key, cells] of planes) {
    const [part, color, aa, ss, pp] = key.split('|');
    const axis = +aa;
    const sign = +ss;
    const plane = +pp;
    const u = (axis + 1) % 3;
    const w = (axis + 2) % 3;
    if (!parts.has(part)) parts.set(part, { position: [], normal: [], color: [], index: [] });
    const data = parts.get(part);
    const rgb = new THREE.Color(palette[color]);
    while (cells.size) {
      const [a, b] = cells.values().next().value.split(',').map(Number);
      let width = 1;
      let height = 1;
      while (cells.has(`${a + width},${b}`)) width++;
      outer: while (true) {
        for (let i = 0; i < width; i++) if (!cells.has(`${a + i},${b + height}`)) break outer;
        height++;
      }
      for (let i = 0; i < width; i++) for (let j = 0; j < height; j++) cells.delete(`${a + i},${b + j}`);
      const corners = [
        [a - 0.5, b - 0.5],
        [a + width - 0.5, b - 0.5],
        [a + width - 0.5, b + height - 0.5],
        [a - 0.5, b + height - 0.5],
      ];
      const base = data.position.length / 3;
      for (const [xx, yy] of corners) {
        const p = [0, 0, 0];
        const n = [0, 0, 0];
        p[axis] = plane;
        p[u] = xx;
        p[w] = yy;
        p[1] += 0.5;
        n[axis] = sign;
        data.position.push(...p.map((val) => val * s));
        data.normal.push(...n);
        data.color.push(rgb.r, rgb.g, rgb.b);
      }
      data.index.push(...(sign > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]).map((i) => i + base));
    }
  }

  const root = new THREE.Group();
  root.name = 'savior_Voxel_Static';
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0 });
  for (const [name, d] of parts) {
    const g = new THREE.BufferGeometry();
    for (const attr of ['position', 'normal', 'color']) {
      g.setAttribute(attr, new THREE.Float32BufferAttribute(d[attr], 3));
    }
    if (name === 'HoodUp') {
      // Rest-pose shrink into head core so T-pose / Idle match dropped-hood reference cleanly
      const pos = g.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        pos.setXYZ(
          i,
          pos.getX(i) * HOOD_REST_SCALE,
          HEAD_JOINT_Y + (pos.getY(i) - HEAD_JOINT_Y) * HOOD_REST_SCALE,
          pos.getZ(i) * HOOD_REST_SCALE
        );
      }
    }
    g.setIndex(d.index);
    g.computeBoundingBox();
    const mesh = new THREE.Mesh(g, material);
    mesh.name = name;
    root.add(mesh);
  }

  // Baseline proportions & square-section limbs + wide bell sleeves + shoes
  const {
    detailScale: k,
    shoulderY,
    shoulderX,
    elbowX,
    wristX,
    tipX,
    hipY,
    kneeY,
    ankleY,
    legX,
    thickness,
  } = CHARACTER_BASELINE;

  function prism(name, x0, x1, y0, y1, z0, z1, color, axis = 0, cuts = []) {
    const low = [x0, y0, z0];
    const high = [x1, y1, z1];
    const u = (axis + 1) % 3;
    const v = (axis + 2) % 3;
    const rings = [low[axis], ...cuts.filter((t) => t > low[axis] && t < high[axis]), high[axis]].sort((a, b) => a - b);
    const pos = [];
    const idx = [];
    for (const t of rings) {
      for (const [a, b] of [
        [0, 0],
        [1, 0],
        [1, 1],
        [0, 1],
      ]) {
        const p = [0, 0, 0];
        p[axis] = t;
        p[u] = a ? high[u] : low[u];
        p[v] = b ? high[v] : low[v];
        pos.push(...p);
      }
    }
    idx.push(0, 2, 1, 0, 3, 2);
    const end = (rings.length - 1) * 4;
    idx.push(end, end + 1, end + 2, end, end + 2, end + 3);
    for (let r = 0; r < rings.length - 1; r++) {
      for (let c = 0; c < 4; c++) {
        const a = r * 4 + c;
        const b = r * 4 + ((c + 1) % 4);
        idx.push(a, b, b + 4, a, b + 4, a + 4);
      }
    }
    let g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g = g.toNonIndexed();
    g.computeVertexNormals();
    g.setIndex(Array.from({ length: g.attributes.position.count }, (_, i) => i));
    const rgb = new THREE.Color(palette[color]);
    const colors = [];
    for (let i = 0; i < g.attributes.position.count; i++) colors.push(rgb.r, rgb.g, rgb.b);
    g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    g.computeBoundingBox();
    const mesh = new THREE.Mesh(g, material);
    mesh.name = name;
    root.add(mesh);
  }

  function wideSleeve(side, sign) {
    const xs = [
      shoulderX - CHARACTER_BASELINE.sleeveRootOverlap,
      0.40,
      0.44,
      0.56,
      elbowX - 0.04,
      elbowX,
      elbowX + 0.04,
      wristX - 0.03,
      wristX,
      1.07,
      1.10,
    ];
    const positions = [];
    const indices = [];
    const colors = [];

    function ring(x, inside) {
      const t = (x - xs[0]) / (xs.at(-1) - xs[0]);
      const d = 0.17 + 0.08 * t;
      const lower = 0.17 + 0.14 * t;
      const wall = inside ? 0.035 : 0;
      return [
        [-lower + wall, -d + wall],
        [0.17 - wall, -d + wall],
        [0.17 - wall, d - wall],
        [-lower + wall, d - wall],
      ].map(([y, z]) => [sign * x, shoulderY + y, z]);
    }

    function quad(a, b, c, d, color) {
      const start = positions.length / 3;
      const pts = sign > 0 ? [a, b, c, d] : [d, c, b, a];
      const rgb = new THREE.Color(palette[color]);
      for (const p of pts) {
        positions.push(...p);
        colors.push(rgb.r, rgb.g, rgb.b);
      }
      indices.push(start, start + 1, start + 2, start, start + 2, start + 3);
    }

    for (let idx = 0; idx < xs.length - 1; idx++) {
      const a = ring(xs[idx], false);
      const b = ring(xs[idx + 1], false);
      const ai = ring(xs[idx], true);
      const bi = ring(xs[idx + 1], true);
      const cuff = xs[idx] >= 1.07;
      for (let c = 0; c < 4; c++) {
        const n = (c + 1) % 4;
        const outerCol = cuff ? 'robeShade' : c === 1 ? 'robeLight' : c === 3 ? 'robeShade' : 'robe';
        quad(a[c], a[n], b[n], b[c], outerCol);
        quad(ai[n], ai[c], bi[c], bi[n], 'robeDeep');
      }
    }
    for (const [x, flip] of [
      [xs[0], true],
      [xs.at(-1), false],
    ]) {
      const a = ring(x, false);
      const b = ring(x, true);
      for (let c = 0; c < 4; c++) {
        const n = (c + 1) % 4;
        if (flip) quad(a[n], a[c], b[c], b[n], 'robeShade');
        else quad(a[c], a[n], b[n], b[c], 'robeShade');
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    g.setIndex(indices);
    g.computeVertexNormals();
    g.computeBoundingBox();
    const mesh = new THREE.Mesh(g, material);
    mesh.name = 'Sleeve_' + side;
    root.add(mesh);
  }

  for (const sign of [-1, 1]) {
    const side = sign > 0 ? 'L' : 'R';
    const span = (a, b) => (sign > 0 ? [a, b] : [-b, -a]);
    const h = thickness / 2;
    prism(
      'Arm_' + side,
      ...span(shoulderX, tipX),
      shoulderY - h,
      shoulderY + h,
      -h,
      h,
      'handSkin',
      0,
      [shoulderX + 0.1, elbowX - 0.04, elbowX, elbowX + 0.04, wristX].map((x) => sign * x)
    );
    wideSleeve(side, sign);

    const cx = sign * legX;
    prism('Leg_' + side, cx - h, cx + h, ankleY, hipY, -h, h, 'robeDeep', 1, [kneeY - 0.04, kneeY, kneeY + 0.04]);
    prism('Shoe_' + side, cx - 0.15 * k, cx + 0.15 * k, 0.045 * k, 0.22 * k, -0.15 * k, 0.26 * k, 'shoe');
    prism('Sole_' + side, cx - 0.15 * k, cx + 0.15 * k, 0, 0.045 * k, -0.15 * k, 0.26 * k, 'sole');
    prism('ShoeToe_' + side, cx - 0.14 * k, cx + 0.14 * k, 0.14 * k, 0.18 * k, 0.12 * k, 0.265 * k, 'shoeLight');
  }

  material.flatShading = true;
  root.userData = {
    reference: 'design/reference.jpg (救世主 / The Savior 3-view sheet)',
    styleBaseline: CHARACTER_BASELINE.id,
    style: 'stepped voxel chibi',
    pose: 'T-pose authored geometry',
    static: true,
    wings: false,
    voxelSize: s,
    voxelCount: vox.size,
    headRefinement: { headOffsetY: -s, neckWidth: 3 * s, neckJointY: 2.26, headJointY: 2.465 - s },
    limbReference: {
      source: CHARACTER_BASELINE.id,
      detailScale: k,
      shoulderX,
      shoulderY,
      elbowX,
      wristX,
      tipX,
      hipY,
      kneeY,
      ankleY,
      legX,
      thickness,
    },
    triangles: root.children.reduce((n, m) => n + m.geometry.index.count / 3, 0),
  };

  return root;
}
