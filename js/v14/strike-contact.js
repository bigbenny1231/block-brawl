import * as THREE from '../../lib/three.module.min.js';
import { strikeShape } from '../v12/combat-motion.js';

const smooth = THREE.MathUtils.smoothstep;
const weaponFighters = new Set(['blockjack', 'bristle', 'malgore', 'rumi', 'mira', 'zoey', 'cinderback', 'nebulo']);
const excluded = new Set(['fizz', 'skiff', 'hip-hop']);
const weaponMarkers = new WeakMap();

function weaponMarker(weapon) {
  let marker = weaponMarkers.get(weapon);
  if (marker) return marker;
  marker = new THREE.Vector3();
  const point = new THREE.Vector3(), matrix = new THREE.Matrix4();
  weapon.updateWorldMatrix(true, true);
  const inverse = weapon.matrixWorld.clone().invert();
  weapon.traverse(mesh => {
    const positions = mesh.geometry?.attributes.position;
    if (!positions) return;
    matrix.multiplyMatrices(inverse, mesh.matrixWorld);
    for (let i = 0; i < positions.count; i++) {
      point.fromBufferAttribute(positions, i).applyMatrix4(matrix);
      if (point.lengthSq() > marker.lengthSq()) marker.copy(point);
    }
  });
  marker.multiplyScalar(0.83);
  weaponMarkers.set(weapon, marker);
  return marker;
}

export function strikePath(fighter) {
  const { rig, id, move, moveKey } = fighter;
  if (!move || !rig.ankleR || excluded.has(id) || move.rehit || move.hb[0].radial ||
      id === 'venomaw' && move.onFrame) return null;
  const limb = fighter.activeLimb || strikeShape(moveKey).limb;
  const paths = rig.strikePaths || (rig.strikePaths = {});
  if (limb === 'foot') {
    const side = moveKey === 'bair' && fighter.facing < 0 ? 'L' : 'R';
    const key = 'foot' + side;
    return (paths[key] ||= {
      upper: rig['leg' + side], hinge: rig['knee' + side], end: rig['ankle' + side],
      offset: new THREE.Vector3(0, rig.sole.position.y + 0.025 * rig.h, 0.075 * rig.h),
    });
  }
  if (paths[limb]) return paths[limb];
  const side = limb === 'left' ? 'L' : 'R';
  const blade = side === 'R' && weaponFighters.has(id) && rig.weapon.children.length > 0;
  return (paths[limb] = {
    upper: rig['arm' + side], hinge: rig['elbow' + side],
    end: blade ? rig.weapon : rig['wrist' + side], blade,
    offset: blade ? weaponMarker(rig.weapon) : new THREE.Vector3(0, -0.050 * rig.h, 0.012 * rig.h),
  });
}

const target = new THREE.Vector3();
const joint = new THREE.Vector3(), end = new THREE.Vector3();
const axis = new THREE.Vector3(), pole = new THREE.Vector3();
const original = new THREE.Vector3(), aim = new THREE.Vector3();
const inverse = new THREE.Matrix4();
const swing = new THREE.Quaternion();

// Solve in the socket's parent space so squash and giant mode cannot change
// the segment lengths. The authored elbow direction picks the bend plane.
function reach(path, desired, blend) {
  const { upper, hinge, end: tip, offset } = path;
  const start = upper.position;
  hinge.updateWorldMatrix(true, false);
  inverse.copy(upper.parent.matrixWorld).invert();
  joint.setFromMatrixPosition(hinge.matrixWorld).applyMatrix4(inverse);
  tip.localToWorld(end.copy(offset)).applyMatrix4(inverse);
  desired.applyMatrix4(inverse).lerp(end, 1 - blend);
  const a = joint.distanceTo(start), b = end.distanceTo(joint);
  axis.copy(desired).sub(start);
  const distance = axis.length();
  if (distance < 0.001 || a < 0.001 || b < 0.001) return;
  axis.multiplyScalar(1 / distance);
  const length = THREE.MathUtils.clamp(distance, Math.abs(a - b) + 0.001, (a + b) * 0.994);
  const forward = (a * a - b * b + length * length) / (2 * length);
  pole.copy(joint).sub(start).addScaledVector(axis, -axis.dot(original.copy(joint).sub(start)));
  if (pole.lengthSq() < 0.00001) {
    if (Math.abs(axis.z) < 0.92) pole.set(-axis.y, axis.x, 0);
    else pole.set(0, -axis.z, axis.y);
  }
  aim.copy(axis).multiplyScalar(forward).addScaledVector(pole.normalize(), Math.sqrt(Math.max(0, a * a - forward * forward)));
  swing.setFromUnitVectors(original.copy(joint).sub(start).normalize(), aim.normalize());
  upper.quaternion.premultiply(swing);
  desired.copy(axis).multiplyScalar(length).add(start).applyMatrix4(upper.parent.matrixWorld);
  hinge.parent.worldToLocal(desired).sub(hinge.position).normalize();
  tip.localToWorld(end.copy(offset));
  hinge.parent.worldToLocal(end).sub(hinge.position).normalize();
  swing.setFromUnitVectors(end, desired);
  hinge.quaternion.premultiply(swing);
}

