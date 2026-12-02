import { MathUtils } from '../../lib/three.module.min.js';

const { lerp, smoothstep } = MathUtils;

// Dimensions are relative to each fighter's existing neck and ground plane.
// The head, gameplay collider and attack data keep their original dimensions.
const dimensions = {
  blockjack:  { hip: 1.10, shoulder: .92, thigh: 1.03, forearm: 1.09, hands: 1.15, feet: .92, depth: 1.10 },
  bristle:    { hip: 1.06, shoulder: .97, thigh: 1.04, arm: .94, feet: .94, depth: 1.04 },
  voidwalker: { hip: .88, shoulder: 1.14, upper: .94, forearm: .89, legs: 1.07, feet: 1.02, depth: .94 },
  gogo:       { hip: 1.09, shoulder: .86, waist: 1.02, upper: .90, hands: .94, feet: .84, depth: .98 },
  malgore:    { hip: 1.10, shoulder: .95, upper: .94, forearm: .95, legs: 1.06, feet: .90, depth: 1.04 },
  bolt:       { hip: 1.13, shoulder: .92, waist: .93, upper: 1.07, forearm: 1.07, arm: .90, feet: 1.04 },
  pipper:     { hip: 1.12, shoulder: .94, upper: 1.08, forearm: 1.10, arm: .95, feet: .93, depth: 1.06 },
  webline:    { hip: 1.02, shoulder: .98, pelvis: 1.11, waist: .96, arm: .88, legs: .93, feet: .89, depth: 1.07 },
  rattle:     { hip: 1.00, shoulder: .95, pelvis: 1.13, upper: 1.03, forearm: .91, arm: 1.06, feet: .86 },
  ironclad:   { hip: 1.15, shoulder: .96, rise: -.035, upper: .86, forearm: .88, arm: .87, hands: .86, legs: 1.09, feet: .85, depth: 1.16 },
  venomaw:    { hip: 1.09, shoulder: .98, pelvis: 1.08, forearm: .91, arm: .88, hands: 1.04, feet: .88, depth: 1.10 },
  gammoth:    { hip: 1.16, shoulder: .89, rise: -.045, upper: .91, forearm: .92, arm: .90, hands: .84, pelvis: 1.13, legs: 1.05, feet: .84, depth: 1.15 },
  rumi:       { hip: 1.035, shoulder: .89, pelvis: 1.13, waist: 1.05, forearm: .97, hands: 1.22, feet: .90, depth: 1.10 },
  mira:       { hip: 1.05, shoulder: .92, pelvis: 1.12, waist: 1.05, forearm: .99, hands: 1.22, feet: .93, depth: 1.10 },
  zoey:       { hip: 1.01, shoulder: .91, pelvis: 1.12, forearm: .96, hands: 1.20, feet: .90, depth: 1.09 },
  jinu:       { hip: 1.01, shoulder: .92, pelvis: 1.14, waist: 1.03, upper: 1.01, hands: 1.19, feet: .91, depth: 1.13 },
  abby:       { hip: 1.07, shoulder: .95, pelvis: 1.07, forearm: 1.02, arm: .97, hands: 1.11, feet: .93, depth: 1.15 },
  mystery:    { hip: 1.02, shoulder: .92, pelvis: 1.11, forearm: .96, hands: 1.18, feet: .94, depth: 1.12 },
  romance:    { hip: 1.03, shoulder: .92, pelvis: 1.11, waist: 1.04, forearm: .97, hands: 1.20, feet: .92, depth: 1.10 },
  'baby-saja':{ hip: 1.02, shoulder: .92, pelvis: 1.13, upper: 1.04, hands: 1.19, feet: .88, depth: 1.09 },
  'gwi-ma':   { hip: 1.11, shoulder: .95, upper: 1.12, forearm: 1.07, arm: .93, feet: .88, depth: 1.07 },
  cinderback: { hip: 1.15, shoulder: .93, upper: 1.16, forearm: 1.12, arm: .94, feet: .92, depth: 1.06 },
  rivet:      { hip: 1.10, shoulder: .92, pelvis: 1.08, upper: 1.04, forearm: 1.12, hands: 1.13, feet: .91, depth: 1.10 },
  brimshell:  { hip: 1.07, shoulder: .93, upper: .97, forearm: .92, arm: .91, hands: .91, feet: .85, depth: 1.04 },
  nebulo:     { hip: 1.13, shoulder: .94, waist: .95, upper: 1.10, forearm: 1.10, arm: .93, hands: 1.07, feet: .91, depth: 1.08 },
};

