// One seamless scan of surface height, with separate channels for skin,
// woven fabric, leather and hard finishes. Rest-space directions follow the
// sculpture through rotations and finger or cloth deformation.
export function applyFighterFinish(shader, rig, texture, rim, dye, dyeStrength, portrait) {
  shader.uniforms.fighterFinish = { value: texture };
  shader.uniforms.fighterRim = { value: rim };
  shader.uniforms.bodyHit = rig.contact.strength;
  shader.uniforms.bodyCenter = rig.contact.center;
  shader.uniforms.bodyRadius = rig.contact.radius;
  shader.vertexShader = `
    attribute vec3 bodyMaterial;
    attribute vec4 bodyFinish;
    varying vec3 vSurface;
    varying vec3 vRest;
    varying vec3 vRestNormal;
    varying vec3 vTreatment;
    varying vec2 vStrikePoint;
  ` + shader.vertexShader.replace('#include <project_vertex>', `
    #include <project_vertex>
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
  if (dye) {
    shader.uniforms.fighterPalette = { value: dye };
    shader.uniforms.dyeStrength = { value: dyeStrength };
    shader.fragmentShader = 'uniform highp sampler3D fighterPalette; uniform float dyeStrength;\n' + shader.fragmentShader;
  }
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
      diffuseColor.rgb *= 1.0 + relief * (.17 + .11 * fabric) + abrasion * hard * .042;
      ${dye ? `vec3 dyed = texture(fighterPalette, (clamp(diffuseColor.rgb, 0.0, 1.0) * 15.0 + .5) / 16.0).rgb;
      diffuseColor.rgb = mix(diffuseColor.rgb, dyed, vSurface.z * dyeStrength * (1.0 - skin * .68));` : ''}
    `)
    .replace('#include <roughnessmap_fragment>', `
      float roughnessFactor = clamp(vSurface.x + relief * .18 - hard * abrasion * .071, .24, .94);
    `)
    .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vSurface.y * (1.0 - .72 * skin);')
    .replace('#include <normal_fragment_maps>', `
      #include <normal_fragment_maps>
      float physicalRelief = relief * dot(vec4(skin, fabric, leather, hard), vec4(.0023, .0039, .0064, .0049));
      normal = finishNormal(normal, -vViewPosition, physicalRelief);
    `)
    .replace('#include <opaque_fragment>', `
      vec3 toEye = normalize(vViewPosition);
      float edge = 1.0 - max(0.0, dot(normal, toEye));
      float backlit = smoothstep(-.36, .76, normal.y);
      float scatter = skin * edge * edge * (.04 + .055 * backlit);
      outgoingLight += diffuseColor.rgb * scatter * vec3(1.04, .84, .68);
      outgoingLight += fighterRim * edge * edge * edge * (.019 + ${portrait ? '.085' : '.067'} * backlit);
      float strike = 1.0 - smoothstep(0.0, max(.001, bodyRadius), distance(vStrikePoint, bodyCenter));
      outgoingLight += bodyHit * strike * strike * vec3(1.0, .81, .56);
      #include <opaque_fragment>
    `);
}
