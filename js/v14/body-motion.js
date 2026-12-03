// The locomotion clock follows distance traveled. Support phases describe an
// ankle traveling backward at exactly the root's forward speed.
import { Euler, Matrix4, Quaternion, Vector3, MathUtils } from '../../lib/three.module.min.js';
import { BASE_YAW } from '../characters.js';

const TAU = 2 * Math.PI;
const { clamp, lerp } = MathUtils;
const smooth = t => t * t * (3 - 2 * t);
const planted = new Set(['idle', 'run', 'attack', 'landing', 'jumpsquat', 'shield', 'crouch', 'grab', 'hitstun', 'special', 'spotdodge', 'dizzy']);
const strides = {
  bolt: [1.95, 5.05, .30], pipper: [1.76, 3.65, .35], gogo: [1.70, 4.05, .33],
  gammoth: [1.82, 3.25, .44], ironclad: [1.72, 3.0, .49], malgore: [1.82, 3.05, .47],
  brimshell: [1.74, 3.20, .47], 'gwi-ma': [1.76, 3.15, .46], cinderback: [1.89, 3.25, .44],
  voidwalker: [1.71, 3.06, .40], webline: [1.86, 3.65, .37], venomaw: [1.87, 3.52, .39],
  zoey: [1.91, 3.78, .37], 'baby-saja': [1.94, 3.79, .36],
};
const standardStride = [1.86, 3.45, .40];

export function cycleLength(f) {
  const [length, frequency] = strides[f.id] || standardStride;
  const speed = Math.abs(f.vx) / f.size;
  const pressure = clamp(Math.abs(f.vx) / f.c.run, 0, 1);
  return Math.max(f.rig.legR.position.y * length * (.78 + .22 * pressure), speed / frequency);
}

function step(q, duty, length, height, speed) {
  const reach = length * duty * .5;
  if (q < duty) {
    const t = q / duty;
    const toe = smooth(clamp((t - .74) / .26, 0, 1));
    return [reach - length * q, 0, .40 * speed * toe];
  }
  const t = (q - duty) / (1 - duty);
  // Start and finish the swing at support speed. The ankle has no velocity
  // discontinuity at the transfer, even as the body accelerates.
  const t2 = t * t, t3 = t2 * t, tangent = -length * (1 - duty);
  const x = lerp(-reach, reach, smooth(t)) + tangent * (2 * t3 - 3 * t2 + t);
  const tuck = t + .12 * Math.sin(Math.PI * t);
  const lift = Math.sin(Math.PI * tuck) ** 2;
  const pitch = (.40 * (1 - smooth(t)) - .52 * Math.sin(Math.PI * t)) * speed;
  return [x, height * (.10 + .32 * speed) * lift, pitch];
}

const ankleTarget = new Vector3(), kneeDirection = new Vector3(), axis = new Vector3(), bend = new Vector3();
const sideAxis = new Vector3(), upAxis = new Vector3(), frontAxis = new Vector3();
const basis = new Matrix4(), rotation = new Quaternion(), kneeWorld = new Quaternion(), footWorld = new Quaternion();
const footEuler = new Euler(0, 0, 0, 'YXZ');
const gammothInspection = f => f.game.showcase && f.id === 'gammoth' && f.state === 'idle';

