import { CHAR_ORDER, CHARS, buildChar } from '../js/characters.js';
import { articulate } from '../js/v13/articulation.js';
import { fitProportions, ARM_BIND_SPLAY } from '../js/v14/body-proportions.js';

const landmarks = {};
for (const id of CHAR_ORDER) {
  const rig = buildChar(id);
  const full = !['fizz', 'skiff', 'hip-hop'].includes(id);
  const skin = CHARS[id].look?.skin ?? null;
  articulate(rig, true, true);
  if (full) fitProportions(rig, id);
  const hips = rig.hips.position.y;
  const spine = hips + (rig.spine?.position.y || 0);
  const record = { hips, spine, neck: spine + rig.head.position.y, full, skin, height: CHARS[id].h };
  if (full) {
    const shoulder = spine + rig.armL.position.y;
    const elbow = shoulder + rig.elbowL.position.y;
    const knee = hips + rig.kneeL.position.y;
    Object.assign(record, {
      shoulder, elbow, wrist: elbow + rig.wristL.position.y, knee,
      ankle: knee + rig.ankleL.position.y, armX: rig.armL.position.x,
      legX: rig.legL.position.x, grip: rig.weapon.position.toArray(),
      armSplay: ARM_BIND_SPLAY,
    });
  }
  landmarks[id] = record;
}
console.log(JSON.stringify(landmarks));
