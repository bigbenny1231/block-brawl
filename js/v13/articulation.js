// The source models are batches of colored triangles. Insert a ring of vertices at
// each hinge so even a shin modeled as one long box can bend with the costume.
import * as THREE from '../../lib/three.module.min.js';

function jointGeometry(source, pivot, tip) {
  const attrs = ['position', 'normal', 'color'];
  if (source.hasAttribute('uv')) attrs.push('uv');
  const sizes = attrs.map(name => source.getAttribute(name).itemSize);
  const data = attrs.map(name => source.getAttribute(name).array);
  const out = attrs.map(() => []), weights = [], indices = [];
  function vertex(i, j = i, t = 0) {
    for (let a = 0; a < data.length; a++) {
      for (let axis = 0; axis < sizes[a]; axis++) {
        const v = data[a][i * sizes[a] + axis];
        out[a].push(v + t * (data[a][j * sizes[a] + axis] - v));
      }
    }
    const y = out[0][out[0].length - 2];
    const direction = Math.sign(pivot), radius = Math.abs(pivot);
    const rigid = tip !== undefined && source.attributes.rigidFoot?.getX(i)===1;
    const w = rigid ? 1 : THREE.MathUtils.smoothstep((y-pivot)*direction, -radius*.26, radius*.26);
    const toe = tip === undefined ? 0 : rigid ? 1 : THREE.MathUtils.smoothstep(tip-y,-radius*.13,radius*.13);
    indices.push(0, 1, tip === undefined ? 0 : 2, 0);
    weights.push(1-w, w-toe, toe, 0);
  }
  const y = i => data[0][3 * i + 1];
  function seam(i, j) { vertex(i, j, (pivot - y(i)) / (y(j) - y(i))); }
  for (let i = 0; i < data[0].length / 3; i += 3) {
    const side = [y(i) > pivot, y(i + 1) > pivot, y(i + 2) > pivot];
    if (side[0] === side[1] && side[1] === side[2]) {
      vertex(i); vertex(i + 1); vertex(i + 2);
      continue;
    }
    // Rotate the triangle so A is the lone vertex across the hinge. Keep winding.
    const k = side[0] === side[1] ? 2 : side[1] === side[2] ? 0 : 1;
    const a = i + k, b = i + (k + 1) % 3, c = i + (k + 2) % 3;
    vertex(a); seam(a,b); seam(a,c);
    seam(a,b); vertex(b); vertex(c);
    seam(a,b); vertex(c); seam(a,c);
  }
  const geo = new THREE.BufferGeometry();
  attrs.forEach((name, i) => geo.setAttribute(name, new THREE.Float32BufferAttribute(out[i], sizes[i])));
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(indices, 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(weights, 4));
  return geo;
}

function hinge(parts, pivot, tip, skeletonOnly = false) {
  const meshes = parts.children.filter(o => o.isMesh);
  if (!meshes.length && !skeletonOnly) return null;
  const upper = new THREE.Bone(), lower = new THREE.Bone();
  lower.position.y = pivot;
  upper.add(lower);
  const bones=[upper,lower];
  if(tip !== undefined){
    const foot=new THREE.Bone();foot.position.y=tip-pivot;lower.add(foot);bones.push(foot);
  }
  upper.updateMatrixWorld(true);
  // Bind in limb-local space. The enclosing hierarchy supplies the world transform.
  parts.add(upper);
  if (!meshes.length) return lower;
  const skeleton = new THREE.Skeleton(bones);
  for (const mesh of meshes) {
    const skin = new THREE.SkinnedMesh(jointGeometry(mesh.geometry, pivot, tip), mesh.material);
    skin.bind(skeleton, new THREE.Matrix4());
    skin.castShadow = mesh.castShadow; skin.receiveShadow = mesh.receiveShadow;
    skin.frustumCulled = false;
    parts.remove(mesh); parts.add(skin); mesh.geometry.dispose();
  }
  return lower;
}

export function articulate(rig, fullBody = false, skeletonOnly = false) {
  const elbow = rig.weapon.position.y * 0.48;
  const wrist=fullBody ? rig.weapon.position.y*.87 : undefined;
  rig.elbowL = hinge(rig.armL.children[0], elbow, wrist, skeletonOnly);
  rig.elbowR = hinge(rig.armR.children[0], elbow, wrist, skeletonOnly);
  if(fullBody){rig.wristL=rig.elbowL?.children[0];rig.wristR=rig.elbowR?.children[0];}
  if (rig.elbowR) {
    (rig.wristR || rig.elbowR).add(rig.weapon);
    rig.weapon.position.y -= rig.wristR ? wrist : elbow;
  }
  const knee = -rig.legR.position.y * 0.50;
  const ankle = fullBody && !rig.rearLegs ? knee*1.68 : undefined;
  rig.kneeL = hinge(rig.legL.children[0], knee, ankle, skeletonOnly);
  rig.kneeR = hinge(rig.legR.children[0], knee, ankle, skeletonOnly);
  if(ankle !== undefined && rig.kneeR && rig.kneeL){
    rig.ankleL=rig.kneeL.children[0];rig.ankleR=rig.kneeR.children[0];
    const height=rig.head.position.y*.42;
    const spine=hinge(rig.torso,height,undefined,skeletonOnly);
    if(spine){
      rig.spine=spine;
      const attachments=[rig.head,rig.armR,rig.armL,rig.cape,
        ...rig.accessories.filter(a=>a.hinge.parent===rig.torso && a.hinge.position.y>height).map(a=>a.hinge)];
      for(const node of attachments)if(node){spine.add(node);node.position.y-=height;}
    }
  }
  rig.sole = new THREE.Object3D();
  (rig.ankleR || rig.kneeR || rig.legR).add(rig.sole);
  rig.sole.position.y = -rig.legR.position.y - (rig.ankleR ? ankle : rig.kneeR ? knee : 0);

}

