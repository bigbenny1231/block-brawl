import * as THREE from '../../lib/three.module.min.js';

const size = 15;

// The body, depth and distance passes must deform identically. Blending rigid
// transforms here keeps the elbow and shoulder from collapsing as they turn.
const blendSkin = `
  vec4 skinRotation = bodyRotation[int(skinIndex.x)];
  vec4 skinShift = bodyTranslation[int(skinIndex.x)] * skinWeight.x;
  vec4 sumRotation = skinRotation * skinWeight.x;
  for (int i = 1; i < 4; i++) {
    vec4 q = bodyRotation[int(skinIndex[i])];
    float w = dot(skinRotation, q) < 0.0 ? -skinWeight[i] : skinWeight[i];
    sumRotation += q * w;
    skinShift += bodyTranslation[int(skinIndex[i])] * w;
  }
  float invLength = inversesqrt(max(dot(sumRotation, sumRotation), 0.00001));
  skinRotation = sumRotation * invLength;
  skinShift *= invLength;
`;
const declarations = `
  uniform vec4 bodyRotation[${size}];
  uniform vec4 bodyTranslation[${size}];
  vec3 rotateBody(vec4 q, vec3 p) {
    return p + 2.0 * cross(q.xyz, cross(q.xyz, p) + q.w * p);
  }
`;
const skinPosition = `
  vec3 translation = 2.0 * (skinRotation.w * skinShift.xyz
    - skinShift.w * skinRotation.xyz + cross(skinRotation.xyz, skinShift.xyz));
  transformed = rotateBody(skinRotation, transformed) + translation;
`;

export function preserveBodyVolume(rig, mesh) {
  const rotations = Array.from({ length: size }, () => new THREE.Vector4());
  const translations = Array.from({ length: size }, () => new THREE.Vector4());
  const inverse = new THREE.Matrix4(), local = new THREE.Matrix4();
  const q = new THREE.Quaternion(), dual = new THREE.Quaternion();
  const origin = new THREE.Vector3();
  const applySkin = shader => {
    shader.uniforms.bodyRotation = { value: rotations };
    shader.uniforms.bodyTranslation = { value: translations };
    shader.vertexShader = declarations + shader.vertexShader
      .replace('#include <skinbase_vertex>', blendSkin)
      .replace('#include <skinnormal_vertex>', 'objectNormal = rotateBody(skinRotation, objectNormal);')
      .replace('#include <skinning_vertex>', skinPosition);
  };

  const material = mesh.material;
  const paint = material.onBeforeCompile;
  const paintKey = material.customProgramCacheKey();
  material.onBeforeCompile = shader => { paint(shader); applySkin(shader); };
  material.customProgramCacheKey = () => paintKey + '-volume';

  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  const distance = new THREE.MeshDistanceMaterial();
  for (const material of [depth, distance]) {
    material.onBeforeCompile = applySkin;
    material.customProgramCacheKey = () => 'body-volume';
  }
  mesh.customDepthMaterial = rig.mats.bodyDepth = depth;
  mesh.customDistanceMaterial = rig.mats.bodyDistance = distance;

  rig.updateBodySkin = () => {
    mesh.updateWorldMatrix(true, false);
    inverse.copy(mesh.matrixWorld).invert();
    const { bones, boneInverses } = mesh.skeleton;
    for (let i = 0; i < bones.length; i++) {
      bones[i].updateWorldMatrix(true, false);
      local.multiplyMatrices(inverse, bones[i].matrixWorld).multiply(boneInverses[i]).multiply(mesh.bindMatrix);
      q.setFromRotationMatrix(local).normalize();
      rotations[i].set(q.x, q.y, q.z, q.w);
      origin.setFromMatrixPosition(local).multiplyScalar(0.5);
      dual.set(origin.x, origin.y, origin.z, 0).multiply(q);
      translations[i].set(dual.x, dual.y, dual.z, dual.w);
    }
  };
  rig.updateBodySkin();
}
