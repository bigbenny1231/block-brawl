import * as THREE from '../../lib/three.module.min.js';
import { Blocks, BlockTextures as T, stdMat, pix, speckle } from '../stages.js';
import { addArenaBody, addVista, addLedge, addMeadow } from './scenery.js';

function layout(extra = {}) {
  const main = { x0: -8, x1: 8, y: 0, top: 0, bottom: -5, soft: false, main: true };
  return {
    main,
    plats: [main,
      { x0: -6.6, x1: -2.6, y: 3.0, soft: true },
      { x0: 2.6, x1: 6.6, y: 3.0, soft: true },
      { x0: -2.0, x1: 2.0, y: 5.8, soft: true, ...extra.top }],
    blast: { x: 22, top: 16, bottom: -10 },
    spawns: [[-5, 0.01], [5, 0.01], [-1.8, 0.01], [1.8, 0.01]],
  };
}

// ---------------------------------------------------------------- OVERWORLD PEAKS
function buildOverworld(scene) {
  const group = new THREE.Group();
  const L = layout();
  addArenaBody(group, 'overworld');
  addMeadow(group);
  for (const p of L.plats.slice(1)) addLedge(group, p, 'timber', 0.55, 2.3);
  // lights
  const hemi = new THREE.HemisphereLight('#b5c9ff', '#67505f', 1.0);
  const key = new THREE.DirectionalLight('#fff0d5', 2.54); key.position.set(-9, 16, 12);
  const rim = new THREE.DirectionalLight('#ffc586', 2.35); rim.position.set(6, 7, -11);
  group.add(hemi, key, rim, key.target);
  scene.fog = new THREE.Fog('#c299a2', 37, 205);
  return {
    id: 'overworld', name: 'OVERWORLD PEAKS', group, ...L, key, bgColor: '#e8a07a', envIntensity: 0.45,
    ambientFx: 'motes', exposure: 1.05,
    update() {},
  };
}

// ---------------------------------------------------------------- NETHER CITADEL
function buildNether(scene) {
  const group = new THREE.Group();
  const L = layout({ top: { move: { ax: 3.6, sp: 0.55, x0c: -2.0, x1c: 2.0 } } });
  const mats = {
    nbrick: stdMat(T.netherBrick(), { r: 0.85 }), blackstone: stdMat(T.blackstone(), { r: 0.7 }),
    gold: stdMat(T.gold(), { r: 0.28, m: 0.85, env: 1.2 }),
  };
  const B = new Blocks();
  addArenaBody(group, 'nether');
  // trim + crenellations behind
  for (let x = -7.5; x <= 7.5; x++) { if (Math.abs(x) > 6) B.add('gold', x, -0.5, 2.02, 1, 1, 0.06); }
  for (let x = -7.5; x <= 7.5; x += 2) B.add('nbrick', x, 0.5, -2);
  B.add('gold', -7.5, 1.5, -2); B.add('gold', 7.5, 1.5, -2);
  // braziers
  B.add('blackstone', -7.5, 0.5, -2); B.add('blackstone', 7.5, 0.5, -2);
  B.build(group, mats, { shadows: true, cast: true });
  // platforms
  for (const p of L.plats.slice(1,3)) addLedge(group, p, 'nether', 0.72, 2.6);
  const mover = addLedge(group, L.plats[3], 'nether', 0.88, 2.6);

  // lights
  const hemi = new THREE.HemisphereLight('#b099d1', '#9d4d48', 0.85);
  const key = new THREE.DirectionalLight('#ffe2c7', 2.55); key.position.set(-8, 16, 11);
  const under = new THREE.DirectionalLight('#ff6e31', 1.2); under.position.set(2, -10, 6);
  const rim = new THREE.DirectionalLight('#bf97ff', 2.65); rim.position.set(10, 8, -14);
  group.add(hemi, key, under, rim, key.target);
  scene.fog = new THREE.Fog('#35182c', 26, 145);
  const top = L.plats[3];
  return {
    id: 'nether', name: 'NETHER CITADEL', group, ...L, key, bgColor: '#3a0c0c', envIntensity: 0.35, ambientFx: 'embers', exposure: 1.1,
    braziers: [[-7.5, 1.0, -2], [7.5, 1.0, -2]],
    update(t, dt) {
      const nx = Math.sin(t * top.move.sp) * top.move.ax;
      top.dx = nx - (top.cx ?? 0); top.cx = nx;
      top.x0 = top.move.x0c + nx; top.x1 = top.move.x1c + nx;
      mover.position.x = nx;
    },
  };
}