function poseLeg(leg, knee, ankle, point, heading, pitch, blend) {
  const thigh = -knee.position.y, shin = -ankle.position.y;
  axis.copy(point).sub(leg.position);
  const distance = clamp(axis.length(), Math.abs(thigh - shin) + .001, (thigh + shin) * .996);
  axis.normalize();
  // Knees bend along each thigh's forward plane. Solve a full three-dimensional
  // support pose so facing turns and chest lean cannot move a planted foot.
  bend.set(0, 0, 1).addScaledVector(axis, -axis.z).normalize();
  const along = (distance * distance + thigh * thigh - shin * shin) / (2 * distance);
  kneeDirection.copy(axis).multiplyScalar(along)
    .addScaledVector(bend, Math.sqrt(Math.max(0, thigh * thigh - along * along))).normalize();
  sideAxis.crossVectors(bend, axis).normalize();
  upAxis.copy(kneeDirection).negate();
  frontAxis.crossVectors(sideAxis, upAxis);
  basis.makeBasis(sideAxis, upAxis, frontAxis);
  rotation.setFromRotationMatrix(basis);
  leg.quaternion.slerp(rotation, blend);
  const angle = Math.acos(clamp((distance * distance - thigh * thigh - shin * shin) / (2 * thigh * shin), -1, 1));
  knee.rotation.x = lerp(knee.rotation.x, angle, blend);
  knee.updateWorldMatrix(true, false);
  kneeWorld.setFromRotationMatrix(basis.extractRotation(knee.matrixWorld)).invert();
  footEuler.set(pitch, heading, 0);
  footWorld.setFromEuler(footEuler).premultiply(kneeWorld);
  ankle.quaternion.slerp(footWorld, blend);
}

export function bodyMotion(f, p, phase, dt, time) {
  const r = f.rig, st = f.state, h = r.legR.position.y;
  const speed = clamp(Math.abs(f.vx) / f.c.run, 0, 1);
  const running = st === 'run' && !f.victory;
  const wave = Math.cos(phase);
  if (r.rearLegs) {
    for (const [i, paw] of [r.legR, r.legL, ...r.rearLegs].entries()) {
      const sign = i === 0 || i === 3 ? 1 : -1;
      const swing = Math.max(0, sign * Math.sin(phase));
      paw.rotation.set(running ? sign * wave * .39 * speed : p.lRx * (sign === 1 ? .5 : -.35), 0, 0);
      paw.position.y = r.hips.position.y + (running ? swing * .095 * speed : 0);
    }
    if (running) {
      r.hips.rotation.x = .09 + wave * .065;
      r.hips.rotation.z = .045 * wave;
    }
    return running ? .018 * speed * Math.cos(phase * 2) : null;
  }
  if (!r.ankleR || !r.spine) {
    if (running && (f.id === 'hip-hop' || f.id === 'skiff')) {
      const rocker = f.id === 'skiff', load = f.anim.accel * f.facing;
      r.hips.rotation.set((rocker ? .13 * wave : .014 * wave) * speed - .10 * load, 0, (rocker ? .02 : .065) * load);
      r.armR.rotation.x = -.62 - load * .16;
      r.armL.rotation.x = -.62 - load * .16;
      return rocker ? .038 * (1 - Math.cos(2 * phase)) * speed : 0;
    }
    return null;
  }
  // The pelvis initiates the load transfer. The rib cage counter-rotates and
  // tilts through it. Keeping these motions distinct also keeps the head level.
  r.hips.rotation.y = running ? -wave * .105 * speed : p.hy * .37;
  r.hips.rotation.x = p.hx * .28;
  r.spine.rotation.set(p.hx * .49 + (running ? .14 * speed + .075 * f.anim.accel * f.facing : 0),
    running ? wave * speed * .23 : p.hy * .52,
    running ? -.071 * wave * speed : p.lean * .15);
  if (running) r.head.rotation.x -= .07 * speed + .033 * Math.cos(2 * phase) * speed;

  const stationarySpecial = st !== 'special' || f.id !== 'bolt' && Math.abs(f.vx) < f.c.run * .28;
  const hasContact = f.grounded && !f.victory && planted.has(st) && stationarySpecial && !f.buffs.hammer;
  f.anim.contactBlend = hasContact ? lerp(f.anim.contactBlend, 1, 1 - Math.exp(-dt * 55)) : 0;
  for (const [leg, knee, foot] of [[r.legR, r.kneeR, r.ankleR], [r.legL, r.kneeL, r.ankleL]]) {
    leg.rotation.y = 0;
    foot.rotation.set(clamp(-.48 * leg.rotation.x - .38 * knee.rotation.x +
      (st === 'air' ? clamp(f.vy / f.c.jump, -1, 1) * .27 : 0), -.70, .57), 0, 0);
  }
  if (!hasContact) return null;
  const brace = clamp(p.crouch, 0, 1);
  if (gammothInspection(f)) return -h * (.020 + .14 * brace + .003 * Math.sin(time * 3));
  if (!running) return -h * (.045 + .26 * brace + (st === 'attack' ? .045 : 0) + (st === 'idle' ? .012 * Math.sin(time * 3 + f.slot) : 0));

  const q = ((phase / TAU) % .5 + .5) % .5;
  const duty = gaitDuty(f, speed);
  const flight = (1 - smooth(clamp(q / .13, 0, 1))) * Math.max(0, (.50 - duty) * 2);
  const rise = Math.sin(Math.PI * q * 2) ** 2;
  return h * (-.105 - .045 * Math.abs(f.anim.accel) + (.045 + flight * .20) * speed * rise);
}

