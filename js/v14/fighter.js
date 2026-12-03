// Block Brawl - fighter state machine, physics, moves, procedural animation
import * as THREE from '../../lib/three.module.min.js';
import { CHARS, buildChar, BASE_YAW } from '../characters.js';
import { SPECIALS, SPECIAL_POSES, VICTORY_POSES, MOVE_MODS, SPECIAL_LAND, SIGNATURE_VICTORY, GAMMOTH_CLAP } from '../v11/specials.js';
import { applyStrikeBody, motionFor, strikeShape } from '../v12/combat-motion.js';

import { articulate, lightCostume, readyPose, soleOffset, stridePose } from '../v13/articulation.js';

import { fitBody, hasFullBody } from './body-models.js';
import { sculptBox, inkCostume } from './sculpt.js';
import { colorPaintedKit } from './hero-sculpt.js';
import { signatureGuard, signatureStrike, carryStride, carriedWeapon, compactGuard, fighterPerformance, showcaseStance } from './hero-motion.js';
import { attackLimb, choreograph, shoulders, gammothGuard, gammothStride, gammothSpecial, reactToStrike } from './performance.js';
import { animateHands, animateCloth } from './hand-rig.js';
import { aimStrike, meetClap, strikePath } from './strike-contact.js';
import { dressDynamics } from './regalia.js';
import { bodyMotion, cycleLength, plantFeet } from './body-motion.js';
import { wardrobeFor } from './costumes.js';
import { costumeTexture } from './scenery.js';
import { shadeCostume } from '../v13/shading.js';

export const DT = 1 / 60;
export const PCOLORS = ['#ff3b4e', '#3b8bff', '#ffc93b', '#3bdc6e'];
const approach = (v, t, s) => (v < t ? Math.min(t, v + s) : Math.max(t, v - s));
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const easeOut = t => 1 - (1 - t) * (1 - t);
const easeOutBack = t => { const c1 = 1.9, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); };
const smooth = t => t * t * (3 - 2 * t);

function moveset(c) {
  const s = c.reach, h = c.h, w = c.w * 0.5;
  const m = {
    jab: { t: 15, hb: [{ f0: 3, f1: 5, x: w + 0.45 * s, y: 0.55 * h, r: 0.6 * s, dmg: 3.5, kb: 4.5, g: 0.35, a: 40 }], anim: 'jab', sfx: 'swing' },
    ftilt: { t: 32, hb: [{ f0: 9, f1: 13, x: w + 0.75 * s, y: 0.5 * h, r: 0.8 * s, dmg: 12, kb: 7, g: 1.8, a: 38 }], anim: 'fsmash', sfx: 'heavy', lunge: 4, strong: true },
    utilt: { t: 30, hb: [{ f0: 7, f1: 13, x: 0.25 * s, y: h + 0.15 * s, r: 0.85 * s, dmg: 10, kb: 7, g: 1.55, a: 88 }], anim: 'usmash', sfx: 'heavy', strong: true },
    dtilt: { t: 22, hb: [{ f0: 6, f1: 9, x: w + 0.6 * s, y: 0.3, r: 0.62 * s, dmg: 7, kb: 5.5, g: 0.95, a: 28 }], anim: 'dtilt', sfx: 'swing' },
    nair: { t: 30, air: 1, hb: [{ f0: 5, f1: 16, x: 0, y: 0.5 * h, r: w + 0.65 * s, dmg: 8, kb: 5.5, g: 1.0, a: 45, radial: 1 }], anim: 'nair', sfx: 'swing', land: 6 },
    fair: { t: 32, air: 1, hb: [{ f0: 9, f1: 13, x: w + 0.65 * s, y: 0.5 * h, r: 0.8 * s, dmg: 11, kb: 6, g: 1.55, a: 42 }], anim: 'fair', sfx: 'heavy', land: 8 },
    bair: { t: 28, air: 1, hb: [{ f0: 7, f1: 11, x: -(w + 0.6 * s), y: 0.5 * h, r: 0.78 * s, dmg: 12, kb: 7, g: 1.6, a: 140 }], anim: 'bair', sfx: 'heavy', land: 8 },
    uair: { t: 26, air: 1, hb: [{ f0: 6, f1: 11, x: 0.1, y: h + 0.1 * s, r: 0.85 * s, dmg: 9, kb: 6, g: 1.3, a: 85 }], anim: 'uair', sfx: 'swing', land: 6 },
    dair: { t: 36, air: 1, hb: [{ f0: 12, f1: 17, x: 0.1, y: -0.05, r: 0.8 * s + w * 0.4, dmg: 12, kb: 6, g: 1.3, a: -80 }], anim: 'dair', sfx: 'heavy', land: 12 },
  };
  if (MOVE_MODS[c.id]) MOVE_MODS[c.id](m, s, h, w);
  return m;
}

const N0 = { shoulderYaw: 0, wrist: 0, eL: 0, eR: 0, kL: 0, kR: 0, aRx: 0, aRz: 0, aLx: 0, aLz: 0, hx: 0, hy: 0, lLx: 0, lRx: 0, crouch: 0, spinY: 0, hd: 0, shift: 0, lift: 0, lean: 0, stretch: 0 };
const ANIMS = {
  jab: [{ aRx: 0.4, hy: 0.35 }, { aRx: -1.65, hy: -0.45, hx: 0.15, aLx: 0.3 }],
  fsmash: [{ aRx: -3.0, aLx: 0.6, hx: -0.28, hy: 0.55, lLx: 0.2 }, { aRx: -0.45, aLx: -0.7, hx: 0.5, hy: -0.45, lLx: -0.6, lRx: 0.55 }],
  usmash: [{ aRx: 0.5, aLx: 0.5, crouch: 0.45 }, { aRx: -3.15, aLx: -2.7, hx: -0.25, hd: -0.4 }],
  dtilt: [{ crouch: 0.6, aRx: 0.3, hx: 0.3 }, { crouch: 0.6, aRx: -1.35, hx: 0.55, aRz: -0.3, lRx: 0.6 }],
  nair: [{ aRz: -1.3, aLz: 1.3, lLx: -0.9, lRx: 0.9 }, { aRz: -1.3, aLz: 1.3, lLx: -0.9, lRx: 0.9, spinY: Math.PI * 2 }],
  fair: [{ aRx: -2.9, hx: -0.25, lLx: -0.3 }, { aRx: -0.2, hx: 0.55, lLx: -0.6, lRx: 0.4 }],
  bair: [{ aRx: -1.2, hy: -0.7 }, { aRx: 1.0, hy: 1.1, hx: -0.35, lRx: 1.1 }],
  uair: [{ aRx: -0.5, aLx: -0.5, lLx: 0.3 }, { aRx: -3.3, aLx: -3.0, hx: -0.4, hd: -0.5 }],
  dair: [{ aRx: -2.9, aLx: -2.2, hx: -0.38, hy: 0.22, lLx: 0.65, lRx: -1.65 },
    { aRx: 0.5, aLx: -0.75, hx: 0.48, hy: -0.26, hd: 0.28, lLx: 0.86, lRx: -0.06 }],
  throw: [{ aRx: -3.0, hx: -0.3, hy: 0.4 }, { aRx: -0.6, hx: 0.4, hy: -0.4, lLx: -0.5 }],
  blast: [{ aRx: -1.4, hx: -0.05 }, { aRx: -1.55, hx: -0.25, hd: -0.1 }],
};

const SIGNATURE_STRIKES = {
  blockjack: {
    ftilt: [{ aRx: -2.9, aLx: 0.5, hy: 0.65, hx: -0.25, crouch: 0.32, lRx: 0.3 },
      { aRx: -1.5, aLx: 0.2, hy: -0.5, hx: 0.5, lLx: -0.45, lRx: 0.35 }],
  },
  brimshell: {
    jab: [{ aRx: 0.6, aRz: -0.35, hy: 0.45, crouch: 0.38, lLx: -0.25, lRx: 0.22 },
      { aRx: -1.65, aRz: -0.12, aLx: 0.4, hx: 0.36, hy: -0.58, crouch: 0.15, lLx: -0.25, lRx: 0.22 }],
    ftilt: [{ aRx: -2.55, aRz: -0.85, aLx: 0.55, hy: 0.84, hx: -0.35, crouch: 0.5, lLx: -0.38, lRx: 0.36 },
      { aRx: -1.52, aRz: 0.4, aLx: 0.5, hy: -0.92, hx: 0.56, hd: -0.18, crouch: 0.3, lLx: -0.38, lRx: 0.36 }],
  },
  nebulo: {
    jab: [{ aRx: -0.38, hy: 0.4, crouch: 0.12, aLz: 0.38 },
      { aRx: -1.7, aRz: -0.28, aLx: 0.44, hy: -0.56, hx: 0.29, lRx: 0.25 }],
    ftilt: [{ aRx: -2.56, aRz: -0.75, aLx: -0.3, hy: 0.82, hx: -0.21, lLx: -0.28 },
      { aRx: -1.2, aRz: 0.47, aLz: 0.62, hy: -0.85, hx: 0.42, lLx: -0.57, lRx: 0.32 }],
    fair: [{ aRx: -2.4, aRz: -0.8, hy: 0.64, hx: -0.24, lLx: -0.58, lRx: 0.22 },
      { aRx: -1.55, aRz: 0.28, aLz: 0.78, hy: -0.62, hx: 0.46, lLx: -0.85, lRx: 0.45 }],
  },
};
const SWEEP_ANGLES = { jab: 0, ftilt: 0.18, dtilt: 0.05, utilt: 1.35, fair: 0.18, bair: 2.95, uair: 1.45, dair: -1.4 };
const ACTION_BUFFER = 7;
const READY_STATES = new Set(['idle', 'run', 'crouch', 'air']);
const BUFFER_STATES = new Set(['attack', 'special', 'landing', 'jumpsquat', 'hitstun', 'roll', 'airdodge', 'spotdodge']);
export const hasAction = input => input.attackP || input.specialP || input.jumpP || input.shieldP;

