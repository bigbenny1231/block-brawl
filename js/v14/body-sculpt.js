import * as THREE from '../../lib/three.module.min.js';

const smooth = THREE.MathUtils.smoothstep;
const bareHands = new Set(['gammoth', 'ironclad', 'abby', 'venomaw']);
const bases = [5, 8];

// Round off the abrupt change in cross section between Gammoth's calves
// and ankles and give both feet a flatter, wider load-bearing base.
export function shapeGammoth(position) {
  for (let i = 0; i < position.length; i += 3) {
    const x = position[i], y = position[i + 1], z = position[i + 2];
    if (y > 0.78) continue;
    const side = Math.sign(x), center = side * 0.275;
    const shin = smooth(y, 0.14, 0.32) * (1 - smooth(y, 0.39, 0.76));
    const sole = 1 - smooth(y, 0.045, 0.23);
    position[i] = center + (x - center) * (1 - 0.19 * shin + 0.09 * sole);
    position[i + 1] = y - 0.022 * sole * smooth(y, 0.01, 0.10);
    position[i + 2] = z * (1 - 0.14 * shin - 0.13 * sole);
  }
}

export function sculptFists(geometry, id, rig) {
  if (!bareHands.has(id) || geometry.morphAttributes.position) return;
  const { position, normal, skinIndex, skinWeight } = geometry.attributes;
  const targets = [], normals = [];
  const wristY = rig.armR.position.y + rig.hips.position.y + rig.spine.position.y
    + rig.elbowR.position.y + rig.wristR.position.y;
  for (const index of bases) {
    let low = wristY, back = Infinity, front = -Infinity;
    for (let i = 0; i < position.count; i++) {
      if (skinIndex.getX(i) !== index || skinWeight.getX(i) < .65) continue;
      low = Math.min(low, position.getY(i));
      back = Math.min(back, position.getZ(i));
      front = Math.max(front, position.getZ(i));
    }
    const length = Math.max(.06, wristY - low);
    const center = Number.isFinite(back + front) ? (back + front) * .5 : 0;
    const knuckles = wristY - length * .39;
    const radius = Math.max(length * .55, (front - back) * .60);
    const positions = position.clone();
    for (let i = 0; i < position.count; i++) {
      if (skinIndex.getX(i) !== index || skinWeight.getX(i) < 0.53) continue;
      const y = position.getY(i), z = position.getZ(i), distance = knuckles - y;
      if (distance <= 0) continue;
      const angle = Math.min(1.18, distance / radius);
      const inner = radius - (z - center);
      const bentY = knuckles - inner * Math.sin(angle);
      const bentZ = center + radius - inner * Math.cos(angle);
      const weight = smooth(distance, 0, length * 0.22) * smooth(skinWeight.getX(i), 0.53, 0.86);
      positions.setY(i, THREE.MathUtils.lerp(y, bentY, weight));
      positions.setZ(i, THREE.MathUtils.lerp(z, bentZ, weight));
    }
    const morph = new THREE.BufferGeometry();
    morph.setIndex(geometry.index);
    morph.setAttribute('position', positions);
    morph.computeVertexNormals();
    const bentNormal = morph.attributes.normal;
    for (let i = 0; i < positions.array.length; i++) {
      positions.array[i] -= position.array[i];
      bentNormal.array[i] -= normal.array[i];
    }
    targets.push(positions);
    normals.push(bentNormal);
    morph.dispose();
  }
  geometry.morphTargetsRelative = true;
  geometry.morphAttributes.position = targets;
  geometry.morphAttributes.normal = normals;
}

export function closeHands(fighter, dt, frame, contact) {
  const fingers = fighter.rig.body?.morphTargetInfluences;
  if (!fingers) return;
  let right = 0.78, left = 0.66;
  if (fighter.state === 'attack') {
    const leading = fighter.activeLimb === 'left';
    right = leading ? 0.54 : 1;
    left = leading ? 1 : 0.54;
  } else if (fighter.state === 'shield') {
    right = left = 0.87;
  } else if (fighter.state === 'special') {
    const clap = fighter.id === 'gammoth' && fighter.spec === 'n';
    right = left = clap ? 0.05 : 0.87;
  } else if (fighter.state === 'ledge' || fighter.state === 'grab') {
    right = left = 0.24;
  } else if (fighter.state === 'hitstun') {
    right = left = THREE.MathUtils.lerp(0.22, 0.67, smooth(frame, 3, 12));
  } else if (fighter.state === 'air') {
    right = 0.59; left = 0.40;
  }
  const weight = contact ? 1 : 1 - Math.exp(-dt * 25);
  fingers[0] = THREE.MathUtils.lerp(fingers[0], right, weight);
  fingers[1] = THREE.MathUtils.lerp(fingers[1], left, weight);
}