export function aimStrike(fighter, frame) {
  const { move, strikeContact, size } = fighter;
  const first = move.hb[0], last = move.hb[move.hb.length - 1];
  const opening = Math.max(0, first.f0 - (move.strong ? 4 : 2));
  if (frame <= opening || frame > last.f1 + 6) return;
  const path = strikePath(fighter);
  if (!path) return;
  path.end.localToWorld(end.copy(path.offset));
  if (strikeContact && frame >= strikeContact.frame) {
    const settle = 1 - smooth(frame, strikeContact.frame, strikeContact.frame + 5);
    if (settle > 0) {
      target.set(strikeContact.x, strikeContact.y, THREE.MathUtils.lerp(end.z, 0.12, 0.55));
      reach(path, target, 0.96 * settle);
    }
    return;
  }
  const weight = smooth(frame, opening, first.f0) * (1 - smooth(frame, last.f1, last.f1 + 6));
  target.set(fighter.renderX + first.x * size * fighter.facing,
    fighter.renderY + first.y * size, end.z * 0.82);
  reach(path, target, weight * (path.blade ? 0.59 : 0.72));
}

const wristBasis = new THREE.Matrix4();
const wristGoal = new THREE.Quaternion(), wristParent = new THREE.Quaternion();
const wristAcross = new THREE.Vector3(), wristUp = new THREE.Vector3(), palmNormal = new THREE.Vector3();
const wristOrigin = new THREE.Vector3(), clapGoal = new THREE.Vector3(), limitAxis = new THREE.Vector3();
const palms = ['R', 'L'].map(side => ({
  side, orientation: new THREE.Quaternion(), offset: new THREE.Vector3(), limit: new THREE.Vector3(), radius: 0,
}));

export function meetClap(fighter, frame, clap) {
  const contactFrame = clap.frame;
  const weight = smooth(frame, contactFrame - 4, contactFrame) *
    (1 - smooth(frame, contactFrame + 1, contactFrame + 9));
  if (weight <= 0 || !fighter.rig.wristR) return;
  const { rig, facing, size } = fighter;
  clapGoal.set(fighter.renderX + facing * size * clap.reach, fighter.renderY + fighter.h * clap.height, size * .30);
  for (let i = 0; i < palms.length; i++) {
    const palm = palms[i], side = palm.side;
    const wrist = rig['wrist' + side], arm = rig['arm' + side], elbow = rig['elbow' + side];
    const finger = rig.handPose?.[i].digits[1][0];
    // Point the long axis through the strike and face the palm toward its mate.
    wristUp.set(-facing, -.13, 0).normalize();
    palmNormal.set(0, 0, (i === 0 ? -1 : 1) * facing);
    wristAcross.crossVectors(wristUp, palmNormal);
    wristBasis.makeBasis(wristAcross, wristUp, palmNormal);
    palm.orientation.setFromRotationMatrix(wristBasis);
    palm.offset.set(0, (finger?.position.y ?? -.17) * .83, .054).applyQuaternion(palm.orientation).multiplyScalar(size);
    arm.getWorldPosition(palm.limit).add(palm.offset);
    palm.radius = (elbow.position.length() + wrist.position.length()) * size * .955;
  }
  // Agree on one point within the reach of both arms before setting the wrists.
  for (let pass = 0; pass < 4; pass++) for (const palm of palms) {
    limitAxis.copy(clapGoal).sub(palm.limit);
    if (limitAxis.lengthSq() > palm.radius * palm.radius) {
      clapGoal.copy(palm.limit).add(limitAxis.setLength(palm.radius));
    }
  }
  for (const palm of palms) {
    const side = palm.side, wrist = rig['wrist' + side];
    target.copy(clapGoal).sub(palm.offset);
    reach({ upper: rig['arm' + side], hinge: rig['elbow' + side], end: wrist, offset: wristOrigin }, target, weight);
    wrist.parent.getWorldQuaternion(wristParent).invert();
    wristGoal.multiplyQuaternions(wristParent, palm.orientation);
    wrist.quaternion.slerp(wristGoal, weight * .98);
  }
}
