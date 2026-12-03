import { Bone, MathUtils, Vector3 } from '../../lib/three.module.min.js';
import { fingerLandmarks } from './fighter-digits.js';
import { gammothFingers } from './gammoth-fingers.js';

const fingers = ['index', 'middle', 'ring', 'little', 'thumb'];
const curl = [1.16, 1.52, 1.06];
const thumbCurl = [.64, .92, .54];
const jointTension = [1, .98, 1.02, 1.09];

export function addFingerBones(rig, id) {
  const data = id === 'gammoth' ? gammothFingers : fingerLandmarks[id];
  if (!data) return [];
  const bones = [];
  rig.handPose = [0, 1].map(hand => {
    const side = hand === 0 ? 'R' : 'L';
    const wrist = rig['wrist' + side];
    const digits = data[hand].map((digit, index) => {
      let parent = wrist;
      const prior = new Vector3();
      return digit.map(point => {
        const bone = new Bone();
        bone.name = side + '-' + fingers[index];
        bone.position.fromArray(point).sub(prior);
        prior.fromArray(point);
        parent.add(bone);
        parent = bone;
        bones.push(bone);
        return bone;
      });
    });
    return { side, digits, closure: .43, fan: .15 };
  });
  return bones;
}

export function animateHands(fighter, dt, frame, contact) {
  const hands = fighter.rig.handPose;
  if (!hands) return;
  const { state, spec, c, rig } = fighter;
  const grip = rig.weapon.children.length > 0;
  let support = .39, lead = grip ? .85 : .58, fan = .11;
  if (state === 'attack') {
    const moves = fighter.move.hb;
    const start = moves[0].f0;
    const end = moves.at(-1).f1;
    const snap = MathUtils.smoothstep(frame, start - 4, start) *
      (1 - MathUtils.smoothstep(frame, end, end + 8));
    lead = grip ? .89 : .56 + .37 * snap;
    support = .34 + .20 * snap;
    if (fighter.activeLimb === 'left') [lead, support] = [support, lead];
  } else if (state === 'special') {
    if (fighter.id === 'gammoth' && spec === 'n') {
      lead = support = .075;
      fan = .23;
    } else {
      lead = .82;
      support = .73;
    }
  } else if (state === 'grab' || state === 'ledge') {
    lead = support = .25;
    fan = .32;
  } else if (state === 'shield') {
    lead = support = .68;
    fan = .055;
  } else if (state === 'air' || state === 'hitstun') {
    lead = grip ? .82 : .29;
    support = state === 'hitstun' ? .17 : .27;
    fan = .19;
  } else if (state === 'idle' && fighter.game.showcase && fighter.id === 'gammoth') {
    lead = .24;
    support = .32;
    fan = .17;
  }
  if (fighter.buffs.hammer) lead = support = .91;
  const response = contact ? .95 : 1 - Math.exp(-Math.max(0, dt) * 21);
  const tension = state === 'run' ? .07 * MathUtils.clamp(Math.abs(fighter.vx) / c.run, 0, 1) : 0;
  for (const hand of hands) {
    const mirrored = hand.side === 'R' ? -1 : 1;
    hand.closure += ((hand.side === 'R' ? lead : support) + tension - hand.closure) * response;
    hand.fan += (fan - hand.fan) * response;
    for (let i = 0; i < hand.digits.length; i++) {
      const thumb = i === 4;
      const curve = thumb ? thumbCurl : curl;
      const individuality = thumb ? .99 : jointTension[i];
      for (let j = 0; j < 3; j++) {
        const bone = hand.digits[i][j];
        let splay = 0, twist = 0;
        if (j === 0) {
          splay = mirrored * (thumb ? .71 * hand.closure - .08 * hand.fan : (i - 1.5) * hand.fan * (1 - hand.closure) * .31);
          if (thumb) twist = mirrored * -.29 * hand.closure;
        }
        bone.rotation.set(-curve[j] * hand.closure * individuality, twist, splay);
      }
    }
  }
}

export function animateCloth(fighter, dt, time) {
  const state = fighter.rig.cloth;
  if (!state) return;
  dt = Math.min(Math.max(dt, 0), .05);
  if (!dt) return;
  const reduced = fighter.game.reducedMotion;
  const run = MathUtils.clamp(fighter.vx / fighter.c.run, -1, 1);
  const lift = MathUtils.clamp((fighter.vy + (fighter.kby || 0)) / 12, -1, 1);
  const target = run * fighter.facing * -.115 - lift * .062;
  state.speed += (target - state.bend) * dt * 125;
  state.speed *= Math.exp(-dt * 13);
  state.bend += state.speed * dt;
  const turn = MathUtils.clamp((run - state.lastSpeed) * -.15, -.11, .11);
  state.lastSpeed += (run - state.lastSpeed) * (1 - Math.exp(-dt * 10));
  state.motion.value.set(state.bend, turn, Math.min(.055, Math.abs(lift) * .06), reduced ? 0 : time);
}
