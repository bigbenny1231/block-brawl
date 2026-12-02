import * as THREE from '../../lib/three.module.min.js';
import { FX } from '../v11/fx.js';
import { strikeShape } from '../v12/combat-motion.js';

const SAMPLES = 12;
const TRAIL_LIFE = 0.21;

export class CombatFX extends FX {
  constructor(scene) {
    super(scene, true);
    const ringGeometry = this.rings[0].m.geometry;
    const shockRingGeometry = new THREE.RingGeometry(0.91, 1, 48);
    for (const ring of this.rings) ring.m.geometry = shockRingGeometry;
    ringGeometry.dispose();
    this.trailClock = 0;
    this.anchors = new WeakMap();
    this.ribbons = Array.from({ length: 4 }, () => new Ribbon(scene));
    this.tip = new THREE.Vector3();
    this.grip = new THREE.Vector3();
  }

  clear() {
    super.clear();
    for (const ribbon of this.ribbons) ribbon.clear();
    this.trailClock = 0;
  }

  swingTrails(fighters, dt, reduced, low) {
    this.trailClock += dt;
    for (const f of fighters) {
      const ribbon = this.ribbons[f.slot];
      const launch = f.state === 'hitstun' && f.launched && f.stateT < 21;
      const firstActive = f.state === 'attack' ? f.move.hb[0].f0 : 0;
      const trailStart = Math.min(firstActive - 3, Math.ceil(firstActive * f.motion.wind));
      const attack = firstActive > 0 && f.stateT >= trailStart && f.stateT <= f.move.hb[f.move.hb.length - 1].f1 + 2;
      const cue = f.specData.cueFrame;
      const special = f.state === 'special' && cue != null && f.stateT >= cue && f.stateT <= cue + 8;
      const kind = launch ? 'launch' : (attack || special ? 'swing' : '');
      if (kind && (dt > 0 || kind !== ribbon.kind) && !f.entrance && f.rig.spin.visible) {
        const guide = attack && f.strikeGuide;
        if (launch) this.tip.set(f.renderX, f.renderY + f.h * 0.53, 0.8);
        else if (guide) guide.end.localToWorld(this.tip.copy(guide.offset));
        else this.sampleTip(f, attack ? (f.activeLimb || strikeShape(f.moveKey).limb) : 'hand');
        // Use the same contact point for the trail and the pose.
        const blade = guide?.blade || attack && f.motion.sound === 'swingBlade' && !f.activeLimb && strikeShape(f.moveKey).limb === 'hand' && f.rig.weapon.children.length;
        if (blade) f.rig.weapon.getWorldPosition(this.grip).lerp(this.tip, 0.38);
        ribbon.add(this.tip, this.trailClock, kind, launch ? f.color : f.c.fx[1], low, blade ? this.grip : null);
      } else if (!kind) {
        ribbon.kind = '';
      }
      ribbon.draw(this.trailClock, f.size * (launch ? 0.24 : f.motion.ribbon) * (reduced ? 0.72 : 1));
    }
  }

  sampleTip(f, limb) {
    const rig = f.rig;
    if(limb==='left' && rig.wristL){rig.wristL.getWorldPosition(this.tip);return;}
    const node = limb === 'foot' && rig.kneeR ? rig.sole : rig.weapon;
    let anchor = this.anchors.get(node);
    if (!anchor) {
      anchor = new THREE.Vector3();
      // Costumes batch their matte, metal and glow geometry in nested groups.
      // Find an actual vertex at the outer end, in the hand's local coordinates.
      const point = new THREE.Vector3();
      node.updateWorldMatrix(true, true);
      const inverse = node.matrixWorld.clone().invert(), local = new THREE.Matrix4();
      node.traverse(mesh => {
        if (!mesh.geometry) return;
        local.multiplyMatrices(inverse, mesh.matrixWorld);
        const positions = mesh.geometry.getAttribute('position');
        for (let i = 0; i < positions.count; i++) {
          point.fromBufferAttribute(positions, i).applyMatrix4(local);
          if (point.lengthSq() > anchor.lengthSq()) anchor.copy(point);
        }
      });
      this.anchors.set(node, anchor);
    }
    this.tip.copy(anchor);
    node.localToWorld(this.tip);
    this.tip.z = Math.max(0.52, this.tip.z + 0.24);
  }

  impact(x, y, power, color, dir, tier, reduced) {
    const [dx, dy] = dir || [1, 0.18];
    const angle = Math.atan2(dy, dx);
    const strength = THREE.MathUtils.clamp(power / 23, 0.18, 1.2);
    const light = tier === 'light', launch = tier === 'launch', counter = tier === 'counter';
    const tint = counter ? '#ffd18a' : color;
    const core = light ? 0.56 : launch ? 1.52 : 1.10;
    // Keep the center brief and small enough to see the limb and the recoil.
    this.accent('impact', x, y, core, core * 0.72, angle, '#fff3de', 0.078, 0.08, 0.88);
    this.burst(x, y, 0.94, tint, reduced ? 6 : Math.round(6 + strength * 12),
      5 + strength * 11, light ? 0.17 : 0.27, 0.125 + strength * 0.08,
      { drag: 5, flat: true, bright: 2.1, dir: [dx, dy] });
    if (light) return;
    this.accent('trail', x + dx * 0.58, y + dy * 0.58, launch ? 2.75 : 1.98, launch ? 0.64 : 0.44,
      angle, tint, launch ? 0.20 : 0.14, 0.29, reduced ? 0.43 : 0.76);
    this.ring(x, y, 0.9, launch ? 2.75 : 1.67, launch ? 0.22 : 0.16, tint);
    if (launch && !reduced) this.flash(x, y, 0.96, 1.23, 0.094, '#fff5cf');
  }

