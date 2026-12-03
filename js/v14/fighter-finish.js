import { addFighterPalette } from './fighter-palette.js';

// One seamless scan of surface height, with separate channels for skin,
// woven fabric, leather and hard finishes. Rest-space directions follow the
// sculpture through rotations and finger or cloth deformation.
export function applyFighterFinish(shader, rig, texture, rim, palette, portrait, reference, stonehide) {
  shader.uniforms.fighterFinish = { value: texture };
  shader.uniforms.fighterRim = { value: rim };
  if (reference) shader.uniforms.referenceFinish = { value: reference };
  shader.uniforms.bodyHit = rig.contact.strength;
  shader.uniforms.bodyCenter = rig.contact.center;
  shader.uniforms.bodyRadius = rig.contact.radius;
  shader.vertexShader = `
    ${reference ? 'attribute vec4 referenceUv; varying vec4 vReferenceUv;' : ''}
    attribute vec3 bodyMaterial;
    attribute vec4 bodyFinish;
    varying vec3 vSurface;
    varying vec3 vRest;
    varying vec3 vRestNormal;
    varying vec3 vTreatment;
    varying vec2 vStrikePoint;
  ` + shader.vertexShader.replace('#include <project_vertex>', `
    #include <project_vertex>
    ${reference ? 'vReferenceUv = referenceUv;' : ''}
    vSurface = bodyMaterial;
    vTreatment = bodyFinish.xyz;
    vRest = position;
    vRestNormal = normal;
    vStrikePoint = (modelMatrix * vec4(transformed, 1.0)).xy;
  `);
  shader.fragmentShader = `
    varying vec3 vSurface;
    varying vec3 vRest;
    varying vec3 vRestNormal;
    varying vec3 vTreatment;
    varying vec2 vStrikePoint;
    ${reference ? 'uniform sampler2D referenceFinish; varying vec4 vReferenceUv;' : ''}
    uniform sampler2D fighterFinish;
    uniform vec3 fighterRim;
    uniform float bodyHit;
    uniform vec2 bodyCenter;
    uniform float bodyRadius;

    vec4 sampleTreatment(vec3 bindPosition, vec3 bindNormal) {
      vec3 weight = pow(abs(normalize(bindNormal)), vec3(5.0));
      weight /= max(0.001, weight.x + weight.y + weight.z);
      vec3 p = bindPosition * 2.15;
      return texture2D(fighterFinish, p.yz) * weight.x
           + texture2D(fighterFinish, p.xz) * weight.y
           + texture2D(fighterFinish, p.xy) * weight.z;
    }

    vec3 finishNormal(vec3 n, vec3 p, float height) {
      vec3 dx = dFdx(p);
      vec3 dy = dFdy(p);
      vec3 u = cross(dy, n), v = cross(n, dx);
      float det = dot(dx, u);
      vec3 gradient = (dFdx(height) * u + dFdy(height) * v) * sign(det);
      return normalize(max(abs(det), 1e-9) * n - gradient);
    }
  ` + shader.fragmentShader;
  addFighterPalette(shader, palette);
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <color_fragment>', `
      #include <color_fragment>
      float skin = vTreatment.x;
      float leather = vTreatment.y * (1.0 - skin);
      float hard = vTreatment.z * (1.0 - skin);
      float fabric = 1.0 - max(max(skin, leather), hard);
      vec4 finish = sampleTreatment(vRest, vRestNormal);
      float relief = dot(finish - .5, vec4(skin, fabric, leather, hard));
      float abrasion = smoothstep(.08, .31, length(dFdx(vRestNormal)) + length(dFdy(vRestNormal)));
      ${reference ? `
        float facing = normalize(vRestNormal).z;
        vec4 front = texture2D(referenceFinish, vReferenceUv.xz);
        vec4 rear = texture2D(referenceFinish, vReferenceUv.yz);
        float frontCoverage = smoothstep(.06,.70,facing) * front.a;
        float rearCoverage = smoothstep(.06,.70,-facing) * rear.a;
        vec3 colorBalance = vec3(1.19, 1.25, 1.13);
        diffuseColor.rgb = mix(diffuseColor.rgb, front.rgb * colorBalance, vReferenceUv.w * frontCoverage);
        diffuseColor.rgb = mix(diffuseColor.rgb, rear.rgb * colorBalance, vReferenceUv.w * rearCoverage);
      ` : ''}
      diffuseColor.rgb *= 1.0 + relief * (.17 + .11 * fabric) + abrasion * hard * .042;
      ${stonehide ? `
        float luminance = dot(diffuseColor.rgb, vec3(.2126,.7152,.0722));
        diffuseColor.rgb = mix(diffuseColor.rgb, luminance * vec3(.80,.94,1.10), skin * .97);
      ` : palette.dye ? `diffuseColor.rgb = shadeFighterPalette(diffuseColor.rgb,
        vSurface.z * (1.0 - skin * ${palette.protectSkin ? '.93' : '.03'}) ${palette.greenPipper ? '* (1.0 - leather * .95)' : ''});` : ''}
    `)
    .replace('#include <roughnessmap_fragment>', `
      float roughnessFactor = clamp(vSurface.x + relief * .22 - hard * abrasion * .095, .24, .94);
    `)
    .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vSurface.y * (1.0 - .72 * skin);')
    .replace('#include <normal_fragment_maps>', `
      #include <normal_fragment_maps>
      float physicalRelief = relief * dot(vec4(skin, fabric, leather, hard), vec4(.0018, .0027, .0046, .0044));
      normal = finishNormal(normal, -vViewPosition, physicalRelief);
    `)
    .replace('#include <opaque_fragment>', `
      vec3 toEye = normalize(vViewPosition);
      float edge = 1.0 - max(0.0, dot(normal, toEye));
      float backlit = smoothstep(-.36, .76, normal.y);
      float scatter = skin * edge * edge * (.035 + .052 * backlit);
      outgoingLight += diffuseColor.rgb * scatter * vec3(1.04, .84, .68);
      outgoingLight += fighterRim * edge * edge * edge * (.019 + ${portrait ? '.085' : '.067'} * backlit);
      float strike = 1.0 - smoothstep(0.0, max(.001, bodyRadius), distance(vStrikePoint, bodyCenter));
      outgoingLight += bodyHit * strike * strike * vec3(1.0, .81, .56);
      #include <opaque_fragment>
    `);
}
