// Front and rear paint share a closed surface. Shoulder, thigh and chest
// weights are stored per vertex, so the costume bends with the combat rig.
import * as THREE from '../../lib/three.module.min.js';
import { PALETTES } from '../characters.js';
import { paletteMap } from './hero-sculpt.js';
import { preserveBodyVolume } from './body-skinning.js';
import { fitProportions } from './body-proportions.js';
import { sculptFists, shapeGammoth } from './body-sculpt.js';

const forms = new Map();
const fittedForms = new Map();
const wrappedPaint = new Set(['bolt', 'pipper', 'webline', 'venomaw']);
const mounted = new Set(['fizz', 'skiff', 'hip-hop']);
let paint, finish;

export const hasBody = id => forms.has(id);
export const hasFullBody = id => forms.has(id) && !mounted.has(id);

export function installBodies(buffer, texture, finishTexture) {
  const data = new DataView(buffer);
  const decoder = new TextDecoder();
  let offset = 0;
  function byte() { return data.getUint8(offset++); }
  function short() { const n = data.getUint16(offset, true); offset += 2; return n; }
  function float() { const n = data.getFloat32(offset, true); offset += 4; return n; }
  function string(length) {
    const result = decoder.decode(new Uint8Array(buffer, offset, length));
    offset += length;
    return result;
  }
  if (string(4) !== 'BBS1') throw Error('Invalid fighter body file');
  const count = byte();
  for (let model = 0; model < count; model++) {
    const id = string(byte()), row = byte(), column = byte();
    const vertices = short(), triangles = short();
    const min = [float(), float(), float()], span = [float(), float(), float()];
    const position = Float32Array.from({length: vertices * 3}, (_, i) => min[i % 3] + span[i % 3] * short() / 65535);
    const front = new Float32Array(vertices * 2), rear = new Float32Array(vertices * 3);
    for (let i = 0; i < vertices; i++) {
      const x = short() / 65535, y = short() / 65535, backX = short() / 65535;
      front[i * 2] = (column * 512 + 3 + x * 250) / 2048;
      front[i * 2 + 1] = 1 - (row * 384 + 3 + y * 378) / 3072;
      rear[i * 3] = (column * 512 + 259 + backX * 250) / 2048;
      rear[i * 3 + 1] = front[i * 2 + 1];
    }
    for (let i = 0; i < vertices; i++) rear[i * 3 + 2] = byte() / 255;
    const joints = new Uint8Array(buffer, offset, vertices * 4); offset += joints.length;
    const weights = new Uint8Array(buffer, offset, vertices * 4); offset += weights.length;
    const geometry = new THREE.BufferGeometry();
    geometry.setIndex(new THREE.BufferAttribute(Uint16Array.from({length: triangles * 3}, short), 1));
    geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
    geometry.setAttribute('uv', new THREE.BufferAttribute(front, 2));
    geometry.setAttribute('bodyRear', new THREE.BufferAttribute(rear, 3));
    geometry.setAttribute('skinIndex', new THREE.BufferAttribute(joints, 4));
    geometry.setAttribute('skinWeight', new THREE.BufferAttribute(weights, 4, true));
    if (wrappedPaint.has(id)) {
      const color = new Uint8Array(buffer, offset, vertices * 3); offset += color.length;
      geometry.setAttribute('wrapColor', new THREE.BufferAttribute(color, 3, true));
    }
    if (id === 'gammoth') shapeGammoth(position);
    geometry.computeVertexNormals();
    if (mounted.has(id)) {
      const cell = ['fizz','skiff','hip-hop'].indexOf(id);
      const side = new Float32Array(vertices * 3);
      for (let i = 0; i < vertices; i++) {
        const facing = geometry.attributes.normal.getX(i);
        const z = (position[i * 3 + 2] - min[2]) / span[2];
        const y = (position[i * 3 + 1] - min[1]) / span[1];
        side[i * 3] = (cell * 512 + (facing > 0 ? 256 : 0) + 3 + (facing > 0 ? 1 - z : z) * 250) / 2048;
        side[i * 3 + 1] = 1 - (2688 + 3 + (1 - y) * 378) / 3072;
        side[i * 3 + 2] = THREE.MathUtils.smoothstep(Math.abs(facing), .30, .80);
      }
      geometry.setAttribute('chassisSide', new THREE.BufferAttribute(side, 3));
    }
    geometry.computeBoundingSphere();
    geometry.userData.sharedBody = true;
    forms.set(id, geometry);
  }
  if (offset !== buffer.byteLength) throw Error('Invalid fighter body length');
  fittedForms.clear();
  paint = texture;
  finish = finishTexture;
  finish.anisotropy = 4;
}