  guardSpark(x, y, angle, broken = false) {
    super.guardSpark(x, y, angle, broken);
    this.ring(x, y, 1.02, broken ? 2.7 : 1.6, 0.22, broken ? '#ffbd63' : '#8de8ff');
  }
}

class Ribbon {
  constructor(scene) {
    this.samples = [];
    this.kind = '';
    this.geometry = new THREE.BufferGeometry();
    this.xyz = new THREE.BufferAttribute(new Float32Array(SAMPLES * 6), 3).setUsage(THREE.DynamicDrawUsage);
    this.fade = new THREE.BufferAttribute(new Float32Array(SAMPLES * 2), 1).setUsage(THREE.DynamicDrawUsage);
    const sides = [], indices = [];
    for (let i = 0; i < SAMPLES; i++) {
      sides.push(-1, 1);
      if (i) indices.push(2*i-2, 2*i-1, 2*i, 2*i, 2*i-1, 2*i+1);
    }
    this.geometry.setAttribute('position', this.xyz);
    this.geometry.setAttribute('fade', this.fade);
    this.geometry.setAttribute('sideOfTrail', new THREE.Float32BufferAttribute(sides, 1));
    this.geometry.setIndex(indices);
    this.geometry.setDrawRange(0, 0);
    const material = new THREE.ShaderMaterial({
      uniforms: { hue: { value: new THREE.Color() } },
      vertexShader: `attribute float fade; attribute float sideOfTrail; varying vec2 shape;
        void main(){ shape=vec2(sideOfTrail,fade); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
      fragmentShader: `uniform vec3 hue; varying vec2 shape;
        void main(){ float mid=1.0-abs(shape.x); float alpha=smoothstep(0.0,0.72,mid)*shape.y;
          gl_FragColor=vec4(mix(hue,vec3(1.0,0.95,0.81),mid*mid*0.72),alpha); }`,
      transparent: true, depthWrite: false, depthTest: false, side: THREE.DoubleSide, toneMapped: false,
    });
    this.mesh = new THREE.Mesh(this.geometry, material);
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 9; this.mesh.visible = false;
    scene.add(this.mesh);
  }

  add(point, time, kind, color, low, grip) {
    const last = this.samples[this.samples.length - 1];
    if (last && this.kind === kind) {
      const dist = Math.hypot(point.x - last.x, point.y - last.y);
      if (time - last.time < (low ? 0.015 : 0.009) || dist < 0.035) return;
      if (dist > 2.0) this.samples.length = 0;
    } else {
      this.samples.length = 0;
      this.mesh.material.uniforms.hue.value.set(color);
    }
    this.kind = kind;
    this.samples.push({ x: point.x, y: point.y, z: point.z, time, gx: grip?.x, gy: grip?.y });
    if (this.samples.length > SAMPLES) this.samples.shift();
  }

  draw(time, width) {
    const samples = this.samples;
    while (samples.length && time - samples[0].time > TRAIL_LIFE) samples.shift();
    this.mesh.visible = samples.length > 1;
    if (!this.mesh.visible) return;
    for (let i = 0; i < samples.length; i++) {
      const p = samples[i], a = samples[Math.max(0, i - 1)], b = samples[Math.min(samples.length - 1, i + 1)];
      const dx = b.x - a.x, dy = b.y - a.y, span = Math.hypot(dx, dy) || 1;
      const life = Math.max(0, 1 - (time - p.time) / TRAIL_LIFE);
      const taper = i / (samples.length - 1);
      const w = width * (0.22 + life * 0.78) * (0.34 + taper * 0.66);
      const nx = -dy / span * w, ny = dx / span * w;
      if (p.gx != null) {
        this.xyz.setXYZ(i * 2, p.x, p.y, p.z);
        this.xyz.setXYZ(i * 2 + 1, p.gx, p.gy, p.z);
      } else {
        this.xyz.setXYZ(i * 2, p.x - nx, p.y - ny, p.z);
        this.xyz.setXYZ(i * 2 + 1, p.x + nx, p.y + ny, p.z);
      }
      this.fade.setX(i * 2, life * taper * 0.82);
      this.fade.setX(i * 2 + 1, life * taper * 0.82);
    }
    this.geometry.setDrawRange(0, (samples.length - 1) * 6);
    this.xyz.needsUpdate = this.fade.needsUpdate = true;
  }

  clear() {
    this.samples.length = 0;
    this.kind = '';
    this.mesh.visible = false;
    this.geometry.setDrawRange(0, 0);
  }
}