function gaitDuty(f, speed) {
  const [, , sprint] = strides[f.id] || standardStride;
  return lerp(.62, sprint, smooth(speed));
}

export function plantFeet(f, p, phase) {
  const r = f.rig, blend = f.anim.contactBlend;
  if (!blend || !r.ankleR || !r.spine) return;
  const running = f.state === 'run', h = r.legR.position.y;
  const speed = clamp(Math.abs(f.vx) / f.c.run, 0, 1);
  const turn = clamp(f.anim.yaw / BASE_YAW, -1, 1);
  const yaw = turn * (f.game.showcase ? BASE_YAW : 1.36);
  const stride = cycleLength(f), q = ((phase / TAU) % 1 + 1) % 1;
  const duty = Math.min(gaitDuty(f, speed), 1.05 * h / stride);
  const travel = Math.sign(f.vx) || f.facing;
  const glide = smooth(clamp(speed / .29, 0, 1));
  const ankleHeight = -r.sole.position.y;
  const retreat = f.state === 'attack' && (f.moveKey === 'dtilt' || f.activeLimb === 'foot');
  const worldScale = r.root.scale.x;
  const displayYaw = f.game.showcase ? r.root.rotation.y : 0;
  const viewX = Math.cos(displayYaw), viewZ = Math.sin(displayYaw);

  const inspectionStance = gammothInspection(f);

  for (const [i, leg, knee, ankle] of [[0, r.legR, r.kneeR, r.ankleR], [1, r.legL, r.kneeL, r.ankleL]]) {
    if (i === 0 && retreat) continue;
    const side = i === 0 ? -1 : 1;
    const spread = Math.abs(leg.position.x) + h * (running ? .036 : inspectionStance ? .043 : .085 + p.crouch * .065);
    let x = side * Math.abs(turn) * h * (inspectionStance ? .085 : .24), lift = 0, pitch = 0;
    if (running) {
      const [forward, elevation, roll] = step((q + i * .5) % 1, duty, stride, h, speed);
      x = lerp(x, forward * travel, glide);
      lift = elevation * glide;
      pitch = roll * glide;
    }
    const heel = Math.abs(Math.sin(pitch)) * h * (pitch > 0 ? .16 : .084);
    const localX = x + side * Math.cos(yaw) * spread;
    const localZ = -side * Math.sin(yaw) * spread + x * .085 * turn;
    ankleTarget.set(f.renderX + worldScale * (localX * viewX + localZ * viewZ),
      f.renderY + worldScale * (ankleHeight + lift + heel),
      worldScale * (localZ * viewX - localX * viewZ));
    r.face.worldToLocal(ankleTarget);
    const toeOut = side * (running ? .045 : .085 + f.c.weight * .033);
    poseLeg(leg, knee, ankle, ankleTarget, yaw + displayYaw + toeOut, pitch, blend);
  }
}