// Soles and toe boxes follow the foot. The upper blends into the shin so
// a deep bend cannot fold the toe under itself.
function stabilizeShoes(geometry, rig) {
  const { position, skinIndex, skinWeight } = geometry.attributes;
  const ankle = -rig.sole.position.y;
  const smooth = THREE.MathUtils.smoothstep;
  for (let i = 0; i < position.count; i++) {
    const bone = skinIndex.getX(i);
    if (bone < 9) continue;
    const y = position.getY(i), z = position.getZ(i);
    const hard = 1 - smooth(y, ankle * .61, ankle * (z > ankle * .37 ? 1.22 : 1.03));
    if (hard <= 0) continue;
    const foot = bone < 12 ? 11 : 14, shin = foot - 1;
    let weight = 0;
    for (let j = 0; j < 4; j++) {
      if (skinIndex.getComponent(i, j) === foot) weight += skinWeight.getComponent(i, j);
    }
    weight = THREE.MathUtils.lerp(weight, 1, hard);
    skinIndex.setXYZW(i, foot, shin, 0, 0);
    skinWeight.setXYZW(i, weight, 1 - weight, 0, 0);
  }
}

export function fitBody(rig, character, cosmetics) {
  const source = forms.get(character.id);
  if (!source) return;
  const volume = hasFullBody(character.id) && rig.spine;
  let geometry = source;
  if (volume) {
    const reshape = fitProportions(rig, character.id);
    geometry = fittedForms.get(character.id);
    if (!geometry) {
      geometry = source.clone();
      reshape(geometry);
      stabilizeShoes(geometry, rig);
      sculptFists(geometry, character.id, rig);
      fittedForms.set(character.id, geometry);
    }
  }
  const material = new THREE.MeshStandardMaterial({map: paint, roughness: .74, metalness: .04});
  material.color = rig.mats.matte.color;
  material.emissive = rig.mats.matte.emissive;
  const rim = new THREE.Color(character.fx[1]).lerp(new THREE.Color('#e5efff'), 0.66);
  const dye = PALETTES[cosmetics.skin]?.fn && paletteMap(cosmetics.skin);
  const protectSkin = !!character.look || ['blockjack', 'rivet', 'pipper', 'bristle', 'malgore'].includes(character.id);
  const wrapped = geometry.hasAttribute('wrapColor');
  const chassis = geometry.hasAttribute('chassisSide');
  material.customProgramCacheKey = () => 'painted-body-' + Boolean(dye) + '-' + protectSkin + '-' + chassis + '-' + wrapped;
  material.onBeforeCompile = shader => {
    shader.uniforms.bodyRim = { value: rim };
    shader.uniforms.bodyFinish = {value: finish};
    shader.uniforms.bodyHit = rig.contact.strength;
    shader.uniforms.bodyCenter = rig.contact.center;
    shader.uniforms.bodyRadius = rig.contact.radius;
    shader.vertexShader = 'attribute vec3 bodyRear; varying vec3 rear; varying vec2 bodyWorld; varying float flank;\n' +
      shader.vertexShader.replace('#include <project_vertex>',
        '#include <project_vertex>\nrear=bodyRear; flank=abs(normal.z); bodyWorld=(modelMatrix*vec4(transformed,1.)).xy;');
    shader.fragmentShader = 'varying vec3 rear; varying vec2 bodyWorld; varying float flank; uniform sampler2D bodyFinish; uniform vec3 bodyRim; uniform float bodyHit,bodyRadius; uniform vec2 bodyCenter;\n' + shader.fragmentShader;
    if (wrapped) {
      shader.vertexShader = 'attribute vec3 wrapColor; varying vec3 garmentColor;\n' +
        shader.vertexShader.replace('rear=bodyRear;', 'garmentColor=wrapColor;rear=bodyRear;');
      shader.fragmentShader = 'varying vec3 garmentColor;\n' + shader.fragmentShader;
    }
    if (chassis) {
      shader.vertexShader = 'attribute vec3 chassisSide; varying vec3 sidePaint;\n' +
        shader.vertexShader.replace('rear=bodyRear;', 'sidePaint=chassisSide;rear=bodyRear;');
      shader.fragmentShader = 'varying vec3 sidePaint;\n' + shader.fragmentShader;
    }
    if (dye) {
      shader.uniforms.bodyPalette = {value: dye};
      shader.fragmentShader = 'uniform highp sampler3D bodyPalette;\n' + shader.fragmentShader;
    }
    shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', `
      float faceWeight = smoothstep(.17,.83,rear.z);
      float paintDetail = smoothstep(.24,.72,flank);
      float mipBias = ${chassis ? '0.0' : '1.55 * (1. - paintDetail)'};
      vec3 pigment = mix(texture2D(map,rear.xy,mipBias).rgb, texture2D(map,vMapUv,mipBias).rgb, faceWeight);
      ${wrapped ? 'pigment=mix(pigment,sRGBTransferEOTF(vec4(garmentColor,1.)).rgb,mix(.93,.62,paintDetail));' : ''}
      ${chassis ? 'pigment=mix(pigment,texture2D(map,sidePaint.xy).rgb,sidePaint.z);' : ''}
      ${dye ? `float amount=smoothstep(.012,.12,max(max(pigment.r,pigment.g),pigment.b)-min(min(pigment.r,pigment.g),pigment.b));
        ${protectSkin ? 'if(pigment.r>1.12*pigment.g && pigment.g>1.04*pigment.b)amount=0.;' : ''}
        pigment=mix(pigment,texture(bodyPalette,(clamp(pigment,0.,1.)*15.+.5)/16.).rgb,amount);` : ''}
      diffuseColor.rgb*=pigment;
      vec3 surface = mix(texture2D(bodyFinish,rear.xy).rgb, texture2D(bodyFinish,vMapUv).rgb, faceWeight);
      ${chassis ? 'surface=mix(surface,texture2D(bodyFinish,sidePaint.xy).rgb,sidePaint.z);' : ''}`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=max(.38,surface.y);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=surface.z;')
      .replace('#include <normal_fragment_maps>', `
        #include <normal_fragment_maps>
        vec3 dx = dFdx(-vViewPosition), dy = dFdy(-vViewPosition);
        vec3 du = cross(dy, normal), dv = cross(normal, dx);
        float det = dot(dx, du);
        float relief = surface.x * mix(.0007,.0038,paintDetail);
        vec3 groove = sign(det) * (dFdx(relief) * du + dFdy(relief) * dv);
        normal = normalize(normal * max(abs(det), 0.000001) - groove);
      `)
      .replace('#include <opaque_fragment>', `
      outgoingLight=mix(diffuseColor.rgb+totalEmissiveRadiance,outgoingLight,.78);
      float edge = 1.0 - max(0.0, dot(normalize(normal), normalize(vViewPosition)));
      outgoingLight += bodyRim * edge * edge * edge * (0.045 + 0.13 * smoothstep(-0.35,0.72,normal.y));
      float strike=1.-smoothstep(0.,max(.001,bodyRadius),distance(bodyWorld,bodyCenter));
      outgoingLight+=bodyHit*strike*strike*vec3(1.,.81,.56);
      #include <opaque_fragment>`);
  };
  const bones = [rig.face, rig.hips, rig.spine, rig.armR, rig.elbowR, rig.wristR, rig.armL, rig.elbowL,
    rig.wristL, rig.legR, rig.kneeR, rig.ankleR, rig.legL, rig.kneeL, rig.ankleL];
  const mesh = new THREE.SkinnedMesh(geometry, material);
  if (mesh.morphTargetInfluences) mesh.morphTargetInfluences.fill(0.68);
  mesh.name = 'body-' + character.id;
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  rig.face.add(mesh);
  rig.root.updateMatrixWorld(true);
  mesh.bind(new THREE.Skeleton(bones.map(bone => bone || rig.hips)), mesh.matrixWorld.clone());
  rig.mats.body = material;
  rig.body = mesh;
  if (volume) preserveBodyVolume(rig, mesh);
}