export function lightCostume(rig, color) {
  // A character-colored grazing light keeps dark costumes legible on dark stages.
  // The existing material still handles environment reflections, shadows and hit flashes.
  // Track the point of contact on the victim while knockback carries it away.
  rig.contact = {
    center: { value: new THREE.Vector2() }, radius: { value: 1 }, strength: { value: 0 },
  };
  const rim = new THREE.Color(color).lerp(new THREE.Color('#e5efff'), 0.55);
  for (const material of [rig.mats.matte, rig.mats.metal]) {
    material.onBeforeCompile = shader => {
      shader.uniforms.fighterRim = { value: rim };
      shader.uniforms.strikeCenter = rig.contact.center;
      shader.uniforms.strikeRadius = rig.contact.radius;
      shader.uniforms.strikeGlow = rig.contact.strength;
      shader.vertexShader = 'varying vec2 combatPosition;\n' + shader.vertexShader.replace(
        '#include <project_vertex>',
        '#include <project_vertex>\ncombatPosition = (modelMatrix * vec4(transformed,1.0)).xy;'
      );
      shader.fragmentShader = 'varying vec2 combatPosition; uniform vec3 fighterRim; uniform vec2 strikeCenter; uniform float strikeRadius; uniform float strikeGlow;\n' + shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `float grazing = pow(1.0 - clamp(dot(normalize(normal), normalize(vViewPosition)), 0.0, 1.0), 3.0);
         outgoingLight += fighterRim * grazing * (0.12 + 0.22 * smoothstep(-0.5, 0.7, normal.y));
         float contact = 1.0 - smoothstep(0.0, strikeRadius, distance(combatPosition, strikeCenter));
         outgoingLight += vec3(1.0,0.81,0.56) * strikeGlow * contact * contact;
         #include <opaque_fragment>`
      );
    };
  }
}

// Each stance defines guard height, foot stagger and torso angle. The motion
// profile already used for attacks determines how the fighter carries that guard.
const guards = {
  swing:      [0.88, 0.21, 0.09], swingQuick: [0.68, 0.30, 0.16],
  swingPower: [0.56, 0.36, 0.19], swingBlade: [0.32, 0.29, 0.07],
  swingArc:   [0.49, 0.14, -0.04],
};

export function readyPose(p, fighter, beat) {
  const [guard, stagger, lean] = guards[fighter.motion.sound] || guards.swing;
  p.eR = -guard - beat * 0.09; p.eL = -guard * 0.78 + beat * 0.08;
  p.aRx = -0.21; p.aLx = -0.38; p.aRz = -0.14; p.aLz = 0.18;
  p.lRx = -stagger; p.lLx = stagger * 0.42;
  p.kR = stagger * 0.88; p.kL = stagger * 0.65;
  p.hx = lean + beat * 0.023; p.hy = -0.12; p.hd = -p.hx * 0.65;
}

export function stridePose(p, f, phase, speed) {
  const s = Math.sin(phase), swing = Math.cos(phase);
  const drive = Math.max(0, f.vx * f.facing / f.c.run);
  const braking = Math.max(0, -f.vx * f.facing / f.c.run);
  const reach = 0.86 * speed;
  p.lLx = -s * reach; p.lRx = s * reach;
  p.kL = (0.13 + 1.12 * Math.max(0, swing)) * speed;
  p.kR = (0.13 + 1.12 * Math.max(0, -swing)) * speed;
  p.lLx -= p.kL * 0.34; p.lRx -= p.kR * 0.34;
  p.aLx = s * reach * 0.86; p.aRx = -s * reach * 0.86;
  p.eL = -(0.30 + 0.65 * speed + 0.2 * s); p.eR = -(0.30 + 0.65 * speed - 0.2 * s);
  p.hx = 0.34 * drive / f.motion.stride - 0.22 * braking;
  p.hd = -p.hx * 0.65; p.hy = s * speed * 0.17;
  p.lean = 0.1 * drive - 0.23 * braking;
  p.crouch = braking * 0.58; p.shift = 0.09 * drive - 0.12 * braking;
  if (f.id === 'skiff') p.hx += s * 0.14;
  if (f.id === 'hip-hop') { p.hx *= 0.4; p.hy *= 0.3; }
}

// Lower the root to the supporting sole as the hip and knee bend. The other
// foot is free to lift. Short-legged and mounted fighters use their own geometry.
export function soleOffset(rig, pose) {
  if (!rig.kneeR || !rig.kneeL) return 0;
  const h = rig.legR.position.y * 0.5;
  const reach = (thigh, knee) => h * (Math.cos(thigh) + Math.cos(thigh + knee));
  return Math.max(reach(pose.lLx, pose.kL), reach(pose.lRx, pose.kR)) - 2 * h;
}