export const STAGES = { overworld: { name: 'OVERWORLD PEAKS', build: buildOverworld, sub: 'Sky island at sunset' }, nether: { name: 'NETHER CITADEL', build: buildNether, sub: 'Fortress above a lava sea' } };
export const STAGE_ORDER = ['overworld', 'nether'];
export function buildStage(scene, id) { const stage = STAGES[id].build(scene); addVista(stage.group, id); return stage; }

const P = {
  qblock: () => pix('qblock', (g, s) => {
    g.fillStyle = '#f8b020'; g.fillRect(0, 0, s, s); g.fillStyle = '#c86a00'; g.fillRect(0, s - 1, s, 1); g.fillRect(s - 1, 0, 1, s); g.fillStyle = '#ffe080'; g.fillRect(0, 0, s, 1); g.fillRect(0, 0, 1, s);
    g.fillStyle = '#5a2a00'; [[1, 1], [14, 1], [1, 14], [14, 14]].forEach(([x, y]) => g.fillRect(x, y, 1, 1));
    const q = ['..XXXX..', '.XX..XX.', '.XX..XX.', '....XX..', '...XX...', '...XX...', '........', '...XX...']; q.forEach((r, y) => [...r].forEach((c, x) => { if (c === 'X') { g.fillStyle = '#7a3a00'; g.fillRect(x + 5, y + 4, 1, 1); g.fillStyle = '#fff4d0'; g.fillRect(x + 4, y + 3, 1, 1); } }));
  }),
  castle: () => pix('castle', (g, s) => { speckle(g, s, '#9a9aa6', ['#8a8a96', '#a8a8b4', '#7c7c88']); g.fillStyle = '#4a4a56'; for (let y = 0; y < s; y += 4) { g.fillRect(0, y, s, 1); const o = (y / 4) % 2 ? 4 : 0; for (let x = o; x < s; x += 8) g.fillRect(x, y, 1, 4); } }),
  metal: () => pix('metal', (g, s) => { speckle(g, s, '#8a929c', ['#7a828c', '#9aa2ac', '#6c747e']); g.fillStyle = '#4a5058'; g.fillRect(0, s - 1, s, 1); g.fillRect(0, 0, 1, s); }),
  hazard: () => pix('hazard', (g, s) => { for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) { g.fillStyle = ((x + y) >> 2) % 2 ? '#ffcc00' : '#1a1a1a'; g.fillRect(x, y, 1, 1); } }),
};
function baseLayout(plats) {
  const main = { x0: -8, x1: 8, y: 0, top: 0, bottom: -5, soft: false, main: true };
  return { main, plats: [main, ...plats], blast: { x: 22, top: 16, bottom: -10 }, spawns: [[-5, 0.01], [5, 0.01], [-1.8, 0.01], [1.8, 0.01]] };
}
function warnSprite(color = '#ff3030') {
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
  g.fillStyle = color; g.beginPath(); g.moveTo(32, 4); g.lineTo(60, 58); g.lineTo(4, 58); g.closePath(); g.fill();
  g.lineWidth = 4; g.strokeStyle = '#000'; g.stroke(); g.fillStyle = '#000'; g.font = 'bold 34px Arial'; g.textAlign = 'center'; g.fillText('!', 32, 52);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthTest: false, transparent: true, toneMapped: false }));
  s.scale.setScalar(1.3); s.renderOrder = 25; s.visible = false; return s;
}
const sm = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.6, ...o });