export class Fighter {
  constructor(game, slot, charId, cpu, level, cos = {}) {
    this.game = game; this.slot = slot; this.cpu = cpu; this.level = level; this.cos = cos;
    this.c = CHARS[charId]; this.id = charId;
    this.moves = moveset(this.c);
    this.motion = motionFor(this.c);
    this.baseSize = cos.size || 1; this.size = this.baseSize;
    this.buffs = { power: 0, speed: 0, giant: 0, star: 0, hammer: 0, barrier: 0 }; this.held = null;
    this.rig = buildChar(charId, cos, sculptBox, wardrobeFor(this.c, Boolean(game.showcase || game.portrait)));
    const fabric = costumeTexture();
    if (fabric) {
      this.rig.mats.matte.map = fabric;
      this.rig.mats.metal.map = fabric;
    }
    this.rig.mats.matte.envMapIntensity = 0.48;
    this.rig.mats.metal.metalness = 0.68;
    this.rig.mats.metal.roughness = 0.34;
    shadeCostume(this.rig, charId);
    lightCostume(this.rig, this.c.fx[1]);
    colorPaintedKit(this.rig, cos.skin, charId);
    if (!game.portrait || hasFullBody(charId)) articulate(this.rig,true,hasFullBody(charId));
    inkCostume(this.rig);
    fitBody(this.rig,this.c,cos);
    this.color = PCOLORS[slot];
    this.stocks = 3; this.kos = 0; this.falls = 0; this.dealt = 0;
    this.pose = { ...N0 };
    this.anim = { run: 0, t: Math.random() * 10, flip: 0, squash: 1, yaw: BASE_YAW, tilt: 0, alpha: 1, groundSpeed: 0 };
    this.prior = {};
    this.hurtPower = 0;
    this.queuedInput = null; this.queueLeft = 0;
    this.hitIds = new Set();
    // shield bubble
    const sh = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
      uniforms: { col: { value: new THREE.Color(this.color).multiplyScalar(1.6) }, k: { value: 1 } },
      vertexShader: `varying vec3 vN; varying vec3 vV; void main(){ vec4 mv = modelViewMatrix*vec4(position,1.0); vN = normalize(normalMatrix*normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix*mv; }`,
      fragmentShader: `uniform vec3 col; uniform float k; varying vec3 vN; varying vec3 vV; void main(){ float f = 1.0-abs(dot(vN,vV)); f = pow(f,2.2); gl_FragColor = vec4(col*(0.18+f*1.4)*k, 1.0); }`,
    }));
    sh.visible = false; this.shieldMesh = sh; this.rig.root.add(sh); sh.position.y = this.c.h * 0.5;
    // respawn halo
    const halo = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.7, 0.12, 24), new THREE.MeshBasicMaterial({ color: new THREE.Color(this.color).multiplyScalar(2), toneMapped: false, transparent: true, opacity: 0.9 }));
    halo.visible = false; this.halo = halo; this.rig.root.add(halo); halo.position.y = -0.08;
    this.reset(0, 0, 1);
  }
  get h() { return this.c.h * this.size; }
  get w() { return this.c.w * this.size; }
  get weight() { return this.c.weight * this.size * (this.buffs.giant ? 1.25 : 1) * (this.boss ? 1.6 : 1); }
  get spd() { return (this.buffs.speed ? 1.45 : 1) * (this.painted > 0 ? 0.6 : 1); }
  get powerMul() { return (this.buffs.power ? 1.5 : 1) * (this.buffs.giant ? 1.3 : 1) * (this.boss ? 1.25 : 1) * (this.c.rage ? 1 + Math.min(0.25, this.pct / 600) : 1); }
  get dead() { return this.state === 'dead'; }
  get out() { return this.stocks <= 0 && this.state === 'dead'; }
  reset(x, y, facing) {
    Object.assign(this, { x, y, vx: 0, vy: 0, kbx: 0, kby: 0, facing, grounded: false, plat: null, jumps: this.c.jumps, pct: 0,
      state: 'air', stateT: 0, move: null, moveKey: null, invuln: 0, shieldHP: 100, hitstun: 0, launched: false, fastFall: false,
      dropT: 0, ledgeCD: 0, upUsed: false, airDodged: false, rushUsed: false, blinkUsed: false, lag: 0, spec: null, specData: {},
      lastHitter: null, lastHitT: 0, hitFlash: 0, hurtX: 0, hurtY: 0, noGrav: false, respawnT: 0, victory: false, ledgeSide: 0, shieldStun: 0, helplessT: 0, held: null, combo: 0, comboT: 0, painted: 0, webbed: 0 });
    if (this.buffs) for (const k in this.buffs) this.buffs[k] = 0;
    this.size = this.baseSize || 1;
    this.anim.yaw = facing * BASE_YAW; this.anim.tilt = 0; this.anim.flip = 0;
    this.anim.alpha = 1; this.anim.groundSpeed = 0; this.anim.accel=0; this.anim.contactBlend=0; this.anim.impact=0; this.anim.squash = 1;
    this.hurtPower = 0; this.hurtFrame = -1; this.strikeContact = null; this.queuedInput = null; this.queueLeft = 0;
    this.edgeJump = 0; this.landingJump = 0; this.stridePhase = 0;
    this.jabBeat=0;this.jabRest=0;this.introFrame=null;
    Object.assign(this.pose, N0);
    this.renderX = x; this.renderY = y; this.captureRenderState();
    this.rig.root.visible = true;
  }
  setState(s) {
    if(s!=='idle' && s!=='attack'){this.jabRest=0;this.jabBeat=0;}
    if (s !== 'attack') this.strikeContact = null;
    this.state=s;this.stateT=0;
  }
  captureRenderState() {
    const p = this.prior;
    p.stride = this.stridePhase; p.x = this.x; p.y = this.y; p.state = this.state; p.frame = this.stateT;
  }
  samplePosition(alpha) {
    const p = this.prior;
    // Respawns and teleports have separate effects and must appear at their final position.
    const continuous = Math.abs(this.x - p.x) < 2 && Math.abs(this.y - p.y) < 2 && (this.state !== 'respawn' || p.state === 'respawn');
    this.renderX = continuous ? lerp(p.x, this.x, alpha) : this.x;
    this.renderY = continuous ? lerp(p.y, this.y, alpha) : this.y;
  }
  bufferAction(inp) {
    if (this.cpu || this.dead || this.state === 'respawn' || this.state === 'grabbed' || !hasAction(inp)) return;
    this.queuedInput = inp;
    this.queueLeft = ACTION_BUFFER;
  }
  resolveAction(inp) {
    if (this.cpu) return inp;
    if (this.queueLeft > 0 && --this.queueLeft === 0) this.queuedInput = null;
    if (BUFFER_STATES.has(this.state)) {
      this.bufferAction(inp);
      return inp;
    }
    if (!READY_STATES.has(this.state)) {
      this.queuedInput = null; this.queueLeft = 0;
      return inp;
    }
    const queued = this.queuedInput;
    if (!queued) return inp;
    this.queuedInput = null; this.queueLeft = 0;
    if (hasAction(inp)) return inp;
    return { ...inp, x: queued.x, y: queued.y, attackP: queued.attackP, specialP: queued.specialP,
      jumpP: queued.jumpP, shieldP: queued.shieldP, shieldH: queued.attackP ? queued.shieldH : inp.shieldH };
  }

  // ------------------------------------------------------------ update
  update(inp) {
    const g = this.game, c = this.c;
    // Hold both sides on the same contact frame regardless of update order.
    if (this.state === 'hitstun' && this.hurtFrame === g.frame) {
      this.bufferAction(inp);
      return;
    }
    inp = this.resolveAction(inp);
    this.anim.t += DT;
    if (this.landingJump > 0) this.landingJump--;
    if (this.state !== 'air') this.edgeJump = 0;
    if (hasAction(inp)) this.landingJump = 0;
    if (this.hitFlash > 0) this.hitFlash--;
    if (this.webbed > 0) this.webbed--;
    if (this.state === 'dead') {
      if (this.stocks > 0 && --this.respawnT <= 0) this.respawn();
      return;
    }
    if (this.invuln > 0) this.invuln--;
    if (this.ledgeCD > 0) this.ledgeCD--;
    if (this.dropT > 0) this.dropT--;
    if (this.shieldStun > 0) this.shieldStun--;
    if(this.jabRest>0 && this.state!=='attack')this.jabRest--;
    this.stateT++;
    this.noGrav = false; this.armor = false;
    if (this.painted > 0) {
      // sticky paint (Nebulo): slows movement and drips while it lasts
      this.painted--;
      if (this.painted % 9 === 0) g.fx.burst(this.x, this.y + this.h * 0.35, 0.2, this.painted % 18 ? '#ff6fd8' : '#7fe8ff', 2, 1.5, 0.5, 0.22, { grav: 2 });
    }
    this.tickBuffs();
    if (this.state !== 'shield') this.shieldHP = Math.min(100, this.shieldHP + 0.14);
    const f = this.stateT;

    switch (this.state) {
      case 'respawn':
        this.vx = this.vy = 0; this.x = this.spawnX; this.y = this.spawnY; this.noGrav = true; this.invuln = Math.max(this.invuln, 100);
        if (f > 150 || (f > 20 && (Math.abs(inp.x) > 0.5 || inp.jumpP || inp.attackP || inp.y < -0.5))) { this.setState('air'); this.halo.visible = false; this.invuln = 100; }
        break;
      case 'idle': case 'run': case 'crouch':
        this.groundControl(inp); break;
      case 'jumpsquat':
        this.vx *= 0.85;
        if (f >= 3) {
          const short = !inp.jumpH;
          this.vy = c.jump * (short ? 0.72 : 1); this.grounded = false; this.plat = null; this.setState('air');
          if (Math.abs(inp.x) > 0.3) this.vx = inp.x * c.air * 1.05;
          g.sfx('jump'); g.fx.dust(this.x, this.y, 7); this.anim.squash = 1.24;
        }
        break;
      case 'landing':
        this.vx *= 0.8;
        if (f >= this.lag) this.setState('idle');
        break;
      case 'air':
        this.airControl(inp); this.tryLedge(); break;
      case 'helpless':
        this.airDrift(inp, 0.6); this.tryLedge(); this.helplessT++; break;
      case 'attack':
        this.updateAttack(inp); break;
      case 'special':
        this.updateSpecial(inp); break;
      case 'hitstun':
        if (f >= this.hitstun) { this.launched = false; this.setState(this.grounded ? 'idle' : 'air'); }
        if (this.launched && !this.grounded && f <= 24 && f % 3 === 0) {
          const speed = Math.hypot(this.kbx, this.kby);
          if (speed > 7) g.fx.launchStreak(this.x, this.y + this.h * 0.52, this.kbx / speed, this.kby / speed, this.color, speed);
        }
        if (!this.grounded && f > 10) this.tryLedge();
        break;
      case 'shield':
        this.updateShield(inp); break;
      case 'grab':
        this.vx *= 0.8; this.updateGrab(inp); break;
      case 'grabbed': {
        const gb = this.grabber;
        if (!gb || gb.state !== 'grab' || gb.grabbed !== this) { this.setState('air'); this.grabber = null; break; }
        if (inp.attackP || inp.jumpP || inp.specialP || Math.abs(inp.x) > 0.8) this.mashT = (this.mashT || 0) + 1;
        if (f > 90 + this.pct * 0.4 - (this.mashT || 0) * 6) { gb.grabbed = null; gb.setState('idle'); this.setState('air'); this.vx = -gb.facing * -4; this.grabber = null; this.mashT = 0; }
        return this.postMove();
      }
      case 'roll': {
        const d = this.rollDir; const k = f / 22;
        this.vx = d * 9 * Math.sin(Math.PI * Math.min(1, k)) * 1.2;
        if (this.plat && this.plat.main) { const m = this.plat; const lim = 0.3; if (this.x + this.vx * DT < m.x0 + lim || this.x + this.vx * DT > m.x1 - lim) this.vx = 0; }
        this.invuln = f > 3 && f < 17 ? 2 : this.invuln;
        if (f >= 22) { this.facing = -d; this.setState('idle'); }
        break;
      }
      case 'spotdodge':
        this.vx = 0; if (f > 3 && f < 16) this.invuln = 2; if (f >= 20) this.setState('idle'); break;
      case 'airdodge': {
        if (f < 14 && this.adx !== undefined) { this.noGrav = !!(this.adx || this.ady); const k = 1 - f / 14; this.vx = this.adx * 13 * k; this.vy = this.ady * 13 * k; }
        if (f > 2 && f < 18) this.invuln = 2;
        if (f >= 28) this.setState('air');
        this.tryLedge();
        break;
      }
      case 'ledge':
        this.updateLedge(inp); return this.postMove();
      case 'climb': {
        const k = Math.min(1, f / 14), m = g.stage.main, ex = this.ledgeSide < 0 ? m.x0 : m.x1;
        this.x = lerp(ex + this.ledgeSide * (this.w * 0.5 + 0.05), ex - this.ledgeSide * (this.w * 0.5 + 0.25), smooth(k));
        this.y = lerp(m.top - this.h * 0.85, m.top, easeOut(k)); this.vx = this.vy = 0;
        if (f >= 15) { this.grounded = true; this.plat = m; this.y = m.top; this.setState('idle'); }
        return this.postMove();
      }
      case 'dizzy':
        this.vx *= 0.9; if (f >= 160) { this.setState('idle'); this.shieldHP = 40; }
        if (f % 10 === 0) g.fx.burst(this.x, this.y + this.h + 0.3, 0.3, '#ffe060', 2, 2, 0.6, 0.3, { drag: 1 });
        break;
    }
    const beforeStep=this.x;
    this.physics();
    if (this.grounded && this.state === 'run') {
      const distance=Math.abs(this.x-beforeStep-(this.plat?.dx||0));
      const previousPlant = Math.floor(this.stridePhase / Math.PI);
      this.stridePhase += distance * 2*Math.PI / (cycleLength(this)*this.size);
      if (Math.floor(this.stridePhase / Math.PI) !== previousPlant) this.game.footfall(this);
    }
    const delta=clamp((this.vx-this.anim.groundSpeed)/(this.c.run*.23),-1,1);
    this.anim.accel=lerp(this.anim.accel,delta,.34);
    this.anim.groundSpeed=this.vx;
    this.postMove();
  }
  tickBuffs() {
    const b = this.buffs, g = this.game;
    for (const k in b) if (b[k] > 0) { b[k]--; if (b[k] === 0) this.onBuffEnd(k); }
    const tgt = this.baseSize * (b.giant ? 1.6 : 1);
    this.size += (tgt - this.size) * 0.12;
    if (b.star > 0) { this.invuln = Math.max(this.invuln, 2); this.contactHit({ r: 0.2, dmg: 10, kb: 8, g: 0.9, a: 50 }, 'star'); }
    if (b.hammer > 0) {
      if (this.stateT % 18 === 0) this.hitIds.clear();
      if (['idle', 'run', 'air', 'crouch', 'landing'].includes(this.state)) {
        const hx = this.x + this.facing * (this.w * 0.5 + 0.9), hy = this.y + this.h * 0.7;
        g.hitCheck(this, { r: 1.0, dmg: 14, kb: 9.5, g: 1.4, a: 50, weak: 1 }, hx, hy, this.facing);
        if (this.stateT % 18 === 9) g.sfx('swing');
      }
    }
    if (this.comboT > 0 && --this.comboT === 0) { this.combo = 0; this.comboShow = 0; }
  }
  contactHit(hb, tag) {
    const g = this.game;
    if (this.stateT % 12 === 0) this.hitIds.clear();
    g.hitCheck(this, { ...hb, r: Math.max(this.w * 0.5, this.h * 0.5) + 0.25, weak: 1 }, this.x, this.y + this.h * 0.5, 0);
  }
  onBuffEnd(k) { if (k === 'hammer') this.game.setHammer(this, false); }
  postMove() {
    const b = this.game.stage.blast;
    if (this.x < -b.x || this.x > b.x || this.y < b.bottom || this.y > b.top) this.game.ko(this);
  }

  // ------------------------------------------------------------ ground / air control
  itemAction(inp) {
    if (this.held && (inp.attackP || inp.specialP)) { this.game.throwHeld(this, inp); return true; }
    if (this.buffs.hammer && (inp.attackP || inp.specialP)) return true;
    return false;
  }
  groundControl(inp) {
    const c = this.c, g = this.game;
    if (this.itemAction(inp)) return;
    if (inp.specialP) return this.doSpecial(inp);
    if (inp.attackP && inp.shieldH) return this.doGrab();
    if (inp.attackP) return this.doAttack(inp);
    if (inp.jumpP) return this.setState('jumpsquat');
    if (inp.shieldH || inp.shieldP) { this.setState('shield'); this.vx *= 0.3; return; }
    if (inp.y < -0.65 && inp.downTap && this.plat && this.plat.soft) { this.grounded = false; this.plat = null; this.dropT = 14; this.y -= 0.05; this.setState('air'); return; }
    if (inp.y < -0.65 && Math.abs(inp.x) < 0.5) { this.vx = approach(this.vx, 0, 1.2); if (this.state !== 'crouch') this.setState('crouch'); return; }
    if (Math.abs(inp.x) > 0.2) {
      const turned = Math.sign(inp.x) !== this.facing;
      if (turned && Math.abs(this.vx) > c.run * 0.55) {
        g.fx.dust(this.x, this.y, 5, '#ceb9a9', 0.85);
        this.anim.squash = Math.min(this.anim.squash, 0.93);
      }
      this.facing = Math.sign(inp.x);
      const pressure=clamp((Math.abs(inp.x)-.2)/.8,0,1);
      const target=this.facing*c.run*this.spd*(.09+.91*pressure*(.62+.38*pressure));
      // Brake until velocity actually crosses zero, including the frames after facing flips.
      const reverse = this.vx * target < 0;
      this.vx = approach(this.vx, target, c.run * this.spd * (reverse ? 0.42 : 0.24));
      if (this.state !== 'run') { this.setState('run'); if (Math.abs(inp.x) > 0.75) g.fx.dust(this.x, this.y, 4); }
    } else {
      this.vx = approach(this.vx, 0, c.run * 0.14);
      if (this.vx === 0 && this.state !== 'idle') this.setState('idle');
    }
  }
  airDrift(inp, k = 1) {
    const c = this.c;
    this.vx = approach(this.vx, inp.x * c.air * k * this.spd, c.air * 0.09 * this.spd);
    if (inp.y < -0.7 && this.vy + this.kby < 1.5 && !this.fastFall && this.state !== 'helpless') { this.fastFall = true; if (this.vy > -c.fall) this.vy = -c.fall * 1.2; }
  }
  airControl(inp) {
    const c = this.c, g = this.game;
    if (this.itemAction(inp)) return;
    if (inp.specialP) return this.doSpecial(inp);
    if (inp.attackP) return this.doAttack(inp);
    if (this.edgeJump > 0) {
      this.edgeJump--;
      if (inp.jumpP) {
        this.edgeJump = 0; this.vy = c.jump * (inp.jumpH ? 1 : 0.72); this.fastFall = false;
        this.anim.squash = 1.18; g.sfx('jump');
        return;
      }
    }
    if (!this.cpu && inp.jumpP && !this.jumps && this.vy <= 0) this.landingJump = ACTION_BUFFER;
    if (inp.jumpP && this.jumps > 0) {
      this.jumps--; this.vy = c.dj; this.kby = Math.max(0, this.kby * 0.3); this.kbx *= 0.5; this.fastFall = false; this.anim.flip = 1;
      if (Math.abs(inp.x) > 0.3) { this.vx = inp.x * c.air; this.facing = Math.sign(inp.x); }
      g.sfx('djump'); g.fx.ring(this.x, this.y + 0.1, 0, 1.6, 0.3, '#ffffff', true); this.anim.squash = 1.2;
      return;
    }
    if (inp.shieldP && !this.airDodged) {
      this.airDodged = true; this.setState('airdodge');
      const m = Math.hypot(inp.x, inp.y);
      if (m > 0.35) { this.adx = inp.x / m; this.ady = inp.y / m; this.fastFall = false; } else { this.adx = 0; this.ady = 0; }
      g.sfx('swing');
      return;
    }
    this.airDrift(inp);
  }

  // ------------------------------------------------------------ attacks
  doAttack(inp) {
    const ax = Math.abs(inp.x), ay = Math.abs(inp.y);
    let key;
    if (this.grounded) {
      if (inp.y > 0.55 && ay > ax) key = 'utilt';
      else if (inp.y < -0.55 && ay > ax) key = 'dtilt';
      else if (ax > 0.55) { this.facing = Math.sign(inp.x); key = 'ftilt'; }
      else key = 'jab';
      this.vx *= 0.3;
    } else {
      if (inp.y > 0.55 && ay > ax) key = 'uair';
      else if (inp.y < -0.55 && ay > ax) key = 'dair';
      else if (ax > 0.5) key = Math.sign(inp.x) === this.facing ? 'fair' : 'bair';
      else key = 'nair';
    }
    this.jabBeat=key==='jab' && this.jabRest>0 ? (this.jabBeat+1)%3 : 0;
    this.jabRest=key==='jab' ? 12 : 0;
    this.strikeContact = null;
    this.attackEntry = { ...this.pose };
    this.moveKey = key; this.move = this.moves[key]; this.hitIds.clear(); this.setState('attack');
  }
  updateAttack(inp) {
    const m = this.move, f = this.stateT, g = this.game;
    if (this.grounded) this.vx = approach(this.vx, 0, 0.9);
    else this.airDrift(inp, 0.8);
    if (m.lunge && f === m.hb[0].f0 - 2) this.vx = this.facing * m.lunge * 2;
    const first = m.hb[0];
    if (f === first.f0 - 1) g.sfx(m.sfx === 'spin' ? m.sfx : this.motion.sound, m.strong ? 0.88 : 0.48);
    const sz = this.size;
    if (f === first.f0) {
      const x = this.x + first.x * sz * this.facing, y = this.y + first.y * sz;
      const reach = first.r * sz;
      if (first.radial) {
        g.fx.ring(x, y, 0.85, reach * 1.32, 0.18, this.c.fx[1], true);
      } else if (!this.strikeGuide) {
        const sweep = SWEEP_ANGLES[this.moveKey] ?? 0, angle = this.facing > 0 ? sweep : Math.PI - sweep;
        const quick = this.moveKey === 'jab';
        g.fx.accent(quick ? 'trail' : this.motion.trail, x, y,
          reach * (quick ? 1.7 : 2.35), reach * (quick ? 0.58 : 1.28), angle, this.c.fx[1],
          quick ? 0.10 : 0.13, 0.22, quick ? 0.47 : 0.60);
      }
    }
    if (m.armor && f >= m.armor[0] && f <= m.armor[1]) this.armor = true;
    if (m.rehit && f % m.rehit === 0) this.hitIds.clear();
    if (m.onFrame) m.onFrame(this, f, g);
    for (const hb of m.hb) if (f >= hb.f0 && f <= hb.f1) g.hitCheck(this, sz === 1 ? hb : { ...hb, r: hb.r * sz }, this.x + hb.x * sz * this.facing, this.y + hb.y * sz, hb.radial ? 0 : this.facing, !hb.radial);
    if (f >= m.t) this.setState(this.grounded ? 'idle' : 'air');
  }

  // ------------------------------------------------------------ specials
  doSpecial(inp) {
    const up = inp.y > 0.5 && inp.y > Math.abs(inp.x) * 0.7;
    const down = !up && this.c.dSpecial && inp.y < -0.5 && -inp.y > Math.abs(inp.x) * 0.7;
    if (up) { if (this.upUsed) return; this.upUsed = true; this.spec = 'up'; }
    else if (down) { this.spec = 'down'; }
    else { this.spec = 'n'; if (Math.abs(inp.x) > 0.3) this.facing = Math.sign(inp.x); }
    this.specData = { dirx: inp.x, diry: inp.y, startGround: this.grounded };
    this.hitIds.clear(); this.setState('special');
  }
  doGrab() {
    this.setState('grab'); this.grabbed = null; this.vx *= 0.2;
  }
  updateGrab(inp) {
    const g = this.game, f = this.stateT;
    if (!this.grabbed) {
      if (f >= 4 && f <= 8) {
        const gx = this.x + this.facing * (this.w * 0.5 + 0.45 * (this.c.grabReach || 1)), gy = this.y + this.h * 0.5;
        for (const t of g.fighters) {
          if (t === this || t.state === 'dead' || t.invuln > 0 || t.state === 'ledge' || t.state === 'respawn') continue;
          if (Math.abs(t.x - gx) < 0.55 * (this.c.grabReach || 1) + t.w * 0.5 && gy > t.y - 0.3 && gy < t.y + t.h + 0.3) { this.grabbed = t; t.setState('grabbed'); t.grabber = this; t.vx = t.vy = t.kbx = t.kby = 0; g.sfx('land'); this.stateT = 0; break; }
        }
      }
      if (!this.grabbed && f >= 24) this.setState('idle');
      return;
    }
    const t = this.grabbed;
    if (t.state !== 'grabbed') { this.grabbed = null; this.setState('idle'); return; }
    t.x = this.x + this.facing * (this.w * 0.5 + t.w * 0.5 + 0.1); t.y = this.y; t.facing = -this.facing;
    if (f % 20 === 10 && inp.attackP) { t.pct += 2; g.fx.hitSpark(t.x, t.y + t.h * 0.5, 2, this.c.fx[0]); g.sfx('hit', 0.1); }
    let dir = 0, a = 0;
    if (inp.y > 0.5) { dir = this.facing; a = 88; } else if (inp.y < -0.5) { dir = this.facing; a = 70; } else if (Math.abs(inp.x) > 0.5) { dir = Math.sign(inp.x); a = 40; }
    if (!dir && f > 70) { dir = this.facing; a = 45; }
    if (dir) {
      t.setState('air'); t.grabber = null; this.grabbed = null; this.facing = dir; this.hitIds.clear();
      g.hitCheck(this, { r: 3, dmg: 9, kb: 8, g: 1.25, a }, t.x, t.y + t.h * 0.5, dir);
      g.sfx('throw'); this.setState('attack'); this.move = this.moves.ftilt; this.moveKey = 'ftilt'; this.stateT = 14;
    }
  }
  toHelpless() { if (this.grounded) this.setState('idle'); else { this.setState('helpless'); this.helplessT = 0; } }
  specialAccent(kind, x, y, reach = this.w) {
    if (this.state !== 'special' || this.specData.cueFrame != null) return;
    this.specData.cueFrame = this.stateT;
    const color = this.c.fx[1];
    const size = clamp(reach, 0.65, 1.6);
    if (this.id === 'gammoth' && this.spec === 'n') return; // The palms emit their own shockwave.
    if (kind === 'burst') {
      this.game.fx.ring(x, y, 0.85, size * 1.9, 0.22, color);
      return;
    }
    const rising = kind === 'rise' || this.spec === 'up';
    const angle = rising ? Math.PI / 2 : this.facing > 0 ? 0.18 : Math.PI - 0.18;
    this.game.fx.accent(rising || kind === 'cast' ? 'trail' : this.motion.trail, x, y,
      size * 2.65, size * (rising ? 1.04 : 1.52), angle, color, 0.19, 0.2, 0.7);
  }
  updateSpecial(inp) {
    const f = this.stateT, c = this.c, g = this.game, S = this.specData, id = c.id, up = this.spec === 'up';
    const H = (hb, x = this.x + hb.x * this.facing, y = this.y + hb.y, dir = this.facing) => {
      this.specialAccent(hb.radial && !up ? 'burst' : 'strike', x, y, hb.r);
      return g.hitCheck(this, hb, x, y, dir);
    };
    const drift = (k = 0.7) => { this.vx = approach(this.vx, inp.x * c.air * k, c.air * 0.08); };
    if (this.grounded && !up) this.vx = approach(this.vx, 0, 0.8);
    const launchUp = (v, vx = inp.x * 3) => {
      this.specialAccent('rise', this.x, this.y + this.h * 0.42);
      this.vy = v; this.vx = vx; this.kbx = this.kby = 0; this.grounded = false; this.plat = null; this.fastFall = false;
    };

    if (SPECIALS[id]) { SPECIALS[id](this, inp, f, up, S, { H, drift, launchUp }); return; }
    if (id === 'blockjack') {
      if (!up) {
        if (f === 11) {
          g.spawnProjectile(this, 'block'); g.sfx('blockCast');
        }
        if (!this.grounded) { drift(0.6); if (f < 14 && this.vy < 0) this.vy *= 0.85; }
        if (f >= 30) this.setState(this.grounded ? 'idle' : 'air');
      } else {
        if (f < 6) { this.vx *= 0.7; if (!this.grounded) { this.noGrav = true; this.vy = 0; } }
        if (f === 6) {
          launchUp(20); g.sfx('break'); g.pillarFx(this);
          g.fx.ring(this.x, this.y + 0.13, 0, 2.1 * this.size, 0.24, '#bafb94', true);
        }
        if (f >= 6 && f <= 14) H({ x: 0, y: 0.3, r: 1.0, dmg: 7, kb: 6, g: 0.8, a: 80 }, this.x, this.y + 0.4, 0);
        if (f > 6) drift(0.75);
        if (f >= 32) this.toHelpless();
      }
    } else if (id === 'bristle') {
      if (!up) {
        const airRush = !S.startGround;
        if (f === 1 && airRush) { S.weak = this.rushUsed; this.rushUsed = true; }
        if (f < 8) { this.vx *= 0.75; if (airRush) { this.noGrav = !S.weak; if (!S.weak) this.vy *= 0.6; } }
        if (f === 8) g.sfx('rush');
        if (f >= 8 && f < 30 && !S.hit) {
          this.vx = this.facing * (S.weak ? 8 : 15.5);
          if (airRush && !S.weak) { this.noGrav = true; this.vy = 0; }
          if (f % 2 === 0) { g.fx.trail(this.x - this.facing * 0.5, this.y + this.h * 0.45, '#ffcc40', 0.6); if (this.grounded) g.fx.dust(this.x, this.y, 2); }
          if (H({ x: this.w * 0.5 + 0.35, y: this.h * 0.5, r: 0.85, dmg: 12, kb: 8, g: 1.35, a: 35 })) S.hit = true;
        }
        if (f >= 30 || S.hit) { this.vx = approach(this.vx, 0, 1.2); }
        if (f >= 44 || (S.hit && f >= 30)) this.setState(this.grounded ? 'idle' : 'air');
        if (S.hit && !S.endSet) { S.endSet = true; this.stateT = Math.max(this.stateT, 30); }
      } else {
        if (f < 5) { this.vx *= 0.7; this.noGrav = true; this.vy = 0; }
        if (f === 5) { launchUp(16.5); g.sfx('spin'); }
        if (f > 5 && f < 34) { drift(0.8); if (f % 6 === 0) this.hitIds.clear(); H({ x: 0, y: this.h * 0.5, r: 1.15, dmg: 2, kb: 3.5, g: 0, a: 92, weak: 1 }, this.x, this.y + this.h * 0.55, 0); if (f % 5 === 0) g.sfx('swing'); }
        if (f === 34) this.hitIds.clear();
        if (f >= 34 && f <= 37) H({ x: 0, y: this.h * 0.6, r: 1.3, dmg: 5, kb: 7.5, g: 1.25, a: 70 }, this.x, this.y + this.h * 0.6, 0);
        if (f >= 44) this.toHelpless();
      }
    } else if (id === 'voidwalker') {
      const dist = up ? 6.8 : 4.6;
      if (f === 1 && !up && !S.startGround) { S.fizzle = this.blinkUsed; this.blinkUsed = true; }
      if (f < 10) { this.noGrav = true; this.vx *= 0.6; this.vy *= 0.5; this.anim.alpha = 1 - f / 10; if (f > 2) this.invuln = Math.max(this.invuln, 3); if (f % 2 === 0) g.fx.burst(this.x, this.y + this.h * 0.5, 0.2, '#b05cff', 4, 4, 0.5, 0.35); }
      if (f === 10) {
        let dx = S.dirx, dy = S.diry; const m = Math.hypot(dx, dy);
        if (m < 0.35) { dx = up ? 0 : this.facing; dy = up ? 1 : 0; } else { dx /= m; dy /= m; }
        if (up && dy < 0.2) dy = 0.2;
        const d = S.fizzle ? 0 : dist;
        g.fx.burst(this.x, this.y + this.h * 0.5, 0.2, '#c070ff', 26, 9, 0.6, 0.5); g.fx.ring(this.x, this.y + this.h * 0.5, 0.2, 2.2, 0.3, '#b05cff');
        let nx = this.x + dx * d, ny = this.y + dy * d;
        const mn = g.stage.main;
        if (nx > mn.x0 - this.w * 0.5 && nx < mn.x1 + this.w * 0.5 && ny < mn.top && ny > mn.bottom - this.h) ny = mn.top;
        if (S.startGround && Math.abs(dy) < 0.3 && this.plat) ny = this.plat.y;
        this.x = nx; this.y = ny; this.grounded = false; this.plat = null; this.vx = dx * 3; this.vy = up ? 3 : 0; this.kbx = this.kby = 0;
        if (Math.abs(dx) > 0.2) this.facing = Math.sign(dx);
        g.sfx('tele'); g.fx.burst(this.x, this.y + this.h * 0.5, 0.2, '#e08bff', 36, 11, 0.7, 0.55); g.fx.flash(this.x, this.y + this.h * 0.5, 0.4, 4, 0.25, '#b05cff');
      }
      if (f > 10) { this.anim.alpha = Math.min(1, (f - 10) / 5); }
      if (f >= 10 && f <= 14 && !S.fizzle) H({ x: 0, y: this.h * 0.5, r: 1.35, dmg: up ? 7 : 9, kb: 7, g: 1.2, a: 55 }, this.x, this.y + this.h * 0.5, 0);
      if (f >= 30) { this.anim.alpha = 1; if (up) this.toHelpless(); else this.setState(this.grounded ? 'idle' : 'air'); }
    } else if (id === 'gogo') {
      if (!up) {
        if (f === 8) { g.spawnProjectile(this, 'banana'); g.sfx('blaster'); g.fx.flash(this.x + this.facing * 0.9, this.y + this.h * 0.5, 0.4, 1.4, 0.12, '#ffe060'); }
        if (!this.grounded) { drift(0.7); if (f < 12 && this.vy < 0) this.vy *= 0.85; }
        if (f >= 24) this.setState(this.grounded ? 'idle' : 'air');
      } else {
        if (f < 6) { this.vx *= 0.7; this.noGrav = true; this.vy *= 0.5; }
        if (f === 6) { g.sfx('fire'); this.grounded = false; this.plat = null; }
        if (f >= 6 && f < 36) {
          this.noGrav = true; this.vy = 13.5; this.kby = 0; this.vx = approach(this.vx, inp.x * 5.5, 0.6);
          g.fx.fire(this.x, this.y - 0.1, 0.2, 3, 0.9);
          if (f % 7 === 0) this.hitIds.clear();
          H({ x: 0, y: this.h * 0.5, r: 1.0, dmg: 3, kb: 4.5, g: 0.35, a: 85, weak: 1 }, this.x, this.y + this.h * 0.4, 0);
        }
        if (f >= 40) this.toHelpless();
      }
    } else if (id === 'malgore') {
      if (!up) {
        if (!S.phase) S.phase = S.startGround ? 'wind' : 'hover';
        if (S.phase === 'wind') { this.vx *= 0.7; if (f >= 10) { launchUp(13, this.facing * 3.5); S.phase = 'rise'; g.sfx('heavy'); g.fx.dust(this.x, this.y, 10, '#ffb070', 1.5); } }
        else if (S.phase === 'hover') { this.noGrav = true; this.vy = approach(this.vy, 0, 2.5); this.vx *= 0.9; if (f >= 9) S.phase = 'plunge'; }
        else if (S.phase === 'rise') { drift(0.4); if (this.vy <= 2 || f > 34) S.phase = 'plunge'; }
        if (S.phase === 'plunge') {
          this.vy = -31; this.vx *= 0.9; this.noGrav = true;
          g.fx.fire(this.x, this.y + this.h * 0.4, 0.2, 2, 1.2);
          H({ x: 0, y: 0.2, r: 1.2, dmg: 10, kb: 6, g: 1.0, a: -70 }, this.x, this.y + 0.3, this.facing);
          if (f > 160) this.toHelpless();
        }
      } else {
        if (f < 8) { this.vx *= 0.7; this.noGrav = true; this.vy *= 0.4; if (f % 2 === 0) g.fx.fire(this.x, this.y, 0.2, 3, 1.2); }
        if (f === 8) { launchUp(20.5); g.sfx('fire'); g.fx.ring(this.x, this.y, 0, 3, 0.4, '#ff6a20', true); }
        if (f >= 8 && f <= 22) { g.fx.fire(this.x, this.y + 0.2, 0.2, 5, 1.6); H({ x: 0, y: this.h * 0.45, r: 1.45, dmg: 12, kb: 7.5, g: 1.3, a: 80 }, this.x, this.y + this.h * 0.4, 0); }
        if (f > 8) drift(0.6);
        if (f >= 42) this.toHelpless();
      }
    }
  }
  malgoreShockwave() {
    const g = this.game;
    this.hitIds.clear();
    g.hitCheck(this, { x: 0, y: 0.6, r: 3.2, dmg: 16, kb: 9, g: 1.6, a: 65, radial: 1 }, this.x, this.y + 0.6, 0);
    g.sfx('boom'); g.shake(1.0);
    g.fx.ring(this.x, this.y + 0.1, 0, 6, 0.5, '#ff6a20', true); g.fx.ring(this.x, this.y + 0.6, 0.5, 3.5, 0.35, '#ffd080');
    for (let i = 0; i < 14; i++) g.fx.fire(this.x + (i - 7) * 0.45, this.y + 0.1, 0.3 * ((i % 3) - 1), 3, 1.4);
    g.fx.dust(this.x, this.y, 22, '#ffa060', 3);
    g.fx.flash(this.x, this.y + 0.5, 0.6, 4, 0.25, '#ff8a30');
  }

  // ------------------------------------------------------------ shield / ledge
  updateShield(inp) {
    const g = this.game;
    this.vx = approach(this.vx, 0, 1.5);
    this.shieldHP -= 0.2;
    if (this.shieldHP <= 0) { this.setState('dizzy'); this.vy = 12; this.grounded = false; this.plat = null; g.guardBreak(); g.sfx('shieldbreak'); g.fx.burst(this.x, this.y + this.h * 0.5, 0.3, this.color, 40, 12, 0.8, 0.6); return; }
    if (this.shieldStun > 0) return;
    if (inp.attackP) return this.doGrab();
    if (inp.jumpP) return this.setState('jumpsquat');
    if (!inp.shieldH) return this.setState('idle');
    if (Math.abs(inp.x) > 0.65 && inp.xTap) { this.rollDir = Math.sign(inp.x); this.setState('roll'); g.sfx('swing'); return; }
    if (inp.y < -0.65 && inp.downTap) { this.setState('spotdodge'); g.sfx('swing'); }
  }
  tryLedge() {
    if (this.ledgeCD > 0 || this.vy + this.kby > 0.5) return false;
    const m = this.game.stage.main;
    for (const side of [-1, 1]) {
      const ex = side < 0 ? m.x0 : m.x1;
      const dx = (this.x - ex) * side;
      if (dx < -0.3 || dx > 1.4) continue;
      const hy = this.y + this.h * 0.85;
      if (hy < m.top - 0.8 || hy > m.top + 0.6) continue;
      if (this.game.fighters.some(o => o !== this && o.state === 'ledge' && o.ledgeSide === side)) continue;
      this.setState('ledge'); this.ledgeSide = side; this.facing = -side;
      this.x = ex + side * (this.w * 0.5 + 0.05); this.y = m.top - this.h * 0.85;
      this.vx = this.vy = this.kbx = this.kby = 0; this.grounded = false; this.plat = null;
      this.jumps = this.c.jumps; this.upUsed = false; this.airDodged = false; this.rushUsed = false; this.blinkUsed = false; this.fastFall = false; this.launched = false;
      this.invuln = Math.max(this.invuln, 40);
      this.game.sfx('land');
      return true;
    }
    return false;
  }
  updateLedge(inp) {
    const f = this.stateT, side = this.ledgeSide, c = this.c, g = this.game;
    this.vx = this.vy = 0;
    if (f < 8) return;
    const toward = -side;
    if (inp.jumpP) {
      const m = g.stage.main;
      this.y = m.top + 0.05; this.x = (side < 0 ? m.x0 : m.x1) - side * 0.1; this.vy = c.jump * 1.05; this.vx = toward * 3; this.setState('air');
      this.ledgeCD = 30; g.sfx('jump'); return;
    }
    if ((Math.abs(inp.x) > 0.5 && Math.sign(inp.x) === toward) || inp.y > 0.5 || inp.attackP || inp.specialP) { this.setState('climb'); this.invuln = Math.max(this.invuln, 16); return; }
    if (inp.y < -0.5 || (Math.abs(inp.x) > 0.5 && Math.sign(inp.x) === side) || f > 300) { this.setState('air'); this.ledgeCD = 40; this.y -= 0.3; }
  }

  // ------------------------------------------------------------ physics
  physics() {
    const c = this.c;
    if (!this.grounded && !this.noGrav) {
      this.vy -= 50 * c.grav * DT;
      const maxF = this.fastFall ? c.fall * 1.6 : c.fall;
      if (this.vy < -maxF) this.vy = -maxF;
    }
    const kd = this.grounded ? 0.88 : 0.975;
    this.kbx *= kd; this.kby *= kd;
    if (Math.abs(this.kbx) < 0.2) this.kbx = 0; if (Math.abs(this.kby) < 0.2) this.kby = 0;
    const px = this.x, py = this.y;
    this.x += (this.vx + this.kbx) * DT; this.y += (this.vy + this.kby) * DT;
    this.collide(px, py);
  }
  collide(px, py) {
    const S = this.game.stage, m = S.main, hw = this.w * 0.5;
    if (this.grounded) {
      const p = this.plat;
      if (p.dx) this.x += p.dx;
      if (p.off || this.x < p.x0 - 0.1 || this.x > p.x1 + 0.1) { this.leaveGround(); }
      else if (this.vy + this.kby > 0.5) { this.grounded = false; this.plat = null; }
      else { this.y = p.y; this.vy = 0; if (this.kby < 0) this.kby = 0; }
    }
    if (!this.grounded) {
      if (this.vy + this.kby <= 0) {
        for (const p of S.plats) {
          if (p.soft && (this.dropT > 0 || (this.fastFall && this.cpu === false && this.downHeld))) continue;
          if (p.off) continue;
          if (this.x >= p.x0 - 0.1 && this.x <= p.x1 + 0.1 && py >= p.y - 0.05 - Math.max(0, p.dy || 0) && this.y <= p.y) { this.land(p); break; }
        }
      }
      if (!this.grounded && this.y < m.top && this.y + this.h > m.bottom && this.x + hw > m.x0 && this.x - hw < m.x1) {
        if (py + this.h <= m.bottom + 0.1) { this.y = m.bottom - this.h; if (this.vy > 0) this.vy = 0; if (this.kby > 0) this.kby = -this.kby * 0.4; }
        else if (px <= 0) { this.x = m.x0 - hw; if (this.kbx > 0) this.kbx = -this.kbx * 0.4; if (this.vx > 0) this.vx = 0; }
        else { this.x = m.x1 + hw; if (this.kbx < 0) this.kbx = -this.kbx * 0.4; if (this.vx < 0) this.vx = 0; }
      }
    }
  }
  leaveGround() {
    if (!this.cpu && !this.plat?.off && ['run', 'idle'].includes(this.state)) this.edgeJump = 5;
    this.grounded = false; this.plat = null;
    if (['idle', 'run', 'crouch', 'landing', 'shield'].includes(this.state)) this.setState('air');
    if (this.state === 'roll' || this.state === 'spotdodge') this.setState('air');
  }
  land(p) {
    const g = this.game, vyT = this.vy + this.kby;
    if (this.state === 'hitstun' && this.launched && vyT < -9) {
      this.kby = Math.abs(this.kby) * 0.45; this.vy = Math.abs(this.vy) * 0.2; this.y = p.y + 0.01;
      this.anim.squash = 0.79;
      g.fx.dust(this.x, p.y, 12, '#e0d0c0', 1.6); g.fx.ring(this.x, p.y + 0.04, 0, 1.8, 0.22, '#ecd6b2', true);
      g.sfx('landHard'); g.shake(0.25); return;
    }
    this.grounded = true; this.plat = p; this.y = p.y; this.vy = 0; this.kby = 0;
    this.jumps = this.c.jumps; this.upUsed = false; this.airDodged = false; this.rushUsed = false; this.blinkUsed = false; this.fastFall = false;
    if (this.state === 'air' && this.landingJump > 0) {
      this.bufferAction({ x: 0, y: 0, jumpP: true });
    }
    this.edgeJump = 0; this.landingJump = 0;
    this.anim.impact=clamp(-vyT/this.c.fall,.18,1.35);
    const hardLanding = vyT < -12;
    this.anim.squash = hardLanding ? 0.74 : 0.88;
    if (this.state === 'special' && SPECIAL_LAND[this.c.id] && SPECIAL_LAND[this.c.id](this, g)) return;
    if (this.state === 'special' && this.c.id === 'malgore' && this.spec === 'n' && this.specData.phase === 'plunge') { this.malgoreShockwave(); this.lag = 24; this.setState('landing'); return; }
    if (this.state === 'attack' && this.move && this.move.air) { this.lag = this.move.land; this.setState('landing'); }
    else if (this.state === 'helpless') { this.lag = 12; this.setState('landing'); }
    else if (this.state === 'air' || this.state === 'airdodge') { this.lag = this.state === 'airdodge' ? 8 : 3; this.setState('landing'); }
    else if (this.state === 'special') {
      // most specials end on landing
      if (this.spec === 'up' || this.c.id === 'blockjack' || this.c.id === 'gogo') { if (this.spec === 'up') { this.lag = 10; this.setState('landing'); } }
    }
    else if (this.state === 'hitstun') { /* slide */ }
    g.fx.dust(this.x, p.y, hardLanding ? 9 : 4);
    g.sfx(hardLanding ? 'landHard' : 'land');
  }

  // ------------------------------------------------------------ getting hit
  takeHit(att, hb, dir, hx, hy) {
    const g = this.game;
    if (this.invuln > 0 || this.state === 'dead' || this.state === 'respawn' || this.state === 'ledge' && this.invuln > 0) return false;
    const pow = (att ? att.c.power : 1) * (att ? att.powerMul : 1);
    const dmg = hb.dmg * (hb.weak ? (att ? att.powerMul : 1) : pow);
    const d = dir || Math.sign(this.x - hx) || (att ? att.facing : 1);
    if (this.buffs.barrier > 0) {
      this.showGuardContact(hx, hy, Math.sign(this.x - hx) || d, true);
      this.buffs.barrier = 0; g.sfx('shieldbreak'); g.hitstop(4);
      this.invuln = 30; return 'shield';
    }
    if (this.state === 'shield') {
      const willBreak = this.shieldHP <= dmg * 1.3;
      this.showGuardContact(hx, hy, Math.sign(this.x - hx) || d, willBreak);
      this.shieldHP -= dmg * 1.3; this.shieldStun = Math.round(4 + dmg * 0.6);
      this.vx = (dir || Math.sign(this.x - hx) || 1) * Math.min(10, 2 + dmg * 0.5);
      g.sfx('shield'); g.hitstop(3);
      return 'shield';
    }
    this.contactX = clamp(hx - this.x, -this.w * 0.46, this.w * 0.46);
    this.contactY = clamp(hy - this.y, this.h * 0.08, this.h * 0.92);
    this.pct = Math.min(999, this.pct + dmg);
    if (att) att.dealt += dmg;
    let spd = (hb.kb * (hb.weak ? 1 : (0.6 + 0.4 * pow)) + hb.g * this.pct * 0.155 * (hb.weak ? 0.2 : 1)) / this.weight;
    if (hb.web) spd = 3;
    if (this.armor && spd < 17) {
      // super armor: take the damage, ignore the flinch
      this.hitFlash = 6; if (att) { this.lastHitter = att; this.lastHitT = g.frame; }
      g.fx.burst(hx, hy, 0.3, '#c8ff6a', 12, 6, 0.4, 0.3); g.fx.ring(this.x, this.y + this.h * 0.5, 0.3, 1.8, 0.2, '#9aff5a'); g.sfx('armor'); g.hitstop(4);
      return { spd: 0, dmg, kx: 0, ky: 0, armored: true };
    }
    let a = hb.a * Math.PI / 180;
    let kx = Math.cos(a) * spd * d, ky = Math.sin(a) * spd;
    if (this.grounded && ky < 0) { if (spd > 10) { ky = -ky * 0.7; } else ky = 0; }
    this.kbx = kx; this.kby = ky; this.vx = 0; this.vy = 0;
    this.hurtX = Math.sign(kx) || d;
    this.hurtY = clamp(ky / 20, -1, 1);
    this.hurtPower = clamp(spd / 25, 0.14, 1);
    this.anim.squash = lerp(0.97, 0.84, this.hurtPower);
    if (ky > 0.5) { this.grounded = false; this.plat = null; }
    this.hitstun = Math.round(Math.max(8, spd * 1.25));
    if (hb.paint) { this.painted = Math.max(this.painted || 0, hb.paint); g.fx.burst(this.x, this.y + this.h * 0.5, 0.3, '#ff6fd8', 12, 4, 0.5, 0.28); }
    if (hb.web) { this.hitstun = 48; this.webbed = 48; g.fx.burst(this.x, this.y + this.h * 0.5, 0.4, '#ffffff', 16, 4, 0.6, 0.3); }
    if (this.id === 'bolt' && dmg > 3) g.fx.burst(this.x, this.y + this.h * 0.5, 0.3, '#ffd23a', 14, 9, 0.9, 0.3, { grav: 1.2, drag: 1 });
    if (this.held) { g.dropHeld(this); }
    if (att) { att.combo = (this.state === 'hitstun' || this.state === 'grabbed') && att.comboT > 0 ? att.combo + 1 : 1; att.comboT = this.hitstun + 24; }
    const counter = !!att && this.state === 'attack' && this.stateT < this.move.hb[0].f0;
    this.launched = spd > 15;
    this.setState('hitstun');
    this.hurtFrame = g.frame;
    this.upUsed = false; this.airDodged = false; this.rushUsed = false; this.blinkUsed = false; this.fastFall = false; this.anim.alpha = 1;
    if (att) { this.lastHitter = att; this.lastHitT = g.frame; } this.hitFlash = 6;
    if (spd > 13) this.facing = -Math.sign(kx) || this.facing;
    return { spd, dmg, kx, ky, counter };
  }
  showGuardContact(hx, hy, dir, broken) {
    const centerY = this.y + this.h * 0.5;
    const horizontal = (hx - this.x) * -dir > 0.05 ? hx - this.x : -dir * this.w * 0.6;
    const angle = Math.atan2(hy - centerY, horizontal);
    const radius = this.guardRadius();
    this.game.fx.guardSpark(this.x + Math.cos(angle) * radius, centerY + Math.sin(angle) * radius, angle, broken);
  }
  guardRadius() {
    const span = Math.max(this.w, this.h * 0.55);
    return this.buffs.barrier > 0 ? span * 0.8 + 0.3 : (span * 0.75 + 0.2) * (0.4 + 0.6 * Math.max(0, this.shieldHP) / 100);
  }
  respawn() {
    const g = this.game;
    this.reset(0, 0, 1);
    this.spawnX = g.stage.spawns[this.slot][0] * 0.5; this.spawnY = 9;
    this.x = this.spawnX; this.y = this.spawnY; this.facing = this.spawnX > 0 ? -1 : 1;
    this.anim.yaw = this.facing * BASE_YAW;
    this.setState('respawn'); this.halo.visible = true; this.invuln = 150;
    this.captureRenderState();
    g.sfx('respawn'); g.fx.burst(this.x, this.y + 1, 0, this.color, 40, 6, 0.8, 0.5);
  }

  // ------------------------------------------------------------ procedural animation
  animate(dt, time, alpha = 1) {
    const r = this.rig, A = this.anim, st = this.state, c = this.c;
    r.root.visible = st !== 'dead' && !(this.entrance > 0);
    if (st === 'dead') return;
    const P = { ...N0 };
    let rate = 16;
    let bob = 0;
    const frameStep = this.stateT - this.prior.frame;
    const f = this.prior.state === st && frameStep === 1 ? lerp(this.prior.frame, this.stateT, alpha) : this.stateT;

    const breathe = Math.sin(time * 3.2 + this.slot) * 0.5 + 0.5;
    if (this.victory) {
      this.victoryPose(P, time); rate = 10;
    } else if (this.buffs.hammer > 0 && ['idle', 'run', 'air', 'crouch', 'landing'].includes(st)) {
      const ph = (this.stateT % 18) / 18; P.aRx = -3.1 + Math.sin(ph * Math.PI) * 2.8; P.aLx = P.aRx; P.hx = Math.sin(ph * Math.PI) * 0.4; rate = 40;
      if (st === 'run') { A.run += Math.abs(this.vx) * dt * 1.55; const s2 = Math.sin(A.run * 2.2); P.lLx = s2; P.lRx = -s2; }
    } else switch (st) {
      case 'idle': case 'respawn': case 'landing': case 'jumpsquat': case 'dizzy':
        P.aRz = -0.15 - breathe * 0.05; P.aLz = 0.15 + breathe * 0.05; P.aRx = -0.25; P.aLx = 0.1; P.hx = 0.05; bob = breathe * 0.04;
        if (st === 'idle') {
          readyPose(P, this, breathe);
          signatureGuard(P, c.id, breathe);
          if (this.game.showcase) showcaseStance(this, P);
          if (this.id === 'gammoth') gammothGuard(P, breathe, this.game.showcase);
          bob = breathe * 0.016;
        }
        if (st === 'landing') {
          const dip = 1 - Math.min(1, f / Math.max(3, this.lag));
          P.kL = 0.92 * dip; P.kR = 0.86 * dip; P.eL = -0.52 * dip; P.eR = -0.64 * dip;
          P.crouch = 0.5 * dip; P.hx = 0.32 * dip;
          P.aRx = -0.5 * dip; P.aLx = -0.5 * dip; P.lLx = -0.28 * dip; P.lRx = 0.25 * dip;
          rate = 42;
        }
        if (st === 'jumpsquat') {
          const load = easeOut(clamp((f + 0.5) / 3, 0, 1));
          P.crouch = 0.57 * load; P.hx = 0.47 * load; P.aRx = 0.58 * load; P.aLx = 0.64 * load;
          P.lLx = -0.45 * load; P.lRx = -0.34 * load; P.kL = 0.96 * load; P.kR = 0.85 * load; P.stretch = -0.12 * load;
          rate = 48;
        }
        if (st === 'dizzy') { P.hy = Math.sin(time * 6) * 0.4; P.hd = 0.3; }
        break;
      case 'crouch':
        P.crouch = 0.45; P.hx = 0.38; P.lLx = -0.9; P.lRx = -0.7;
        P.kL = 1.65; P.kR = 1.45; P.eR = -1.1; P.eL = -0.85; break;
      case 'run': {
        const speed = Math.min(1.15, Math.abs(this.vx) / c.run);
        const phase = lerp(this.prior.stride, this.stridePhase, alpha);
        stridePose(P, this, phase-Math.PI/2, speed);
        carryStride(P, this, phase-Math.PI/2, speed);
        if (this.id === 'gammoth') gammothStride(P, phase-Math.PI/2, speed);
        bob = 0.035 * Math.abs(Math.cos(phase)) * speed;
        rate = 38;
        break;
      }
      case 'air': case 'airdodge': {
        // Blend through ascent, hang and descent using actual vertical velocity.
        const rise = smooth(clamp(this.vy / c.jump, 0, 1));
        const fall = smooth(clamp(-this.vy / c.fall, 0, 1));
        const drift = clamp(this.vx * this.facing / c.air, -1, 1);
        P.lLx = -0.58 - rise * 0.52 + fall * 0.28; P.lRx = 0.16 - fall * 0.5;
        P.kL = 0.76 + rise * 0.54 - fall * 0.4; P.kR = 0.73 + rise * 0.32 - fall * 0.45;
        P.aLz = 0.46 + fall * 0.58; P.aRz = -P.aLz;
        P.aRx = -0.50 - rise * 0.84; P.aLx = 0.16 + rise * 0.38;
        P.eR = -0.52; P.eL = -0.38; P.hx = drift * 0.12 + fall * 0.13;
        P.hd = -rise * 0.18 + fall * 0.19; P.stretch = this.fastFall ? 0.10 : 0.03 * rise;
        const push=clamp((rise-.34)/.66,0,1);
        // The trailing leg finishes the push while the lead knee drives up.
        P.lRx+=push*.60;P.kR*=1-.76*push;P.lLx-=.32*push;
        P.hy+=.16*(rise-fall);P.aLx+=.26*rise;P.hx+=.13*rise-.12*fall;
        if (st === 'airdodge') {
          const slip = Math.sin(Math.PI * clamp(f / 28, 0, 1));
          P.crouch = 0.38 * slip; P.hx += 0.52 * slip; P.lean = this.adx * this.facing * 0.42 * slip;
          P.kL += 0.63 * slip; P.kR += 0.52 * slip;
        }
        break;
      }
      case 'helpless': P.aRx = -2.6; P.aLx = -2.6; P.lLx = 0.3; P.lRx = -0.2; P.hx = -0.2; break;
      case 'attack': {
        const m = this.move;
        const poses = SIGNATURE_STRIKES[this.id]?.[this.moveKey] || ANIMS[m.anim];
        const first = m.hb[0].f0, last = m.hb[m.hb.length - 1].f1;
        this.strikePose(P, poses, f, first, last, m.t);
        if (this.attackEntry) {
          const settle = smooth(clamp(f / Math.max(1, first * .48), 0, 1));
          for (const key in P) P[key] = lerp(this.attackEntry[key], P[key], settle);
        }
        if (m.anim === 'nair') {
          P.spinY = Math.PI * 2 * smooth(clamp((f - (first - 2)) / (last - first + 3), 0, 1));
        }
        rate = 90;
        break;
      }
      case 'special': {
        rate = 44;
        if (this.id === 'gammoth') {
          gammothSpecial(P, this, f, GAMMOTH_CLAP.frame);
          break;
        }
        this.specialPose(P, f);
        const sinceCue = f - (this.specData.cueFrame ?? f);
        const recoil = this.specData.cueFrame == null ? 0 : Math.sin(Math.PI * clamp((sinceCue + 1) / 8, 0, 1));
        P.eR = -0.54 + recoil * 0.44; P.eL = -0.56 - 0.26 * recoil;
        P.kL = this.grounded ? 0.35 + recoil * 0.24 : 0.72;
        P.kR = this.grounded ? 0.25 : 0.45;
        P.hx += recoil * (this.spec === 'up' ? -0.12 : 0.13 * this.motion.drive);
        P.hy += recoil * -0.10 * this.motion.drive;
        P.stretch += recoil * (this.spec === 'up' ? 0.15 : -0.07) * this.motion.drive;
        P.shift += this.spec === 'up' ? 0 : recoil * this.motion.drive * 0.11;
        break;
      }
      case 'hitstun':
        reactToStrike(P, this, f);
        rate = 55;
        break;
      case 'shield': {
        const brace = Math.min(1, this.shieldStun / 10);
        P.kR = 0.78 + brace * 0.32; P.kL = P.kR; P.lRx = -0.54; P.lLx = -0.29; P.eL = -1; P.eR = -1;
        P.crouch = 0.26 + brace * 0.54; P.aRx = -1.3 - brace * 0.18; P.aLx = P.aRx;
        P.aRz = 0.5; P.aLz = -0.5; P.hx = 0.24 - brace * 0.21; P.stretch = -brace * 0.13;
        rate = 38; break;
      }
      case 'roll': {
        const tuck = Math.sin(Math.PI * clamp((f + 1) / 22, 0, 1));
        P.kL = 1.58 * tuck; P.kR = 1.46 * tuck; P.lLx = -1.3 * tuck; P.lRx = -1.24 * tuck;
        P.eL = -1.2 * tuck; P.eR = -1.34 * tuck; P.crouch = 0.55 * tuck; P.hx = 0.82 * tuck; break;
      }
      case 'spotdodge': P.crouch = 0.4; P.hy = 0.8; break;
      case 'ledge': P.aRx = -3.0; P.aLx = -3.0; P.lLx = 0.25; P.lRx = -0.15; P.hx = 0.15; P.hd = -0.3; break;
      case 'climb': P.aRx = -2.0; P.aLx = -2.0; P.crouch = 0.4; P.hx = 0.5; P.lLx = -1.0; break;
      case 'grab': P.aRx = -1.5; P.aLx = -1.5; P.hx = 0.3; P.aRz = 0.2; P.aLz = -0.2; break;
      case 'grabbed': P.aRx = -2.6 + Math.sin(time * 20) * 0.3; P.aLx = -2.4; P.hx = -0.3; P.hd = -0.3; break;
    }
    choreograph(this, P, f, time);
    fighterPerformance(this, P, time);
    if (!this.victory && !this.buffs.hammer) {
      compactGuard(this, P);
      carriedWeapon(this, P);
    }
    // The knees take the impact first. The chest settles over the following
    // frames even when the player has already regained movement control.
    if(this.grounded && !this.victory && ['landing','idle','run'].includes(st)){
      const impact=A.impact;
      P.hx+=impact*.23;P.crouch+=impact*.46;P.eL-=impact*.19;P.eR-=impact*.23;
      P.aLz+=impact*.19;P.aRz-=impact*.19;
    }
    A.impact*=Math.exp(-dt*13);
    const k = 1 - Math.exp(-dt * rate);
    const onContact = st === 'attack'
      || st === 'special' && (this.specData.cueFrame >= f - 1 && this.specData.cueFrame <= f
        || this.id === 'gammoth' && this.spec === 'n' && Math.abs(f - GAMMOTH_CLAP.frame) < 1.01)
      || st === 'hitstun' && f < 2 || st === 'shield' && this.shieldStun > 0;
    for (const key in P) this.pose[key] = lerp(this.pose[key], P[key], onContact || key === 'spinY' ? 1 : k);
    const p = this.pose;
    // Keep the rig full-width while the model turns independently of the hitbox direction.
    const turnRate = st === 'attack' ? Math.max(24, 230 / this.move.hb[0].f0) : 20;
    A.yaw = lerp(A.yaw, this.facing * BASE_YAW, 1 - Math.exp(-dt * turnRate));
    // apply
    r.armR.rotation.set(p.aRx, p.shoulderYaw, -0.08 + p.aRz);
    r.armL.rotation.set(p.aLx, 0, 0.08 + p.aLz);
    r.hips.rotation.set(p.hx, p.hy * A.yaw / BASE_YAW, -p.lean * A.yaw / BASE_YAW);
    r.head.rotation.set(p.hd, -p.hy * 0.38 - A.yaw * (st === 'idle' ? .32 : .16), p.lean * 0.28);
    // Rebuild the hinge pose before applying this frame's procedural reach.
    // Strike IK can rotate all axes, so stale twist must not survive recovery.
    if (r.elbowR) r.elbowR.rotation.set(p.eR, 0, 0);
    if (r.elbowL) r.elbowL.rotation.set(p.eL, 0, 0);
    if (r.kneeR) r.kneeR.rotation.set(p.kR, 0, 0);
    if (r.kneeL) r.kneeL.rotation.set(p.kL, 0, 0);
    // The palm carries the hilt. Lead with the knuckles on contact, open the
    // off hand for balance, then let it rebound with the forearm.
    if(r.wristR){
      const stride=st==='run'?Math.cos(lerp(this.prior.stride,this.stridePhase,alpha))*Math.min(1,Math.abs(this.vx)/c.run):0;
      r.wristR.rotation.set(.52*p.wrist+.12*stride,0,-.12*p.aRz);
      if(r.wristL)r.wristL.rotation.set(-.13*stride-.15*p.aLx,0,-.23*p.aLz);
    }
    r.weapon.rotation.x = p.wrist * (r.wristR ? .48 : 1);
    const planted=this.grounded && (st==='idle'||st==='attack'||st==='crouch');
    const spread=planted ? .055+.105*c.weight+.11*p.crouch : .025;
    r.legR.rotation.z=lerp(r.legR.rotation.z,-spread,k);
    r.legL.rotation.z=lerp(r.legL.rotation.z,spread,k);
    r.legL.rotation.x = p.lLx; r.legR.rotation.x = p.lRx;
    const spinY = st === 'special' && this.id === 'bristle' && this.spec === 'up' ? f * 0.7 : p.spinY;
    r.face.rotation.y = A.yaw + this.facing * spinY;
    if (r.cape) r.cape.rotation.x = 0.12 + Math.max(0, Math.abs(this.vx) * 0.05) + (this.grounded ? 0 : 0.35) + Math.sin(time * 4) * 0.04;
    for (const accessory of r.accessories) {
      const {hinge,motion}=accessory;
      if(motion.startsWith('cloth-')){dressDynamics(accessory,this,p,dt,time);continue;}
      if (motion === 'wheel') {
        hinge.rotation.x += this.vx * this.facing * dt / (0.207 * this.size);
        continue;
      }
      if (this.game.reducedMotion) continue;
      const drive = clamp(this.vx * this.facing / c.run, -1, 1);
      const flutter = Math.sin(time * (motion === 'tongue' ? 7 : 4) + this.slot);
      const trailing = motion === 'plume' ? -0.35 : motion === 'tongue' ? -0.19 : 0.48;
      const rise = clamp(this.vy / 24, -1, 1);
      const response = 1 - Math.exp(-dt * 9);
      hinge.rotation.x = lerp(hinge.rotation.x, trailing * (drive + rise * 0.4) + flutter * 0.045, response);
      hinge.rotation.z = lerp(hinge.rotation.z, p.hy * -0.23 + flutter * 0.032, response);
    }
    // squash
    A.squash = lerp(A.squash, 1, 1 - Math.exp(-dt * 12));
    const fitted = Boolean(r.body && r.spine);
    const crouch = p.crouch * (fitted ? 0.03 : 0.16);
    const squash = fitted ? 1 + (A.squash - 1 + p.stretch) * .23 : A.squash * (1 + p.stretch);
    const sy = squash * (1 - crouch), sxz = 1 / Math.sqrt(squash);
    r.inner.scale.set(sxz, sy, sxz);
    // flips & spins
    if (A.flip > 0) { A.flip -= dt * 2.6; if (A.flip < 0) A.flip = 0; }
    let spinZ = 0;
    if (A.flip > 0) spinZ = -this.facing * (1 - A.flip) * Math.PI * 2 * (c.id === 'malgore' ? 0 : 1);
    if (st === 'hitstun') {
      const recoil = 1 - smooth(clamp(f / Math.max(5, this.hitstun), 0, 1));
      const turns = this.hurtPower > 0.86 && this.hitstun > 38 ? 2 : 1;
      const rotation = this.launched ? smooth(clamp((f - 2) / Math.max(1, this.hitstun - 4), 0, 1)) * turns * Math.PI * 2 : 0;
      spinZ = -this.hurtX * (0.23 * recoil + rotation);
    }
    else if (st === 'helpless') spinZ = Math.sin(time * 5) * 0.15;
    else if (st === 'special' && this.c.id === 'bristle' && this.spec === 'up') spinZ = 0;
    else if (st === 'special' && this.c.id === 'bolt') spinZ = this.spec === 'up' ? (f > 3 && f < 18 ? -this.facing * (f - 3) / 15 * Math.PI * 2 : 0) : -this.facing * f * (f < 18 ? 0.5 : 0.9);
    if (st === 'roll') spinZ = this.game.reducedMotion ? -this.rollDir * 0.25 * Math.sin(Math.PI * f / 22)
      : -this.rollDir * Math.PI * 2 * smooth(clamp(f / 22, 0, 1));
    const tumbling = st === 'roll' || st === 'hitstun' && this.launched || A.flip > 0 || st === 'special' && this.id === 'bolt';
    const tiltDelta = spinZ - A.tilt;
    A.tilt = tumbling ? spinZ : A.tilt + Math.atan2(Math.sin(tiltDelta), Math.cos(tiltDelta)) * (onContact ? 1 : k);
    r.spin.rotation.z = A.tilt;
    // position
    const recoil = st === 'hitstun' ? Math.max(0, 1 - f / 5) : 0;
    this.samplePosition(alpha);
    const stride = lerp(this.prior.stride, this.stridePhase, alpha);
    const ground = bodyMotion(this, p, stride, dt, time);
    shoulders(this, p, f, stride);
    if(ground!==null) bob=ground*this.size;
    else if (this.grounded && !this.victory && ['run', 'idle', 'landing', 'jumpsquat', 'crouch', 'shield'].includes(st)) {
      bob += soleOffset(r, p) * this.size * sy;
    }
    r.root.position.set(this.renderX + this.hurtX * recoil * 0.075 + p.shift * this.size * this.facing, this.renderY + bob + p.lift * this.size, 0);
    const fz = A.fuse || 0; r.root.scale.setScalar(this.size * (1 + fz * 0.25 + (fz > 0 ? Math.sin(time * 40) * 0.03 * fz : 0)));
    if (ground !== null) plantFeet(this, p, stride);
    if (st === 'attack') aimStrike(this, f);
    if (st === 'special' && this.id === 'gammoth' && this.spec === 'n') meetClap(this, f, GAMMOTH_CLAP);
    animateHands(this, dt, f, onContact);
    animateCloth(this, dt, time);
    r.updateBodySkin?.();
    // tint / flash
    const mats = r.mats;
    let em = 0, ec = 0xffffff;
    r.contact.strength.value = this.hitFlash > 0 ? this.hitFlash / 6 * 1.32 : 0;
    if (this.hitFlash > 0) {
      r.contact.center.value.set(this.renderX + (this.contactX ?? 0), this.renderY + (this.contactY ?? this.h * 0.5));
      r.contact.radius.value = this.h * 0.49;
      em = this.hitFlash / 6 * 0.11;
    }
    else if (A.fuse > 0) { em = (Math.sin(time * (10 + A.fuse * 30)) * 0.5 + 0.5) * A.fuse; }
    else if (this.buffs.star > 0) { em = 0.55; ec = new THREE.Color().setHSL((time * 2) % 1, 1, 0.5).getHex(); }
    else if (this.buffs.power > 0) { em = 0.25 + Math.sin(time * 12) * 0.1; ec = 0xff3020; }
    else if (this.webbed > 0) { em = 0.3; ec = 0xffffff; }
    else if (this.painted > 0) { em = 0.3; ec = 0xd04cff; }
    else if (this.invuln > 0 && st !== 'ledge') { em = (Math.sin(time * 30) * 0.5 + 0.5) * 0.18; ec = 0x88ccff; }
    else if (st === 'helpless') { em = 0; }
    if (em > 0) { mats.matte.emissive.setHex(ec).multiplyScalar(em); mats.metal.emissive.setHex(ec).multiplyScalar(em); }
    else if (mats.matte.emissive.r !== 0) { mats.matte.emissive.setHex(0); mats.metal.emissive.setHex(0); }
    const darken = st === 'helpless' ? 0.45 : 1;
    if (mats.matte.color.r !== darken) { mats.matte.color.setScalar(darken); mats.metal.color.setScalar(darken); }
    // alpha (teleport)
    const al = A.alpha;
    const vis = al > 0.05;
    r.spin.visible = vis;
    if (vis && al < 1) r.inner.scale.multiplyScalar(0.4 + al * 0.6);
    // shield
    const sh = this.shieldMesh;
    if (st === 'shield') { sh.visible = true; sh.scale.setScalar(this.guardRadius() / this.size); sh.material.uniforms.k.value = 0.62 + Math.min(0.4, this.shieldStun * 0.045); }
    else sh.visible = false;
    if (this.halo.visible) this.halo.rotation.y += dt * 2;
    if (st !== 'special') A.fuse = 0;
    if (this.buffs.barrier > 0 && st !== 'shield') { sh.visible = true; sh.scale.setScalar(this.guardRadius() / this.size); sh.material.uniforms.k.value = 0.7; }
  }
  get activeLimb(){return attackLimb(this);}
  get strikeGuide() { return strikePath(this); }
  noteStrikeContact(x, y) {
    const last = this.strikeContact;
    if (last && (this.stateT !== last.frame || Math.abs(last.x - this.x) <= Math.abs(x - this.x))) return;
    this.strikeContact = { x, y, frame: this.stateT };
  }
  strikePose(P, [windup, contact], f, first, last, end, key = this.moveKey) {
    // Drive continuously through the windup into the exact pose on the first active frame.
    const style = this.motion;
    const apex = Math.min(first - 0.65, first * style.wind);
    const release = Math.min(end - 1, last + 2);
    const wind = smooth(clamp(f / Math.max(0.15, apex), 0, 1));
    const drive = smooth(clamp((f - apex) / (first - apex), 0, 1));
    const follow = smooth(clamp((f - first) / Math.max(1, release - first), 0, 1));
    const recover = 1 - smooth(clamp((f - release) / (end - release), 0, 1));
    for (const key in N0) {
      const a = (windup[key] ?? 0) * style.drive, b = contact[key] ?? 0;
      P[key] = f < apex ? a * wind : f < first ? lerp(a, b, drive) : (b + (b - a) * follow * style.follow) * recover;
    }
    // Chamber the elbow before the shoulder turns, open it through contact,
    // then fold it again on recovery. The off hand stays up as a counterweight.
    const chamber = wind * (1 - drive), extension = drive * recover;
    P.eR = -0.46 - 0.92 * chamber + 0.40 * extension;
    P.eL = -0.62 - 0.32 * extension;
    P.aRx -= P.eR * 0.34;
    P.kL = 0.2 + 0.65 * chamber; P.kR = 0.24 + 0.42 * extension;
    if (key === 'dair' || key === 'bair' || key === 'dtilt') P.kR *= 1 - extension;
    if (style.sound === 'swingBlade') {
      const cut = key === 'ftilt' || key === 'fair';
      P.shoulderYaw = (cut ? 0.74 : 0.32) * (chamber - extension);
      P.wrist = 0.34 * chamber - 0.30 * extension;
      P.hd -= 0.12 * chamber;
    } else if (style.sound === 'swingPower') {
      P.hx -= 0.18 * chamber; P.hx += 0.16 * extension;
      P.eL -= 0.40 * chamber; P.shoulderYaw = 0.36 * (extension - chamber);
    } else if (style.sound === 'swingArc') {
      P.eL -= 0.50 * chamber; P.aLz += 0.44 * extension; P.wrist -= 0.15 * extension;
    }
    applyStrikeBody(P, strikeShape(key), wind * (1 - drive), drive, follow, recover, style);
    signatureStrike(P, this.c.id, key, chamber, extension);
  }
  phasePose(P, pA, pB, f, f0, f1, t) {
    let from, to, k;
    if (f < f0) { from = N0; to = pA; k = easeOut(Math.min(1, f / f0)); }
    else if (f < f1) { from = pA; to = pB; k = easeOutBack(Math.min(1, (f - f0) / Math.max(1, f1 - f0))); }
    else { from = pB; to = N0; k = smooth(Math.min(1, (f - f1) / Math.max(1, t - f1))); }
    for (const key in N0) P[key] = lerp(from[key] ?? 0, to[key] ?? 0, k);
  }
  specialPose(P, f) {
    const id = this.c.id, up = this.spec === 'up', S = this.specData;
    if (SPECIAL_POSES[id]) return SPECIAL_POSES[id](P, f, up, S, this.spec);
    if (id === 'blockjack') {
      if (!up) this.strikePose(P, ANIMS.throw, f, 11, 14, 30, 'cast');
      else { P.aRx = -3.0; P.aLx = -3.0; P.lLx = -0.4; P.crouch = f < 6 ? 0.6 : 0; }
    }
    else if (id === 'bristle') { if (!up) { P.hx = 0.75; P.crouch = 0.3; P.aRx = 0.6; P.aLx = -0.4; P.aRz = -0.3; const s = Math.sin(f * 0.9); P.lLx = s; P.lRx = -s; P.hd = -0.4; } else { P.aRz = -1.5; P.aLz = 1.4; P.aRx = -0.3; P.lLx = -0.3; } }
    else if (id === 'voidwalker') { P.aRz = -0.9; P.aLz = 0.9; P.aRx = -0.6; P.aLx = -0.6; P.hd = -0.3; P.hx = 0.1; }
    else if (id === 'gogo') { if (!up) this.phasePose(P, ANIMS.blast[0], ANIMS.blast[1], f, 8, 12, 24); else { P.aRz = -0.9; P.aLz = 0.9; P.lLx = 0.1; P.lRx = -0.1; P.hd = -0.2; } }
    else if (id === 'malgore') {
      if (!up) { if (S.phase === 'plunge') { P.aRx = -1.0; P.aLx = -1.0; P.hx = 0.6; P.lLx = -0.6; P.lRx = -0.6; } else { P.aRx = -3.1; P.aLx = -3.0; P.hx = -0.3; P.crouch = S.phase === 'wind' ? 0.5 : 0; } }
      else { P.aRx = -3.1; P.aLx = -3.1; P.crouch = f < 8 ? 0.6 : 0; P.hd = -0.4; }
    }
  }
  victoryPose(P, time) {
    const id = this.c.id, t = time;
    if (this.cos.pose && VICTORY_POSES[this.cos.pose]) return VICTORY_POSES[this.cos.pose](P, t);
    if (SIGNATURE_VICTORY[id]) return SIGNATURE_VICTORY[id](P, t);
    if (!['blockjack', 'bristle', 'voidwalker', 'gogo', 'malgore'].includes(id)) return VICTORY_POSES[{ bolt: 'wave', pipper: 'cheer', webline: 'flex', fizz: 'spin', rattle: 'dance', ironclad: 'flex' }[id]](P, t);
    if (id === 'blockjack') { P.aRx = -3.0 + Math.sin(t * 4) * 0.3; P.aLz = 0.6; P.hd = -0.2; P.hy = Math.sin(t * 2) * 0.3; }
    else if (id === 'bristle') { P.aRx = -2.6; P.aLx = -2.6; P.aRz = -0.9; P.aLz = 0.9; P.hx = -0.2 + Math.sin(t * 6) * 0.05; P.crouch = 0.2 + Math.sin(t * 6) * 0.1; }
    else if (id === 'voidwalker') { P.aRz = -1.3; P.aLz = 1.3; P.hd = -0.4 + Math.sin(t * 3) * 0.1; P.hy = Math.sin(t * 1.5) * 0.4; }
    else if (id === 'gogo') { const j = Math.abs(Math.sin(t * 6)); P.aRx = -3.0; P.aLx = -2.6 + Math.sin(t * 12) * 0.4; P.crouch = (1 - j) * 0.5; P.lLx = -j * 0.3; }
    else if (id === 'malgore') { P.aRx = -2.9; P.aLx = -0.9 + Math.sin(t * 8) * 0.3; P.hx = -0.25; P.hd = -0.5; P.aLz = 0.4; }
  }
}