function across(y, a, b, c, d) {
  return c + (y - a) * (d - c) / (b - a);
}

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
  const spineY = lerp(hip, neck, (oldSpine - oldHip) / (neck - oldHip));
  const shoulder = oldShoulder + (shape.rise ?? 0) * neck;
  const width = oldWidth * shape.shoulder, legWidth = oldLegWidth * (shape.pelvis ?? 1);
  const upper = oldUpper * (shape.upper ?? 1), forearm = oldForearm * (shape.forearm ?? 1);
  const ankle = oldAnkle * .97;
  const knee = lerp(ankle, hip, (oldKnee - oldAnkle) / (oldHip - oldAnkle) / (shape.thigh ?? 1));

  hips.position.y = hip;
  spine.position.y = spineY - hip;
  head.position.y = neck - spineY;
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
  return geometry => {
    const { position, skinIndex, skinWeight } = geometry.attributes;
    for (let i = 0; i < position.count; i++) {
      const x = position.getX(i), y = position.getY(i), z = position.getZ(i);
      let px = 0, py = 0, pz = 0;
      for (let j = 0; j < 4; j++) {
        const weight = skinWeight.getComponent(i, j);
        if (!weight) continue;
        const bone = skinIndex.getComponent(i, j);
        let nextX, nextY, nextZ;
        if (bone >= 9) {
          const sign = bone < 12 ? -1 : 1;
          const shoe = 1 - smoothstep(y, oldAnkle * .65, oldAnkle * 1.43);
          const crossSection = lerp(shape.legs ?? 1, shape.feet, shoe);
          nextX = sign * legWidth + (x - sign * oldLegWidth) * crossSection;
          nextZ = z * lerp(shape.depth ?? 1, (1 + shape.feet) * .50, shoe);
          nextY = y < oldAnkle ? y * ankle / oldAnkle :
            y < oldKnee ? across(y, oldAnkle, oldKnee, ankle, knee) : across(y, oldKnee, oldHip, knee, hip);
        } else if (bone >= 3) {
          const sign = bone < 6 ? -1 : 1;
          const below = oldShoulder - y;
          const hand = smoothstep(below, oldUpper + oldForearm * .80, oldUpper + oldForearm * 1.06);
          const girth = lerp(shape.arm ?? 1, shape.hands ?? 1, hand);
          nextX = sign * width + (x - sign * oldWidth) * girth;
          nextZ = z * girth;
          nextY = shoulder - (below < oldUpper ? below * upper / oldUpper :
            below < oldUpper + oldForearm ? upper + (below - oldUpper) * forearm / oldForearm :
              upper + forearm + (below - oldUpper - oldForearm) * (shape.hands ?? 1));
        } else {
          const neckMask = 1 - smoothstep(y, oldShoulder, neck);
          nextX = x * lerp(1, shape.waist ?? 1, neckMask);
          nextZ = z * lerp(1, shape.depth ?? 1, neckMask);
          nextY = y < oldHip ? y * hip / oldHip :
            y < oldSpine ? across(y, oldHip, oldSpine, hip, spineY) :
              y < oldShoulder ? across(y, oldSpine, oldShoulder, spineY, shoulder) :
                across(y, oldShoulder, neck, shoulder, neck);
        }
        px += nextX * weight; py += nextY * weight; pz += nextZ * weight;
      }
      position.setXYZ(i, px, py, pz);
    }
    geometry.computeVertexNormals();
    geometry.computeBoundingSphere();
  };
}