// ============================================================== SUNNY LOOP ZONE
function buildLoop(scene) {
  const group = new THREE.Group();
  const L = baseLayout([
    { x0: -6.6, x1: -2.8, y: 3.0, soft: true, bob: { base: 3.0, a: 0.55, sp: 0.9, ph: 0 } },
    { x0: 2.8, x1: 6.6, y: 3.0, soft: true, bob: { base: 3.0, a: 0.55, sp: 0.9, ph: Math.PI } },
    { x0: -2.0, x1: 2.0, y: 5.9, soft: true }]);
  const mats = {
    trunk: sm('#a8682a'), leaf: sm('#2fbf3a', { roughness: 0.7 }), ring: sm('#ffd830', { metalness: 0.9, roughness: 0.2, emissive: '#604000' }),
  };
  addArenaBody(group, 'loop');
  addMeadow(group, true);
  // palm tree
  const palm = new THREE.Group();
  for (let i = 0; i < 7; i++) { const s = new THREE.Mesh(new THREE.BoxGeometry(0.42 - i * 0.02, 0.62, 0.42 - i * 0.02), i % 2 ? mats.trunk : sm('#8a5220')); s.position.set(i * i * 0.012, 0.31 + i * 0.6, 0); s.rotation.z = -i * 0.03; s.castShadow = true; palm.add(s); }
  for (let i = 0; i < 6; i++) { const lf = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.12, 0.5), mats.leaf); const a = i / 6 * Math.PI * 2; lf.position.set(0.55 + Math.cos(a) * 0.8, 4.3, Math.sin(a) * 0.8); lf.rotation.set(0, -a, -0.45); lf.castShadow = true; palm.add(lf); }
  palm.position.set(6.7, 0, -2.6); group.add(palm);
  const palm2 = palm.clone(); palm2.position.set(-7.4, 0, -3.2); palm2.scale.setScalar(0.8); palm2.rotation.y = 2; group.add(palm2);
  // bobbing platforms (grass chunks)
  const platMeshes = L.plats.slice(1,3).map(p => [p, addLedge(group,p,'loop',0.86,2.5)]);
  addLedge(group, L.plats[3], 'loop', 0.72, 2.4);
  // spinning rings floating above top platform
  const ringGeo = new THREE.TorusGeometry(0.22, 0.05, 6, 16); const rings = [];
  for (let i = 0; i < 5; i++) { const r = new THREE.Mesh(ringGeo, mats.ring); r.position.set(-1.6 + i * 0.8, 7.3, -1.2); group.add(r); rings.push(r); }
  const hemi = new THREE.HemisphereLight('#bfe0ff', '#5a8a3a', 1.1);
  const key = new THREE.DirectionalLight('#fff6e0', 3.0); key.position.set(-8, 18, 12);
  const rim = new THREE.DirectionalLight('#9ad0ff', 1.5); rim.position.set(10, 8, -14);
  group.add(hemi, key, rim, key.target);
  scene.fog = new THREE.Fog('#a8e4ff', 60, 260);
  // hazard: rolling spike wheel
  const wheel = new THREE.Group();
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.5, 14), sm('#5a5a66', { metalness: 0.8, roughness: 0.3 })); hub.rotation.x = Math.PI / 2; wheel.add(hub);
  const spikeM = sm('#e8e8f0', { metalness: 0.9, roughness: 0.2 });
  for (let i = 0; i < 10; i++) { const sp = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.4, 5), spikeM); const a = i / 10 * Math.PI * 2; sp.position.set(Math.cos(a) * 0.68, Math.sin(a) * 0.68, 0); sp.rotation.z = a - Math.PI / 2; wheel.add(sp); }
  const stripe = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.52, 10), sm('#ff3030', { emissive: '#600000' })); stripe.rotation.x = Math.PI / 2; wheel.add(stripe);
  wheel.traverse(o => { if (o.isMesh) o.castShadow = true; });
  wheel.visible = false; group.add(wheel);
  const warn = warnSprite(); group.add(warn);
  const H = { t: 10, state: 'idle', x: 0, dir: 1 };
  return {
    id: 'loop', name: 'SUNNY LOOP ZONE', group, ...L, key, bgColor: '#a8e4ff', envIntensity: 0.55, ambientFx: 'motes', exposure: 1.0,
    reset() { H.t = 10; H.state = 'idle'; wheel.visible = false; warn.visible = false; },
    update(t, dt) {
      for (const [p, pg] of platMeshes) { const ny = p.bob.base + Math.sin(t * p.bob.sp + p.bob.ph) * p.bob.a; p.dy = ny - p.y; p.y = ny; pg.position.y = ny; }
      rings.forEach((r, i) => { r.rotation.y = t * 3 + i * 0.4; r.position.y = 7.3 + Math.sin(t * 2 + i) * 0.1; });
      if (H.state === 'roll') { wheel.position.x = H.x; wheel.rotation.z -= H.dir * dt * 13; }
    },
    hazardStep(game, t) {
      const dt = 1 / 60; H.t -= dt;
      if (H.state === 'idle' && H.t <= 0) { H.state = 'warn'; H.t = 1.4; H.dir = Math.random() < 0.5 ? 1 : -1; warn.position.set(-H.dir * 7.2, 1.6, 1); warn.visible = true; game.sfx('count'); }
      else if (H.state === 'warn') { warn.visible = (H.t * 6 % 1) < 0.6; if (H.t <= 0) { H.state = 'roll'; warn.visible = false; H.x = -H.dir * 11; wheel.position.set(H.x, 0.75, 0); wheel.visible = true; game.sfx('rush'); } }
      else if (H.state === 'roll') {
        H.x += H.dir * 10 * dt;
        if (game.frame % 3 === 0 && Math.abs(H.x) < 8) game.fx.dust(H.x, 0, 2);
        for (const f of game.fighters) if (Math.abs(f.x - H.x) < 0.75 + f.w * 0.5 && f.y < 1.5 && f.y + f.h > 0.1) game.hazardHit(f, { dmg: 13, kb: 8, g: 1.15, a: 55, r: 0.8 }, H.x, 0.75, H.dir);
        if (Math.abs(H.x) > 12) { H.state = 'idle'; H.t = 11 + Math.random() * 5; wheel.visible = false; }
      }
    },
  };
}

