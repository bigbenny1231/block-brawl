// Block Brawl - particles, sparks, shockwaves, KO blasts
import * as THREE from '../../lib/three.module.min.js';

const MAX = 2200;
const ACCENT_LIMIT = 24;
let accentTextures;

function makeAccentTextures() {
  const textures = {};
  for (const kind of ['impact', 'guard', 'slash', 'trail']) {
    const canvas = document.createElement('canvas'); canvas.width = canvas.height = 128;
    const g = canvas.getContext('2d');
    g.translate(64, 64);
    g.fillStyle = g.strokeStyle = '#fff';
    if (kind === 'guard') {
      // Broken hexagon. The silhouette distinguishes a block even without color.
      g.lineWidth = 5;
      for (let i = 0; i < 6; i++) {
        const a = i * Math.PI / 3, b = a + Math.PI / 3;
        const x = Math.cos(a) * 39, y = Math.sin(a) * 39;
        const nx = Math.cos(b) * 39, ny = Math.sin(b) * 39;
        g.beginPath(); g.moveTo(x * 0.9 + nx * 0.1, y * 0.9 + ny * 0.1);
        g.lineTo(x * 0.1 + nx * 0.9, y * 0.1 + ny * 0.9); g.stroke();
      }
    } else if (kind === 'impact') {
      g.beginPath(); g.moveTo(-49, 0); g.lineTo(-9, -10); g.lineTo(0, -34); g.lineTo(11, -10);
      g.lineTo(57, 0); g.lineTo(11, 10); g.lineTo(0, 33); g.lineTo(-9, 10); g.closePath(); g.fill();
    } else if (kind === 'slash') {
      g.beginPath(); g.moveTo(-51, 18); g.quadraticCurveTo(0, -52, 57, 1);
      g.quadraticCurveTo(0, -29, -51, 18); g.fill();
      g.globalAlpha = 0.5;
      g.beginPath(); g.moveTo(-33, 20); g.quadraticCurveTo(1, -22, 48, 7);
      g.quadraticCurveTo(2, -9, -33, 20); g.fill();
    } else {
      const fade = g.createLinearGradient(-61, 0, 57, 0);
      fade.addColorStop(0, 'rgba(255,255,255,0)'); fade.addColorStop(0.72, 'rgba(255,255,255,.8)');
      fade.addColorStop(1, '#fff'); g.fillStyle = fade;
      g.beginPath(); g.moveTo(-61, 0); g.lineTo(32, -11); g.lineTo(57, 0); g.lineTo(32, 11); g.fill();
    }
    const map = new THREE.CanvasTexture(canvas); map.colorSpace = THREE.SRGBColorSpace;
    textures[kind] = map;
  }
  return textures;
}

