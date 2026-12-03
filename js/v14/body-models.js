import * as THREE from '../../lib/three.module.min.js';
import { fighterPalette } from './fighter-palette.js';
import { preserveBodyVolume } from './body-skinning.js';
import { fitProportions, ARM_BIND_SPLAY } from './body-proportions.js';
import { addFingerBones } from './hand-rig.js';
import { applyFighterFinish } from './fighter-finish.js';

const forms = new Map();
const mounted = new Set(['fizz', 'skiff', 'hip-hop']);
const pigment = Float32Array.from({ length: 256 }, (_, value) => THREE.ColorManagement.toWorkingColorSpace(
  new THREE.Color().setRGB(value / 255, 0, 0), THREE.SRGBColorSpace).r);
let finishMap, fittedMap;

export const hasBody = id => forms.has(id);
export const hasFullBody = id => forms.has(id) && !mounted.has(id);

export function installBodies(buffer, detailTexture, { replaceRoster = true, reference = null } = {}) {
  const data = new DataView(buffer);
  const decoder = new TextDecoder();
  const loaded = new Map();
  let offset = 0;
  const byte = () => data.getUint8(offset++);
  function short() { const number = data.getUint16(offset, true); offset += 2; return number; }
  function long() { const number = data.getUint32(offset, true); offset += 4; return number; }
  function float() { const number = data.getFloat32(offset, true); offset += 4; return number; }
  function bytes(length) {
    const values = new Uint8Array(buffer, offset, length);
    offset += length;
    return values;
  }
  const format = decoder.decode(bytes(4));
  const mapped = format === 'BBA3';
  if (!mapped && format !== 'BBA2') throw Error('Invalid fighter sculpture file');
  const count = byte();
  for (let model = 0; model < count; model++) {
    const id = decoder.decode(bytes(byte()));
    const vertices = short(), triangles = long();
    const min = [float(), float(), float()], span = [float(), float(), float()];
    const position = Float32Array.from({ length: vertices * 3 }, (_, i) => min[i % 3] + span[i % 3] * short() / 65535);
    const joints = bytes(vertices * 4), weights = bytes(vertices * 4);
    const albedo = Float32Array.from(bytes(vertices * 3), channel => pigment[channel]);
    const settings = bytes(vertices * 3), finish = bytes(vertices * 4);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
    geometry.setAttribute('color', new THREE.BufferAttribute(albedo, 3));
    geometry.setAttribute('bodyMaterial', new THREE.BufferAttribute(settings, 3, true));
    geometry.setAttribute('bodyFinish', new THREE.BufferAttribute(finish, 4, true));
    geometry.setAttribute('skinIndex', new THREE.BufferAttribute(joints, 4));
    geometry.setAttribute('skinWeight', new THREE.BufferAttribute(weights, 4, true));
    if (mapped) {
      const uv = Uint16Array.from({ length: vertices * 4 }, short);
      geometry.setAttribute('referenceUv', new THREE.BufferAttribute(uv, 4, true));
    }
    geometry.setIndex(new THREE.BufferAttribute(Uint16Array.from({ length: triangles * 3 }, short), 1));
    geometry.computeVertexNormals();
    geometry.computeBoundingSphere();
    geometry.userData.sharedBody = true;
    geometry.userData.cloth = finish.subarray(3).some((value, i) => i % 4 === 0 && value > 0);
    if (loaded.has(id)) throw Error('Duplicate fighter sculpture: ' + id);
    loaded.set(id, geometry);
  }
  if (offset !== buffer.byteLength) throw Error('Invalid fighter sculpture length');
  if (replaceRoster) {
    for (const geometry of forms.values()) geometry.dispose();
    fittedMap = null;
    forms.clear();
  }
  for (const [id, geometry] of loaded) {
    forms.get(id)?.dispose();
    forms.set(id, geometry);
  }
  finishMap = detailTexture;
  if (reference) fittedMap = reference;
}

function materialFor(rig, character, cosmetics, geometry, portrait = false) {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .72, metalness: .14 });
  material.color = rig.mats.matte.color;
  material.emissive = rig.mats.matte.emissive;
  material.envMapIntensity = portrait ? .56 : .49;
  const rim = new THREE.Color(character.fx[1]).lerp(new THREE.Color('#f0eafa'), .75);
  const palette = fighterPalette(character, cosmetics.skin);
  const reference = geometry.hasAttribute('referenceUv') ? fittedMap : null;
  const stonehide = Boolean(reference) && cosmetics.skin === 'stonehide';
  material.customProgramCacheKey = () => 'fighter-finish-' + [Boolean(palette.dye), palette.signature, palette.greenPipper, palette.protectSkin, portrait, Boolean(reference), stonehide].join('-');
  material.onBeforeCompile = shader => applyFighterFinish(shader, rig, finishMap, rim, palette, portrait, reference, stonehide);
  return material;
}

export function fitBody(rig, character, cosmetics) {
  const geometry = forms.get(character.id);
  if (!geometry) return;
  const full = hasFullBody(character.id) && rig.spine;
  if (full) fitProportions(rig, character.id);
  if (geometry.userData.cloth) {
    rig.cloth = { speed: 0, bend: 0, lastSpeed: 0, motion: { value: new THREE.Vector4() } };
  }
  const material = materialFor(rig, character, cosmetics, geometry);
  const bones = [rig.face, rig.hips, rig.spine, rig.armR, rig.elbowR, rig.wristR, rig.armL, rig.elbowL,
    rig.wristL, rig.legR, rig.kneeR, rig.ankleR, rig.legL, rig.kneeL, rig.ankleL];
  if (full) bones.push(...addFingerBones(rig, character.id));
  const mesh = new THREE.SkinnedMesh(geometry, material);
  mesh.name = 'body-' + character.id;
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  rig.face.add(mesh);
  if (full) {
    rig.armR.rotation.z = -ARM_BIND_SPLAY;
    rig.armL.rotation.z = ARM_BIND_SPLAY;
  }
  rig.root.updateMatrixWorld(true);
  mesh.bind(new THREE.Skeleton(bones.map(bone => bone || rig.hips)), mesh.matrixWorld.clone());
  if (full) {
    rig.armR.rotation.z = 0;
    rig.armL.rotation.z = 0;
  }
  rig.mats.body = material;
  rig.body = mesh;
  if (full) preserveBodyVolume(rig, mesh);
}

// Detailed heads use the same material and palette as their skinned bodies.
export function fitSculptedHead(rig, character, cosmetics, closeup = false) {
  const id = character.id + '-head';
  const geometry = (closeup ? null : forms.get(id + '-match')) ?? forms.get(id);
  if (!geometry) return false;
  const old = rig.head.children[0];
  old.traverse(object => object.geometry?.dispose());
  old.clear();
  const material = materialFor(rig, character, cosmetics, geometry, true);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'sculpted-head-' + character.id;
  mesh.castShadow = mesh.receiveShadow = true;
  rig.head.add(mesh);
  rig.mats.sculptedHead = material;
  return true;
}