// ============================================================== MUSHROOM CASTLE
function buildCastle(scene) {
  const group = new THREE.Group();
  const L = baseLayout([
    { x0: -6.6, x1: -3.0, y: 3.0, soft: true },
    { x0: 3.0, x1: 6.6, y: 3.0, soft: true },
    { x0: -2.0, x1: 2.0, y: 5.6, soft: true, qblocks: true }]);
  const mats = {
    stone: stdMat(P.castle()), q: stdMat(P.qblock(), { r: 0.4, env: 1 }),
  };
  addArenaBody(group, 'castle');
  for (const p of L.plats.slice(1,3)) addLedge(group,p,'castle',0.70,1.4);
  // question blocks (individual meshes so they can bump)
  const qGeo = new THREE.BoxGeometry(1, 1, 1.4); const qBlocks = [];
  const tp = L.plats[3];
  for (let x = tp.x0 + 0.5; x <= tp.x1 - 0.5 + 0.01; x++) { const m = new THREE.Mesh(qGeo, mats.q); m.position.set(x, tp.y - 0.5, 0); m.castShadow = m.receiveShadow = true; group.add(m); qBlocks.push({ m, x, cd: 0, bump: 0 }); }
  // pipes
  const pipeM = sm('#2ec040', { roughness: 0.3, metalness: 0.1 }), pipeD = sm('#1a8a28', { roughness: 0.35 });
  const pipe = (x, z, h, s = 1) => { const g = new THREE.Group(); const b = new THREE.Mesh(new THREE.CylinderGeometry(0.55 * s, 0.55 * s, h, 16), pipeM); b.position.y = h / 2; const t = new THREE.Mesh(new THREE.CylinderGeometry(0.7 * s, 0.7 * s, 0.5 * s, 16), pipeM); t.position.y = h + 0.25 * s; const hole = new THREE.Mesh(new THREE.CylinderGeometry(0.5 * s, 0.5 * s, 0.02, 16), new THREE.MeshBasicMaterial({ color: '#031a06' })); hole.position.y = h + 0.51 * s; const hl = new THREE.Mesh(new THREE.BoxGeometry(0.12 * s, h, 0.12 * s), pipeD); hl.position.set(-0.3 * s, h / 2, 0.42 * s); g.add(b, t, hole, hl); g.traverse(o => { if (o.isMesh) o.castShadow = true; }); g.position.set(x, 0, z); return g; };
  group.add(pipe(-7.0, -2.4, 1.3), pipe(6.9, -2.5, 2.0));
  // decor mushrooms
  for (const [x, z, s, c] of [[-4.4, -2.4, 0.6, '#e82838'], [2.4, -2.5, 0.45, '#2a9a3a']]) { const cap = new THREE.Mesh(new THREE.SphereGeometry(s, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), sm(c)); cap.position.set(x, s * 0.9, z); const st = new THREE.Mesh(new THREE.CylinderGeometry(s * 0.4, s * 0.5, s * 0.9, 10), sm('#f4e8d0')); st.position.set(x, s * 0.45, z); group.add(cap, st); }
  // fire bars on outer platform ends
  const fireM = new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 1.3, 0.3), toneMapped: false });
  const bars = [];
  for (const [px, dir] of [[-6.4, 1], [6.4, -1]]) {
    const g = new THREE.Group(); g.position.set(px, 2.6, 0.2);
    const balls = []; for (let i = 0; i < 5; i++) { const b = new THREE.Mesh(new THREE.IcosahedronGeometry(0.2, 1), fireM); b.position.x = i * 0.42; g.add(b); balls.push(b); }
    const pivot = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 0.5), mats.stone); g.add(pivot);
    group.add(g); bars.push({ g, dir, ang: dir > 0 ? 0 : Math.PI });
  }
  const hemi = new THREE.HemisphereLight('#cfe4ff', '#6a5a3a', 1.1);
  const key = new THREE.DirectionalLight('#fff4e0', 2.9); key.position.set(-7, 17, 12);
  const rim = new THREE.DirectionalLight('#ffd0a0', 1.4); rim.position.set(10, 6, -16);
  group.add(hemi, key, rim, key.target);
  scene.fog = new THREE.Fog('#a8d0ff', 60, 250);
  const coins = [];
  return {
    id: 'castle', name: 'MUSHROOM CASTLE', group, ...L, key, bgColor: '#9ccaff', envIntensity: 0.5, ambientFx: null, exposure: 1.0,
    reset() { for (const q of qBlocks) { q.cd = 0; q.bump = 0; } for (const c of coins) group.remove(c.m); coins.length = 0; },
    update(t, dt) {
      for (const q of qBlocks) { if (q.bump > 0) q.bump -= dt * 5; q.m.position.y = tp.y - 0.5 + Math.max(0, Math.sin(Math.max(0, q.bump) * Math.PI)) * 0.3; q.m.material = mats.q; }
      for (let i = coins.length - 1; i >= 0; i--) { const c = coins[i]; c.t += dt; c.m.position.y += (6 - c.t * 14) * dt; c.m.rotation.y += dt * 14; if (c.t > 0.7) { group.remove(c.m); coins.splice(i, 1); } }
    },
    tick(game) {
      for (const f of game.fighters) {
        if (f.state === 'dead' || f.vy <= 2) continue;
        const head = f.y + f.h, prevHead = head - f.vy / 60;
        const by = tp.y - 1;
        if (prevHead <= by && head > by - 0.05 && f.x > tp.x0 && f.x < tp.x1) {
          const q = qBlocks.reduce((a, b) => Math.abs(b.x - f.x) < Math.abs(a.x - f.x) ? b : a);
          if (q.bump <= 0) {
            q.bump = 1; game.sfx('coin');
            const cm = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 0.06, 14), sm('#ffd020', { metalness: 0.9, roughness: 0.2, emissive: '#806000' })); cm.rotation.x = Math.PI / 2; cm.position.set(q.x, tp.y + 0.3, 0); group.add(cm); coins.push({ m: cm, t: 0 });
            if (game.frame > q.cd) { q.cd = game.frame + 60 * 9; if (game.items && game.items.cfg.freq !== 'off' && Math.random() < 0.35) game.items.spawn(game.items.randomType(), q.x, tp.y + 0.4, (Math.random() - 0.5) * 3, 7); }
            f.vy = Math.min(f.vy, 1);
          }
        }
      }
    },
    hazardStep(game, t) {
      for (const b of bars) {
        b.ang += b.dir * 1.15 / 60; b.g.rotation.z = b.ang;
        const ca = Math.cos(b.ang), sa = Math.sin(b.ang);
        if (game.frame % 2 === 0) game.fx.fire(b.g.position.x + ca * 1.7, b.g.position.y + sa * 1.7, 0.3, 1, 0.5);
        for (const f of game.fighters) for (let i = 1; i < 5; i++) {
          const x = b.g.position.x + ca * i * 0.42, y = b.g.position.y + sa * i * 0.42;
          const cx = Math.max(f.x - f.w / 2, Math.min(x, f.x + f.w / 2)), cy = Math.max(f.y, Math.min(y, f.y + f.h));
          if ((x - cx) ** 2 + (y - cy) ** 2 < 0.09) { game.hazardHit(f, { dmg: 9, kb: 6.5, g: 0.85, a: 70, r: 0.3 }, x, y, Math.sign(f.x - b.g.position.x) || 1); break; }
        }
      }
    },
  };
}

