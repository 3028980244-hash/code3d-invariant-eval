import * as THREE from 'three';

export const names = { Normal: '普通', Angry: '生气 · 眼冒红光', Closed: '闭眼' };
export const defaults = { Normal: [], Angry: ['redGlow'], Closed: [] };
export const layerNames = { redGlow: '红光溢散' };

// Pure glowing 4x3 chibi eyes at rows y=35..33; zero eyebrows, zero irises/pupils, zero mouth.
const normal = [['WWWW', 'WHHW', 'WWWW'], ['WWWW', 'WHHW', 'WWWW']];

export const blinkTemplates = {
  half: { rows: [['....', 'WWWW', '....'], ['....', 'WWWW', '....']], y: 35, step: 1 },
  shut: { rows: [['....', 'DDDD', '....'], ['....', 'DDDD', '....']], y: 35, step: 1 },
};

export const templates = {
  Normal: { rows: normal, y: 35, step: 1 },
  Angry: { rows: [['RRRR', 'RrrR', 'RRRR'], ['RRRR', 'RrrR', 'RRRR']], y: 35, step: 1 },
  Closed: { rows: [['....', 'DDDD', '....'], ['....', 'DDDD', '....']], y: 35, step: 1 },
};

export function irisPalette(hex) {
  if (!/^#[0-9a-f]{6}$/i.test(hex)) throw Error('Expected #rrggbb');
  const v = hex.slice(1).match(/../g).map((x) => parseInt(x, 16));
  const shade = (d) =>
    '#' + v.map((x, i) => Math.max(0, Math.min(255, x + d[i])).toString(16).padStart(2, '0')).join('');
  return { U: shade([-13, -12, -12]), I: hex, L: shade([10, 10, 9]) };
}

export function attachExpressions(rig, characterPalette = {}, layout = {}) {
  const face = rig.getObjectByName('Face');
  const head = rig.getObjectByName('head');
  if (!face || !head) throw Error('Savior Face/head contract missing');
  rig.updateMatrixWorld(true);

  const original = face.geometry;
  const skin = original.clone();
  const colors = skin.attributes.color;
  const skinColor = new THREE.Color(characterPalette.skin ?? '#423966');
  for (let i = 0; i < colors.count; i++) colors.setXYZ(i, skinColor.r, skinColor.g, skinColor.b);

  const material = face.material;
  const glowEyeMaterial = new THREE.MeshBasicMaterial({ vertexColors: true });
  const glowAuraMaterial = new THREE.MeshBasicMaterial({
    vertexColors: true,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
  });

  const group = new THREE.Group();
  group.name = 'ExpressionLayers';
  head.add(group);

  const inverse = head.matrixWorld.clone().invert();
  const sourceIris = characterPalette.iris ?? '#f4f6ff';
  let base = sourceIris;
  let current = 'Normal';
  let enabled = new Set();
  let eye;
  let blinkEnabled = true;
  let blinkTime = -1;
  let blinkWait = 3.2;
  let blinkFrame = 'open';
  let previewBlink = false;
  const blinkMeshes = {};
  const layers = {};

  const palMap = () => ({
    D: characterPalette.dark ?? '#181524',
    W: characterPalette.eyeWhite ?? '#f4f6ff',
    H: characterPalette.eyeHighlight ?? '#ffffff',
    R: '#ff1e2d',
    r: '#ffa3ab',
    g: '#ff3b4a',
    ...irisPalette(base),
  });

  function build(cells, name, mat = material) {
    const p = [];
    const c = [];
    const n = [];
    const idx = [];
    const pal = palMap();
    for (const [x, y, size, key, z = 0.554, height = size] of cells) {
      const rgb = new THREE.Color(pal[key]);
      const start = p.length / 3;
      for (const [dx, dy] of [
        [0, 0],
        [size, 0],
        [size, height],
        [0, height],
      ]) {
        const point = new THREE.Vector3((x - 0.5 + dx) * 0.085, (y - 1 + dy) * 0.085, z).applyMatrix4(inverse);
        p.push(...point.toArray());
        c.push(rgb.r, rgb.g, rgb.b);
        n.push(0, 0, 1);
      }
      idx.push(start, start + 1, start + 2, start, start + 2, start + 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
    g.setIndex(idx);
    g.computeBoundingSphere();
    const m = new THREE.Mesh(g, mat);
    m.name = name;
    group.add(m);
    return m;
  }

  function raster(rows, x, y, step = 1, z = 0.556) {
    return rows.flatMap((row, r) =>
      [...row].flatMap((k, col) => (k === '.' ? [] : [[x + col * step, y - r * step, step, k, z]]))
    );
  }

  function displayBlink(frame) {
    blinkFrame = frame;
    const exact = current === 'Normal' && base === sourceIris;
    face.geometry = frame === 'open' && exact ? original : skin;
    eye.visible = frame === 'open' && !exact;
    for (const [key, m] of Object.entries(blinkMeshes)) m.visible = key === frame;
  }

  function cacheBlink() {
    for (const [key, t] of Object.entries(blinkTemplates)) {
      if (blinkMeshes[key]) {
        blinkMeshes[key].geometry.dispose();
        group.remove(blinkMeshes[key]);
      }
      blinkMeshes[key] = build(
        t.rows.flatMap((rows, i) => raster(rows, i === 0 ? -6 : 3, t.y, t.step)),
        'Blink_' + key
      );
      blinkMeshes[key].visible = false;
    }
  }

  function resetBlink() {
    blinkTime = -1;
    blinkWait = 3.2;
    previewBlink = false;
    displayBlink('open');
  }

  function rebuild() {
    if (eye) {
      eye.geometry.dispose();
      group.remove(eye);
    }
    const t = templates[current];
    const mat = current === 'Angry' ? glowEyeMaterial : material;
    eye = build(
      t.rows.flatMap((rows, i) => raster(rows, i === 0 ? -6 : 3, t.y, t.step, current === 'Angry' ? 0.558 : 0.556)),
      'ExpressionEyes',
      mat
    );
    displayBlink(blinkFrame);
    for (const [key, m] of Object.entries(layers)) m.visible = enabled.has(key);
  }

  // Crimson red light halo framing both 4x3 eyes symmetrically when Angry ("眼冒红光")
  const redAuraRight = raster(['.ggg.', 'gRRRg', 'gRRRg', '.ggg.'], -6.5, 35.5, 1, 0.562);
  const redAuraLeft = raster(['.ggg.', 'gRRRg', 'gRRRg', '.ggg.'], 2.5, 35.5, 1, 0.562);
  layers.redGlow = build([...redAuraRight, ...redAuraLeft], 'Layer_redGlow', glowAuraMaterial);

  cacheBlink();
  return {
    group,
    layers,
    set(name) {
      if (!templates[name]) throw Error(name);
      current = name;
      enabled = new Set(defaults[name]);
      blinkFrame = 'open';
      rebuild();
      resetBlink();
    },
    setColor(hex) {
      irisPalette(hex);
      base = hex;
      cacheBlink();
      rebuild();
    },
    toggle(key, value) {
      if (!layers[key]) throw Error(key);
      value ? enabled.add(key) : enabled.delete(key);
      layers[key].visible = value;
    },
    setBlinkEnabled(value) {
      blinkEnabled = Boolean(value);
      resetBlink();
    },
    previewBlink(value) {
      if (current !== 'Normal') return;
      previewBlink = Boolean(value);
      blinkTime = -1;
      displayBlink(value ? 'shut' : 'open');
    },
    blink() {
      if (current === 'Normal') {
        previewBlink = false;
        blinkTime = 0;
        displayBlink('half');
      }
    },
    update(dt) {
      if (current !== 'Normal' || previewBlink || !Number.isFinite(dt) || dt <= 0) return false;
      if (blinkTime < 0) {
        if (!blinkEnabled) return false;
        blinkWait -= dt;
        if (blinkWait > 0) return false;
        blinkTime = 0;
      } else {
        blinkTime += dt;
      }
      const next = blinkTime < 0.055 ? 'half' : blinkTime < 0.135 ? 'shut' : blinkTime < 0.215 ? 'half' : 'open';
      const changed = next !== blinkFrame;
      if (changed) displayBlink(next);
      if (next === 'open') {
        blinkTime = -1;
        blinkWait = 3.0 + Math.random() * 1.8;
      }
      return changed;
    },
    get state() {
      return {
        expression: current,
        iris: base,
        palette: irisPalette(base),
        layers: [...enabled],
        blinkEnabled,
        blinkFrame,
        previewBlink,
      };
    },
    stats() {
      const visible = group.children.filter((m) => m.visible);
      return {
        addedMeshes: group.children.length,
        visibleAddedMeshes: visible.length,
        addedVertices: group.children.reduce((s, m) => s + m.geometry.attributes.position.count, 0),
        visibleAddedTriangles: visible.reduce((s, m) => s + m.geometry.index.count / 3, 0),
        residentAddedTriangles: group.children.reduce((s, m) => s + m.geometry.index.count / 3, 0),
        addedMaterials: 2,
        addedBones: 0,
        addedDynamicParticles: 0,
        perFrameBlinkTimer: current === 'Normal' && blinkEnabled ? 1 : 0,
        perFrameGeometryRebuilds: 0,
        skinCloneVertices: skin.attributes.position.count,
      };
    },
  };
}

export function setupExpressionUI(rig, characterPalette = {}) {
  const api = attachExpressions(rig, characterPalette);
  api.set('Normal');
  window.expressionDebug = api;
  const panel = document.createElement('section');
  panel.style.cssText = 'padding:10px 18px;background:#16283a;text-align:center';
  panel.innerHTML = `<div id="expressionButtons">${Object.entries(names)
    .map(([id, n]) => `<button data-expression="${id}">${n} · ${id}</button>`)
    .join(' ')}</div><div>${Object.entries(layerNames)
    .map(([id, n]) => `<label style="margin:7px;white-space:nowrap"><input type="checkbox" data-layer="${id}">${n}</label>`)
    .join('')}</div><p id="expressionCost" style="font-size:12px"></p><p><label><input id="autoBlink" type="checkbox" checked>普通模式自动眨眼</label> <button id="blinkOnce">眨眼一次</button> <button id="blinkPreview">预览眨眼专用闭合眼型</button></p>`;
  document.getElementById('view').after(panel);

  function sync() {
    panel.querySelectorAll('[data-layer]').forEach((e) => (e.checked = api.state.layers.includes(e.dataset.layer)));
    panel
      .querySelectorAll('[data-expression]')
      .forEach((e) => (e.style.borderColor = e.dataset.expression === api.state.expression ? '#8fe1c1' : '#37516c'));
    document.getElementById('blinkPreview').textContent = api.state.previewBlink ? '返回普通睁眼' : '预览眨眼专用闭合眼型';
    const s = api.stats();
    document.getElementById('expressionCost').textContent =
      `${api.state.expression}${api.state.expression === 'Normal' ? ' / 眨眼 ' + api.state.blinkFrame : ''} · 新增可见 ${s.visibleAddedTriangles} 三角面 / ${s.visibleAddedMeshes} draw calls · 新增骨骼/动态粒子 0`;
  }

  const update = api.update.bind(api);
  api.update = (dt) => {
    const changed = update(dt);
    if (changed) sync();
    return changed;
  };
  panel.querySelectorAll('[data-expression]').forEach(
    (e) =>
      (e.onclick = () => {
        api.set(e.dataset.expression);
        document.getElementById('blinkPreview').textContent = '预览眨眼专用闭合眼型';
        sync();
      })
  );
  panel.querySelectorAll('[data-layer]').forEach(
    (e) =>
      (e.onchange = () => {
        api.toggle(e.dataset.layer, e.checked);
        sync();
      })
  );
  document.getElementById('autoBlink').onchange = (e) => {
    api.setBlinkEnabled(e.target.checked);
    sync();
  };
  document.getElementById('blinkOnce').onclick = () => {
    if (api.state.expression !== 'Normal') api.set('Normal');
    api.blink();
    sync();
  };
  document.getElementById('blinkPreview').onclick = (e) => {
    if (api.state.expression !== 'Normal') api.set('Normal');
    api.previewBlink(!api.state.previewBlink);
    e.target.textContent = api.state.previewBlink ? '返回普通睁眼' : '预览眨眼专用闭合眼型';
    sync();
  };
  sync();
  return api;
}
