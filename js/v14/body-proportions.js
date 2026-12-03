import { MathUtils } from '../../lib/three.module.min.js';

const { lerp } = MathUtils;
export const ARM_BIND_SPLAY = .31;

// Dimensions are relative to each fighter's existing neck and ground plane.
// Keep these bind landmarks in sync with the exported costume mesh.
const dimensions = {
  blockjack:  { hip: 1.10, shoulder: .92, thigh: 1.03, forearm: 1.09, hands: 1.15 },
  bristle:    { hip: 1.06, shoulder: .97, thigh: 1.04 },
  voidwalker: { hip: .88, shoulder: 1.14, upper: .94, forearm: .89 },
  gogo:       { hip: 1.09, shoulder: .86, upper: .90, hands: .94 },
  malgore:    { hip: 1.10, shoulder: .95, upper: .94, forearm: .95 },
  bolt:       { hip: 1.13, shoulder: .92, upper: 1.07, forearm: 1.07 },
  pipper:     { hip: 1.12, shoulder: .94, upper: 1.08, forearm: 1.10 },
  webline:    { hip: 1.02, shoulder: .98, pelvis: 1.11 },
  rattle:     { hip: 1.00, shoulder: .95, pelvis: 1.13, upper: 1.03, forearm: .91 },
  ironclad:   { hip: 1.15, shoulder: .96, rise: -0.035, upper: .86, forearm: .88, hands: .86 },
  venomaw:    { hip: 1.09, shoulder: .98, pelvis: 1.08, forearm: .91, hands: 1.04 },
  gammoth:    { hip: 1.40, shoulder: .645, rise: .048, upper: .835, forearm: .76, hands: .91, pelvis: .95, thigh: .90, neckLift: .105 },
  rumi:       { hip: 1.035, shoulder: .89, pelvis: 1.13, forearm: .97, hands: 1.22 },
  mira:       { hip: 1.05, shoulder: .92, pelvis: 1.12, forearm: .99, hands: 1.22 },
  zoey:       { hip: 1.01, shoulder: .91, pelvis: 1.12, forearm: .96, hands: 1.20 },
  jinu:       { hip: 1.01, shoulder: .92, pelvis: 1.14, upper: 1.01, hands: 1.19 },
  abby:       { hip: 1.07, shoulder: .95, pelvis: 1.07, forearm: 1.02, hands: 1.11 },
  mystery:    { hip: 1.02, shoulder: .92, pelvis: 1.11, forearm: .96, hands: 1.18 },
  romance:    { hip: 1.03, shoulder: .92, pelvis: 1.11, forearm: .97, hands: 1.20 },
  'baby-saja':{ hip: 1.02, shoulder: .92, pelvis: 1.13, upper: 1.04, hands: 1.19 },
  'gwi-ma':   { hip: 1.11, shoulder: .95, upper: 1.12, forearm: 1.07 },
  cinderback: { hip: 1.15, shoulder: .93, upper: 1.16, forearm: 1.12 },
  rivet:      { hip: 1.10, shoulder: .92, pelvis: 1.08, upper: 1.04, forearm: 1.12, hands: 1.13 },
  brimshell:  { hip: 1.07, shoulder: .93, upper: .97, forearm: .92, hands: .91 },
  nebulo:     { hip: 1.13, shoulder: .94, upper: 1.10, forearm: 1.10, hands: 1.07 },
};

export function fitProportions(rig, id) {
  const shape = dimensions[id];
  const { hips, spine, head, weapon, sole } = rig;
  const oldHip = hips.position.y;
  const oldSpine = oldHip + spine.position.y;
  const neck = oldSpine + head.position.y;
  const oldShoulder = oldSpine + rig.armL.position.y;
  const oldWidth = rig.armL.position.x, oldLegWidth = rig.legL.position.x;
  const oldUpper = -rig.elbowL.position.y, oldForearm = -rig.wristL.position.y;
  const oldKnee = oldHip + rig.kneeL.position.y;
  const oldAnkle = oldKnee + rig.ankleL.position.y;
  const hip = oldHip * shape.hip;
  const fittedNeck = neck + (shape.neckLift ?? 0);
  const spineY = lerp(hip, fittedNeck, (oldSpine - oldHip) / (neck - oldHip));
  const shoulder = oldShoulder + (shape.rise ?? 0) * neck;
  const width = oldWidth * shape.shoulder, legWidth = oldLegWidth * (shape.pelvis ?? 1);
  const upper = oldUpper * (shape.upper ?? 1), forearm = oldForearm * (shape.forearm ?? 1);
  const ankle = oldAnkle * .97;
  const knee = lerp(ankle, hip, (oldKnee - oldAnkle) / (oldHip - oldAnkle) / (shape.thigh ?? 1));

  hips.position.y = hip;
  spine.position.y = spineY - hip;
  head.position.y = fittedNeck - spineY;
  for (const [side, sign] of [['R', -1], ['L', 1]]) {
    rig['arm' + side].position.set(sign * width, shoulder - spineY, 0);
    rig['elbow' + side].position.y = -upper;
    rig['wrist' + side].position.y = -forearm;
    rig['leg' + side].position.set(sign * legWidth, hip, 0);
    rig['knee' + side].position.y = knee - hip;
    rig['ankle' + side].position.y = ankle - knee;
  }
  weapon.position.y *= shape.hands ?? 1;
  sole.position.y = -ankle;
}