// ============================================================== NEON ROOFTOPS
function neonSignTex(text, col) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 64; const g = c.getContext('2d');
  g.font = 'italic 900 46px "Arial Black", Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.shadowColor = col; g.shadowBlur = 14; g.fillStyle = col; g.fillText(text, 128, 34); g.shadowBlur = 0; g.fillStyle = '#ffffff'; g.globalAlpha = 0.85; g.fillText(text, 128, 34);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function buildRooftops(scene) {
  const group = new THREE.Group();
  const L = baseLayout([
    { x0: -6.8, x1: -3.4, y: 2.2, soft: true, elev: { lo: 1.6, hi: 5.6, sp: 0.55 } },
    { x0: 3.0, x1: 6.8, y: 3.0, soft: true },
    { x0: -1.8, x1: 1.8, y: 6.0, soft: true, move: { ax: 3.2, sp: 0.42, x0c: -1.8, x1c: 1.8 } }]);
  const mats = {
    metal: stdMat(P.metal(), { r: 0.4, m: 0.7, env: 1 }), haz: stdMat(P.hazard(), { r: 0.6 }), dark: sm('#22242e', { metalness: 0.5, roughness: 0.5 }),
  };
  const B = new Blocks();
  addArenaBody(group, 'rooftops');
  // rooftop props
  B.add('metal', -5.8, 0.5, -2.1, 1.6, 1.0, 0.9); B.add('dark', -5.8, 0.75, -1.62, 1.0, 0.5, 0.05);
  B.add('metal', 4.4, 0.4, -2.2, 1.2, 0.8, 0.8);
  B.build(group, mats, { shadows: true, cast: true });
  // water tower + antenna
  const wt = new THREE.Group();
  const tank = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 1.0, 1.8, 14), sm('#6a4a34', { roughness: 0.9 })); tank.position.y = 2.9;
  const capM = new THREE.Mesh(new THREE.ConeGeometry(1.15, 0.7, 14), sm('#3a2a20')); capM.position.y = 4.15; wt.add(tank, capM);
  for (const [lx, lz] of [[-0.7, -0.7], [0.7, -0.7], [-0.7, 0.7], [0.7, 0.7]]) { const leg = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.0, 0.12), mats.dark); leg.position.set(lx, 1.0, lz); wt.add(leg); }
  wt.position.set(-2.2, 0, -3.4); wt.traverse(o => { if (o.isMesh) o.castShadow = true; }); group.add(wt);
  const ant = new THREE.Mesh(new THREE.BoxGeometry(0.1, 5, 0.1), mats.dark); ant.position.set(6.6, 2.5, -2.4); group.add(ant);
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 0.3, 0.3), toneMapped: false })); beacon.position.set(6.6, 5.05, -2.4); group.add(beacon);
  // neon sign on rooftop back
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 1.3), new THREE.MeshBasicMaterial({ map: neonSignTex('BRAWL', '#ff3ac8'), transparent: true, toneMapped: false, color: new THREE.Color(1.8, 1.8, 1.8), depthWrite: false }));
  sign.position.set(2.0, 2.4, -2.9); group.add(sign);
  const signFrame = new THREE.Mesh(new THREE.BoxGeometry(5.4, 0.1, 0.1), mats.dark); signFrame.position.set(2.0, 1.65, -2.95); group.add(signFrame);
  for (const lx of [0, 4]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.7, 0.1), mats.dark); p.position.set(lx, 0.85, -2.95); group.add(p); }
  // platforms: elevator gondola (left), catwalk (right), drone (top)
  const elev = L.plats[1], cat = L.plats[2], drone = L.plats[3];
  const gond = new THREE.Group();
  { const GB = new Blocks(); for (let x = -1.5; x <= 1.5; x++) GB.add('metal', x, -0.15, 0, 1, 0.3, 1.6); GB.add('haz', 0, -0.36, 0.81, 3.4, 0.14, 0.04); GB.add('dark', -1.7, 0.4, 0, 0.08, 0.8, 1.6); GB.add('dark', 1.7, 0.4, 0, 0.08, 0.8, 1.6); GB.add('dark', 0, 0.8, -0.8, 3.4, 0.08, 0.08); GB.build(gond, mats, { shadows: true, cast: true }); }
  const cableM = new THREE.MeshBasicMaterial({ color: '#202430' });
  const cables = [-1.6, 1.6].map(cx2 => { const c = new THREE.Mesh(new THREE.BoxGeometry(0.04, 1, 0.04), cableM); group.add(c); return [cx2, c]; });
  gond.position.set((elev.x0 + elev.x1) / 2, elev.y, 0); group.add(gond);
  { const CB = new Blocks(); for (let x = cat.x0 + 0.5; x <= cat.x1 - 0.5 + 0.01; x++) CB.add('metal', x, cat.y - 0.12, 0, 1, 0.24, 1.6); CB.add('dark', cat.x1 - 0.1, cat.y - 1.6, -0.6, 0.12, 3.0, 0.12); CB.add('dark', cat.x0 + 0.3, cat.y - 1.6, -0.6, 0.12, 3.0, 0.12); CB.build(group, mats, { shadows: true, cast: true }); }
  const droneG = new THREE.Group();
  { const DB = new Blocks(); for (let x = -1.5; x <= 1.5; x++) DB.add('dark', x, -0.15, 0, 1, 0.3, 1.6); DB.add('metal', 0, -0.5, 0, 1.6, 0.4, 1.0); DB.build(droneG, mats, { shadows: true, cast: true }); }
  const lightBar = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.06, 0.06), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.3, 2.5, 3.2), toneMapped: false })); lightBar.position.set(0, -0.3, 0.82); droneG.add(lightBar);
  const props = []; for (const px of [-1.7, 1.7]) { const pr = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.03, 0.12), mats.dark); pr.position.set(px, 0.15, 0); droneG.add(pr); props.push(pr); }
  droneG.position.set(0, drone.y, 0); group.add(droneG);
  const hemi = new THREE.HemisphereLight('#5a6aff', '#ff3a8a', 0.75);
  const key = new THREE.DirectionalLight('#c8d4ff', 2.0); key.position.set(-8, 16, 12);
  const pink = new THREE.DirectionalLight('#ff3ac8', 2.6); pink.position.set(12, 4, -10);
  const cyan = new THREE.DirectionalLight('#3af0ff', 1.8); cyan.position.set(-12, 3, -8);
  const fill = new THREE.PointLight('#ff5ad0', 12, 9, 1.6); fill.position.set(2, 2.6, -2.2);
  group.add(hemi, key, pink, cyan, fill, key.target);
  scene.fog = new THREE.Fog('#160c2a', 40, 220);
  // hazard: electric zap column
  const strip = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 4.2), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 0.3, 0.3), transparent: true, opacity: 0.5, toneMapped: false, depthWrite: false }));
  strip.rotation.x = -Math.PI / 2; strip.position.y = 0.02; strip.visible = false; group.add(strip);
  const bolt = new THREE.Group();
  const boltM = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 2.6, 4), toneMapped: false, transparent: true, opacity: 0.95, depthWrite: false });
  for (let i = 0; i < 8; i++) { const s = new THREE.Mesh(new THREE.BoxGeometry(0.22, 2.2, 0.22), boltM); s.position.set(((i * 7919) % 5 - 2) * 0.12, i * 2 + 1, 0); s.rotation.z = (i % 2 ? 1 : -1) * 0.25; bolt.add(s); }
  const core = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.7, 16, 10, 1, true), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.6, 1.2, 2.6), transparent: true, opacity: 0.35, toneMapped: false, depthWrite: false, side: THREE.DoubleSide })); core.position.y = 8; bolt.add(core);
  bolt.visible = false; group.add(bolt);
  const Z = { t: 9, state: 'idle', x: 0 };
  return {
    id: 'rooftops', name: 'NEON ROOFTOPS', group, ...L, key, bgColor: '#160c2a', envIntensity: 0.35, ambientFx: 'neon', exposure: 1.15,
    reset() { Z.t = 9; Z.state = 'idle'; strip.visible = bolt.visible = false; drone.cx = 0; },
    update(t, dt) {
      const k = (Math.sin(t * elev.elev.sp) + 1) / 2, ny = elev.elev.lo + (elev.elev.hi - elev.elev.lo) * k;
      elev.dy = ny - elev.y; elev.y = ny; gond.position.y = ny;
      for (const [cx2, c] of cables) { const top = 16, bot = ny + 0.8; c.position.set(gond.position.x + cx2, (top + bot) / 2, -0.8); c.scale.y = top - bot; }
      const nx = Math.sin(t * drone.move.sp) * drone.move.ax; drone.dx = nx - (drone.cx ?? 0); drone.cx = nx; drone.x0 = drone.move.x0c + nx; drone.x1 = drone.move.x1c + nx;
      droneG.position.set(nx, drone.y + Math.sin(t * 3) * 0.02, 0); for (const p of props) p.rotation.y = t * 40;
      beacon.visible = (t % 1.5) < 0.2;
      sign.material.opacity = (Math.sin(t * 23) > 0.96 || (t % 7) < 0.15) ? 0.35 : 1;
    },
    hazardStep(game, t) {
      const dt = 1 / 60; Z.t -= dt;
      if (Z.state === 'idle' && Z.t <= 0) {
        const live = game.fighters.filter(f => f.state !== 'dead' && f.grounded && f.plat && f.plat.main);
        Z.x = live.length ? live[Math.floor(Math.random() * live.length)].x : (Math.random() - 0.5) * 12; Z.x = Math.max(-7, Math.min(7, Z.x));
        Z.state = 'warn'; Z.t = 1.3; strip.position.x = Z.x; strip.visible = true; game.sfx('fuse');
      } else if (Z.state === 'warn') {
        strip.material.opacity = 0.25 + 0.45 * ((Z.t * 8 % 1) < 0.5 ? 1 : 0);
        if (game.frame % 6 === 0) game.fx.spawn(Z.x + (Math.random() - 0.5) * 1.6, 0.1, 0.3, 0, 3, 0, 0.6, 1.4, 3, 0.3, 0.25, 0, 0, -1);
        if (Z.t <= 0) { Z.state = 'zap'; Z.t = 0.28; strip.visible = false; bolt.visible = true; bolt.position.x = Z.x; game.sfx('zap'); game.shake(0.8); game.fx.burst(Z.x, 0.3, 0.3, '#80c8ff', 40, 12, 0.5, 0.4); game.fx.ring(Z.x, 0.1, 0, 3, 0.35, '#80c8ff', true); }
      } else if (Z.state === 'zap') {
        bolt.children.forEach((s, i) => { s.position.x = (Math.random() - 0.5) * 0.4; s.rotation.z = (Math.random() - 0.5) * 0.7; });
        for (const f of game.fighters) if (Math.abs(f.x - Z.x) < 0.8 + f.w * 0.5 && f.y < 4.5) game.hazardHit(f, { dmg: 15, kb: 9, g: 1.15, a: 80, r: 1 }, Z.x, f.y + 0.5, Math.sign(f.x - Z.x) || 1);
        if (Z.t <= 0) { Z.state = 'idle'; Z.t = 9 + Math.random() * 5; bolt.visible = false; }
      }
    },
  };
}

STAGES.loop = { name: 'SUNNY LOOP ZONE', build: buildLoop, sub: 'Checkered cliffs by the sea', hazard: 'Rolling spike wheel' };
STAGES.castle = { name: 'MUSHROOM CASTLE', build: buildCastle, sub: 'Brick fort with ? blocks', hazard: 'Rotating fire bars' };
STAGES.rooftops = { name: 'NEON ROOFTOPS', build: buildRooftops, sub: 'Night city skyline', hazard: 'Electric sign zaps' };
STAGES.overworld.hazard = 'None'; STAGES.nether.hazard = 'Moving platform';
STAGE_ORDER.push('loop', 'castle', 'rooftops');