export class FX {
  constructor(scene, combat = false) {
    this.scene = scene;
    const g = new THREE.BufferGeometry();
    this.pos = new Float32Array(MAX * 3); this.col = new Float32Array(MAX * 4); this.size = new Float32Array(MAX);
    this.vel = new Float32Array(MAX * 3); this.life = new Float32Array(MAX); this.max = new Float32Array(MAX);
    this.base = new Float32Array(MAX * 3); this.grav = new Float32Array(MAX); this.drag = new Float32Array(MAX); this.s0 = new Float32Array(MAX); this.grow = new Float32Array(MAX);
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('acolor', new THREE.BufferAttribute(this.col, 4).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('size', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    this.geo = g; g.setDrawRange(0, 0);
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
      uniforms: { scale: { value: 400 } },
      vertexShader: `attribute float size; attribute vec4 acolor; varying vec4 vC; uniform float scale;
        void main(){ vC = acolor; vec4 mv = modelViewMatrix*vec4(position,1.0); gl_PointSize = clamp(size*scale/max(-mv.z,0.5), 0.0, 180.0); gl_Position = projectionMatrix*mv; }`,
      fragmentShader: `varying vec4 vC; void main(){ vec2 d = gl_PointCoord-0.5; float r = length(d); float a = smoothstep(0.5, 0.0, r); a = a*a; gl_FragColor = vec4(vC.rgb*a*vC.a, 1.0); }`,
    });
    // smoke uses normal blending
    this.points = new THREE.Points(g, this.mat); this.points.frustumCulled = false; this.points.renderOrder = 5;
    scene.add(this.points);
    this.n = 0; this.cursor = 0;
    // smoke layer (normal blending) for dust clouds
    const SM = 400; this.SM = SM;
    const sg = new THREE.BufferGeometry();
    this.sp = new Float32Array(SM * 3); this.sv = new Float32Array(SM * 3); this.sc = new Float32Array(SM * 4); this.ss = new Float32Array(SM); this.sl = new Float32Array(SM); this.sm = new Float32Array(SM); this.s0s = new Float32Array(SM); this.sbase = new Float32Array(SM * 3);
    sg.setAttribute('position', new THREE.BufferAttribute(this.sp, 3).setUsage(THREE.DynamicDrawUsage));
    sg.setAttribute('acolor', new THREE.BufferAttribute(this.sc, 4).setUsage(THREE.DynamicDrawUsage));
    sg.setAttribute('size', new THREE.BufferAttribute(this.ss, 1).setUsage(THREE.DynamicDrawUsage));
    this.sgeo = sg; this.scur = 0; this.smokeLimit = 0; sg.setDrawRange(0, 0);
    this.smat = this.mat.clone(); this.smat.blending = THREE.NormalBlending; this.smat.uniforms = this.mat.uniforms;
    this.smat.fragmentShader = `varying vec4 vC; void main(){ vec2 d = gl_PointCoord-0.5; float r = length(d); float a = smoothstep(0.5, 0.15, r); gl_FragColor = vec4(vC.rgb, vC.a*a*0.55); }`;
    this.smoke = new THREE.Points(sg, this.smat); this.smoke.frustumCulled = false; this.smoke.renderOrder = 4; scene.add(this.smoke);
    // rings & flashes
    this.rings = [];
    const ringGeo = new THREE.RingGeometry(0.7, 1, 40);
    for (let i = 0; i < 14; i++) {
      const m = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false }));
      m.visible = false; m.renderOrder = 6; scene.add(m); this.rings.push({ m, t: 0, d: 1, s: 1, active: false });
    }
    this.flashes = [];
    const starTex = makeStarTex();
    for (let i = 0; i < 10; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: starTex, color: 0xffffff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
      s.visible = false; s.renderOrder = 7; scene.add(s); this.flashes.push({ s, t: 0, d: 1, size: 1, active: false, rot: 0 });
    }
    this.beams = [];
    const beamGeo = new THREE.ConeGeometry(1, 1, 24, 1, true); beamGeo.translate(0, -0.5, 0);
    for (let i = 0; i < 4; i++) {
      const m = new THREE.Mesh(beamGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false }));
      m.visible = false; scene.add(m); this.beams.push({ m, t: 0, d: 1, active: false });
    }
    this.accents = [];
    this.accentCursor = 0;
    if (combat) {
      accentTextures ??= makeAccentTextures();
      const geometry = new THREE.PlaneGeometry(1, 1);
      for (let i = 0; i < ACCENT_LIMIT; i++) {
        const material = new THREE.MeshBasicMaterial({ map: accentTextures.impact, transparent: true, depthWrite: false, fog: false, toneMapped: false });
        const mesh = new THREE.Mesh(geometry, material);
        mesh.visible = false; mesh.renderOrder = 8; scene.add(mesh);
        this.accents.push({ mesh, age: 0, duration: 0, width: 0, height: 0, growth: 0, opacity: 0 });
      }
    }
  }
  setScale(px) { this.mat.uniforms.scale.value = px; }
  spawn(x, y, z, vx, vy, vz, r, g, b, life, size, grav = 0, drag = 0.0, grow = 0) {
    const i = this.cursor; this.cursor = (this.cursor + 1) % MAX;
    this.n = Math.max(this.n, i + 1);
    this.pos[i * 3] = x; this.pos[i * 3 + 1] = y; this.pos[i * 3 + 2] = z;
    this.vel[i * 3] = vx; this.vel[i * 3 + 1] = vy; this.vel[i * 3 + 2] = vz;
    this.base[i * 3] = r; this.base[i * 3 + 1] = g; this.base[i * 3 + 2] = b;
    this.life[i] = life; this.max[i] = life; this.s0[i] = size; this.grav[i] = grav; this.drag[i] = drag; this.grow[i] = grow;
  }
  burst(x, y, z, color, n, speed, life = 0.5, size = 0.35, opts = {}) {
    const c = new THREE.Color(color); const k = opts.bright ?? 2.2;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, e = (Math.random() - 0.5) * (opts.flat ? 0.6 : 2.4);
      const sp = speed * (0.35 + Math.random() * 0.75);
      const dir = opts.dir;
      let vx = Math.cos(a) * Math.cos(e) * sp, vy = Math.sin(a) * Math.cos(e) * sp, vz = Math.sin(e) * sp * 0.6;
      if (dir) { vx = vx * 0.45 + dir[0] * sp; vy = vy * 0.45 + dir[1] * sp; }
      this.spawn(x, y, z, vx, vy + (opts.up || 0), vz, c.r * k, c.g * k, c.b * k, life * (0.6 + Math.random() * 0.6), size * (0.6 + Math.random() * 0.8), opts.grav ?? 0, opts.drag ?? 3, opts.grow ?? -0.5);
    }
  }
  accent(kind, x, y, width, height, angle, color, duration, growth = 0.3, opacity = 1) {
    if (!this.accents.length) return;
    const a = this.accents.find(o => !o.mesh.visible) || this.accents[this.accentCursor++ % this.accents.length];
    a.age = 0; a.duration = duration; a.width = width; a.height = height; a.growth = growth; a.opacity = opacity;
    const m = a.mesh;
    m.position.set(x, y, kind === 'impact' || kind === 'guard' ? 1.55 : 1.25);
    m.scale.set(width, height, 1); m.rotation.z = angle;
    m.material.map = accentTextures[kind]; m.material.color.set(color); m.material.opacity = opacity;
    m.visible = true;
  }
  hitSpark(x, y, strength, color = '#ffffff', dir = null) {
    const power = Math.min(1, Math.max(0, (strength - 4) / 17));
    const a = dir ? Math.atan2(dir[1], dir[0]) : 0;
    this.accent('impact', x, y, 1.7 + power * 2.2, 1.35 + power * 1.2, a, color, 0.14 + power * 0.065, 0.24);
    this.accent('impact', x, y, 1.0 + power * 1.12, 0.72 + power * 0.55, a, '#fff8e8', 0.115 + power * 0.035, 0.18);
    this.burst(x, y, 0.95, color, Math.round(7 + power * 15), 7 + power * 13, 0.18 + power * 0.2, 0.18 + power * 0.11, { drag: 5, flat: true, bright: 1.8, dir });
    if (power > 0.5) this.ring(x, y, 0.9, 1.9 + power, 0.23, color);
  }
  guardSpark(x, y, angle, broken = false) {
    const color = broken ? '#ffe489' : '#8bf2ff', size = broken ? 3.3 : 2.1;
    this.accent('guard', x, y, size, size, angle, color, broken ? 0.32 : 0.2, broken ? 1 : 0.8);
    this.burst(x, y, 1, color, broken ? 20 : 8, broken ? 11 : 6, 0.23, 0.18, { flat: true, dir: [Math.cos(angle), Math.sin(angle)] });
  }
  launchStreak(x, y, dx, dy, color, speed) {
    const a = Math.atan2(dy, dx);
    this.accent('trail', x - dx * 0.75, y - dy * 0.75, Math.min(5.2, 1.8 + speed * 0.09), 0.9,
      a, color, 0.21, 0.2, 0.66);
  }
  dust(x, y, n = 8, color = '#d8c8b0', spread = 1) {
    const c = new THREE.Color(color);
    for (let i = 0; i < n; i++) {
      const d = (Math.random() - 0.5) * 2, j = this.scur; this.scur = (this.scur + 1) % this.SM;
      this.smokeLimit = Math.max(this.smokeLimit, j + 1);
      this.sp[j * 3] = x + d * 0.4 * spread; this.sp[j * 3 + 1] = y + 0.15; this.sp[j * 3 + 2] = (Math.random() - 0.5) * 1.2 + 0.3;
      this.sv[j * 3] = d * 3 * spread; this.sv[j * 3 + 1] = Math.random() * 1.6; this.sv[j * 3 + 2] = (Math.random() - 0.5);
      this.sbase[j * 3] = c.r; this.sbase[j * 3 + 1] = c.g; this.sbase[j * 3 + 2] = c.b;
      this.sl[j] = this.sm[j] = 0.5 + Math.random() * 0.35; this.s0s[j] = 0.5 + Math.random() * 0.4;
    }
  }
  trail(x, y, color, size = 0.6) {
    const c = new THREE.Color(color);
    this.spawn(x + (Math.random() - 0.5) * 0.3, y + (Math.random() - 0.5) * 0.3, 0.1, 0, 0, 0, c.r * 1.3, c.g * 1.3, c.b * 1.3, 0.45, size, 0, 0, -0.8);
    this.spawn(x, y, 0.15, (Math.random() - 0.5) * 2, (Math.random() - 0.5) * 2, 0, 1.2, 1.2, 1.2, 0.2, size * 0.45, 0, 0, -1);
  }
  fire(x, y, z, n = 4, scale = 1) {
    for (let i = 0; i < n; i++) {
      const hot = Math.random();
      this.spawn(x + (Math.random() - 0.5) * 0.5 * scale, y, z + (Math.random() - 0.5) * 0.4, (Math.random() - 0.5) * 1.2, 2 + Math.random() * 3 * scale, 0,
        1.9, 0.55 + hot * 0.6, 0.1 + hot * 0.12, 0.45 + Math.random() * 0.4, (0.3 + Math.random() * 0.3) * scale, 1.5, 1, -0.4);
    }
  }
  ring(x, y, z, size, dur, color, flat = false) {
    const r = this.rings.find(r => !r.active) || this.rings[0];
    r.active = true; r.t = 0; r.d = dur; r.s = size; r.m.visible = true; r.m.position.set(x, y, z);
    r.m.material.color.set(color).multiplyScalar(1.6);
    r.m.rotation.set(flat ? -Math.PI / 2 : 0, 0, 0);
    r.m.scale.setScalar(0.01);
  }
  flash(x, y, z, size, dur, color) {
    const f = this.flashes.find(f => !f.active) || this.flashes[0];
    f.active = true; f.t = 0; f.d = dur; f.size = size; f.s.visible = true; f.s.position.set(x, y, z);
    f.s.material.color.set(color).multiplyScalar(1.3); f.s.material.rotation = Math.random() * Math.PI;
  }
  explosion(x, y, r = 2.5, small = false) {
    const k = small ? 0.5 : 1;
    this.flash(x, y, 0.6, r * 2.2 * k, 0.22, '#ffd080');
    this.burst(x, y, 0.3, '#ffb040', Math.floor(60 * k), 13 * r / 2.5, 0.55, 0.55 * k, { drag: 3, bright: 1.6 });
    this.burst(x, y, 0.3, '#ff4010', Math.floor(40 * k), 8 * r / 2.5, 0.8, 0.45 * k, { drag: 2, bright: 1.4, up: 2 });
    this.ring(x, y, 0.2, r * 1.6, 0.35, '#ffa040');
    for (let i = 0; i < 3; i++) this.dust(x + (Math.random() - 0.5) * r, y - 0.2 + Math.random() * r * 0.5, Math.floor(6 * k), '#555050', 1.6 * k);
  }
  koBlast(x, y, dirx, diry, color, style = 'classic') {
    if (style === 'fireworks') {
      for (const c of ['#ff4a6a', '#ffd040', '#40c0ff', '#7dff9a', '#c070ff']) this.burst(x + dirx * 3 + (Math.random() - 0.5) * 3, y + diry * 3 + (Math.random() - 0.5) * 3, 0, c, 40, 14, 1.4, 0.4, { grav: 1.2, drag: 1.2, bright: 2.4 });
      this.ring(x, y, 0, 5, 0.5, '#ffffff');
    } else if (style === 'lightning') {
      const b = this.beams.find(b => !b.active) || this.beams[0];
      b.active = true; b.t = 0; b.d = 0.7; b.m.visible = true; b.m.position.set(x, y, 0); b.m.rotation.set(0, 0, Math.atan2(diry, dirx) + Math.PI / 2); b.m.material.color.set('#80c8ff').multiplyScalar(3.5);
      this.burst(x, y, 0, '#a0e0ff', 120, 30, 0.6, 0.4, { drag: 3, bright: 2.6, dir: [dirx, diry] });
      this.flash(x, y, 0.5, 9, 0.25, '#c0e8ff');
    } else if (style === 'confetti') {
      for (let i = 0; i < 140; i++) { const c = new THREE.Color().setHSL(Math.random(), 1, 0.6); const a = Math.atan2(diry, dirx) + (Math.random() - 0.5) * 1.6, sp = 6 + Math.random() * 16; this.spawn(x, y, (Math.random() - 0.5), Math.cos(a) * sp, Math.sin(a) * sp, (Math.random() - 0.5) * 4, c.r * 1.6, c.g * 1.6, c.b * 1.6, 1.6 + Math.random(), 0.25 + Math.random() * 0.2, 0.6, 1.4, 0); }
      this.ring(x, y, 0, 4, 0.5, color);
    } else if (style === 'voidburst') {
      this.burst(x, y, 0, '#8a3aff', 90, 3, 1.0, 0.7, { drag: 0.5, bright: 2.2, grow: 1.2 });
      this.burst(x, y, 0, '#1a0030', 50, 18, 0.8, 0.5, { drag: 2, bright: 1 });
      this.ring(x, y, 0, 7, 0.7, '#b060ff'); this.ring(x, y, 0, 4, 0.45, '#ffffff');
      this.flash(x, y, 0.5, 6, 0.3, '#a040ff');
    } else if (style === 'pixels') {
      for (let i = 0; i < 90; i++) { const c = new THREE.Color(color); const a = Math.atan2(diry, dirx) + (Math.random() - 0.5) * 2.2, sp = 4 + Math.random() * 18; this.spawn(x, y, 0, Math.cos(a) * sp, Math.sin(a) * sp, 0, c.r * 2, c.g * 2, c.b * 2, 1.2, 0.55, 2, 1.2, 0); }
      this.ring(x, y, 0, 5, 0.5, color);
    }
    if (style !== 'classic') return;
    const b = this.beams.find(b => !b.active) || this.beams[0];
    b.active = true; b.t = 0; b.d = 0.92; b.m.visible = true;
    b.m.position.set(x, y, 0);
    // cone points along -y local; orient so it extends toward the stage
    const ang = Math.atan2(diry, dirx);
    b.m.rotation.set(0, 0, ang + Math.PI / 2);
    b.m.material.color.set(color).multiplyScalar(2.8);
    this.accent('trail', x + dirx * 3.8, y + diry * 3.8, 10.5, 2.4, ang + Math.PI, color, 0.42, 0.3, 0.9);
    this.burst(x, y, 0, color, 76, 27, 0.86, 0.57, { drag: 1.7, bright: 2.2, flat: true, dir: [dirx, diry] });
    this.burst(x, y, 0, '#ffffff', 24, 16, 0.54, 0.38, { drag: 3, bright: 2, dir: [dirx, diry] });
    this.ring(x, y, 0, 5.6, 0.42, color);
  }
  update(dt) {
    let alive = 0, limit = 0, smokeLimit = 0;
    const p = this.pos, v = this.vel, col = this.col, sz = this.size;
    for (let i = 0; i < this.n; i++) {
      if (this.life[i] <= 0) { if (sz[i] !== 0) { sz[i] = 0; col[i * 4 + 3] = 0; } continue; }
      alive++;
      limit = i + 1;
      this.life[i] -= dt;
      const k = Math.max(0, this.life[i] / this.max[i]);
      const dr = Math.max(0, 1 - this.drag[i] * dt);
      v[i * 3] *= dr; v[i * 3 + 1] = v[i * 3 + 1] * dr - this.grav[i] * dt * 9; v[i * 3 + 2] *= dr;
      p[i * 3] += v[i * 3] * dt; p[i * 3 + 1] += v[i * 3 + 1] * dt; p[i * 3 + 2] += v[i * 3 + 2] * dt;
      col[i * 4] = this.base[i * 3]; col[i * 4 + 1] = this.base[i * 3 + 1]; col[i * 4 + 2] = this.base[i * 3 + 2];
      col[i * 4 + 3] = Math.min(1, k * 1.6);
      sz[i] = Math.max(0, this.s0[i] * (1 + this.grow[i] * (1 - k)));
    }
    this.n = limit;
    syncParticleBuffers(this.geo, limit);
    for (let j = 0; j < this.smokeLimit; j++) {
      if (this.sl[j] <= 0) { if (this.ss[j] !== 0) { this.ss[j] = 0; this.sc[j * 4 + 3] = 0; } continue; }
      smokeLimit = j + 1;
      this.sl[j] -= dt; const k = Math.max(0, this.sl[j] / this.sm[j]); const dr = Math.max(0, 1 - 3 * dt);
      this.sv[j * 3] *= dr; this.sv[j * 3 + 1] = this.sv[j * 3 + 1] * dr + dt * 0.6; this.sv[j * 3 + 2] *= dr;
      for (let a = 0; a < 3; a++) this.sp[j * 3 + a] += this.sv[j * 3 + a] * dt;
      this.sc[j * 4] = this.sbase[j * 3]; this.sc[j * 4 + 1] = this.sbase[j * 3 + 1]; this.sc[j * 4 + 2] = this.sbase[j * 3 + 2]; this.sc[j * 4 + 3] = k;
      this.ss[j] = this.s0s[j] * (1 + 1.5 * (1 - k));
    }
    this.smokeLimit = smokeLimit;
    syncParticleBuffers(this.sgeo, smokeLimit);
    for (const r of this.rings) {
      if (!r.active) continue; r.t += dt; const k = r.t / r.d;
      if (k >= 1) { r.active = false; r.m.visible = false; continue; }
      const e = 1 - Math.pow(1 - k, 3); r.m.scale.setScalar(0.2 + e * r.s); r.m.material.opacity = (1 - k);
    }
    for (const f of this.flashes) {
      if (!f.active) continue; f.t += dt; const k = f.t / f.d;
      if (k >= 1) { f.active = false; f.s.visible = false; continue; }
      f.s.scale.setScalar(f.size * (0.6 + k * 0.8)); f.s.material.opacity = 1 - k;
    }
    for (const b of this.beams) {
      if (!b.active) continue; b.t += dt; const k = b.t / b.d;
      if (k >= 1) { b.active = false; b.m.visible = false; continue; }
      const e = 1 - Math.pow(1 - Math.min(1, k * 4), 2);
      b.m.scale.set(2.4 * (1 - k) + 0.3, 40 * e, 2.4 * (1 - k) + 0.3); b.m.material.opacity = (1 - k);
    }
    for (const a of this.accents) {
      if (!a.mesh.visible) continue;
      a.age += dt;
      const t = a.age / a.duration;
      if (t >= 1) { a.mesh.visible = false; continue; }
      const scale = 1 + a.growth * t;
      a.mesh.scale.set(a.width * scale, a.height * scale, 1);
      a.mesh.material.opacity = a.opacity * (1 - t * t);
    }
    return alive;
  }
  clear() {
    this.life.fill(0); this.sl.fill(0);
    this.n = this.smokeLimit = this.cursor = this.scur = 0;
    this.geo.setDrawRange(0, 0); this.sgeo.setDrawRange(0, 0);
    for (const r of this.rings) { r.active = false; r.m.visible = false; }
    for (const f of this.flashes) { f.active = false; f.s.visible = false; }
    for (const b of this.beams) { b.active = false; b.m.visible = false; }
    for (const a of this.accents) a.mesh.visible = false;
  }
}

function syncParticleBuffers(geometry, count) {
  geometry.setDrawRange(0, count);
  if (!count) return;
  for (const attr of Object.values(geometry.attributes)) {
    attr.clearUpdateRanges();
    attr.addUpdateRange(0, count * attr.itemSize);
    attr.needsUpdate = true;
  }
}

function makeStarTex() {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
  const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grd.addColorStop(0, 'rgba(255,255,255,1)'); grd.addColorStop(0.15, 'rgba(255,255,255,0.8)'); grd.addColorStop(0.4, 'rgba(255,255,255,0.15)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 128, 128);
  g.globalCompositeOperation = 'lighter';
  g.translate(64, 64);
  for (let i = 0; i < 4; i++) {
    g.rotate(Math.PI / 4);
    const l = i % 2 ? 40 : 62;
    const gr = g.createLinearGradient(-l, 0, l, 0); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.5, 'rgba(255,255,255,0.95)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.beginPath(); g.moveTo(-l, 0); g.lineTo(0, -3.5); g.lineTo(l, 0); g.lineTo(0, 3.5); g.fill();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
