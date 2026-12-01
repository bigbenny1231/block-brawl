import * as THREE from '../../lib/three.module.min.js';
import { mergeGeos } from '../characters.js';

// Each corner of a chamfered cuboid has three vertices: one on each main
// plane. Reuse the topology across the whole cast; only the dimensions vary.
const corners = [], triangles = [];
for (let key=0; key<8; key++) {
  const signs=[0,1,2].map(axis => key & (1<<axis) ? 1 : -1);
  for (let face=0; face<3; face++) corners.push({signs,face});
}
function polygon(ids) {
  const pt=i => new THREE.Vector3(...corners[i].signs.map((s,a)=>s*(a===corners[i].face?1:0.86)));
  const p=pt(ids[0]), q=pt(ids[1]), r=pt(ids[2]);
  if(q.sub(p).cross(r.sub(p)).dot(p)<0) ids.reverse();
  for(let i=1;i<ids.length-1;i++) triangles.push(ids[0],ids[i],ids[i+1]);
}
for(let axis=0;axis<3;axis++){
  const b=(axis+1)%3,c=(axis+2)%3;
  for(const start of [0,1<<axis]){
    polygon([start,start^(1<<b),start^(1<<b)^(1<<c),start^(1<<c)].map(key=>3*key+axis));
  }
  for(let k=0;k<8;k++) if(!(k & (1<<axis))){
    const end=k^(1<<axis);
    polygon([3*k+b,3*end+b,3*end+c,3*k+c]);
  }
}
for(let k=0;k<8;k++) polygon([3*k,3*k+1,3*k+2]);

export function sculptBox(w,h,d) {
  const small=Math.min(w,h,d);
  if(small<0.065 || Math.max(w,h,d)<0.13) return new THREE.BoxGeometry(w,h,d);
  const radius=Math.min(0.04, small*0.16);
  const half=[w*0.5,h*0.5,d*0.5];
  const pos=[];
  for(const index of triangles){
    const {signs,face}=corners[index];
    for(let axis=0;axis<3;axis++) pos.push(signs[axis]*(half[axis]-(axis===face?0:radius)));
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  geo.computeVertexNormals();
  return geo;
}

// The starter's tools and workwear sit on existing bones. Batch them with the
// costume so the guards, gloves and boots follow the same hinges and hit flash.
function fittings(part,material,pieces) {
  const existing=part.children.find(o=>o.material===material);
  const geos=pieces.map(([w,h,d,x,y,z,tint,angle=0])=>{
    const g=sculptBox(w,h,d); g.rotateZ(angle); g.translate(x,y,z);
    const col=new THREE.Color(tint), data=new Float32Array(g.attributes.position.count*3);
    for(let i=0;i<data.length;i+=3) col.toArray(data,i);
    const uv=new Float32Array(g.attributes.position.count*2);
    for(let i=0;i<uv.length;i+=2){uv[i]=.0625;uv[i+1]=.9375;}
    g.setAttribute('costumeUV',new THREE.BufferAttribute(uv,2));
    g.setAttribute('color',new THREE.BufferAttribute(data,3)); return g;
  });
  if(existing){
    const previous=existing.geometry; existing.geometry=mergeGeos([previous,...geos]); previous.dispose();
  } else {
    const mesh=new THREE.Mesh(mergeGeos(geos),material); mesh.castShadow=mesh.receiveShadow=true; part.add(mesh);
  }
  for(const geo of geos) geo.dispose();
}

export function dressMiner(rig) {
  const {matte,metal}=rig.mats;
  const leather='#543530', cuff='#30404d', brass='#ce9950';
  fittings(rig.torso,matte,[
    [0.53,0.13,0.30,0,0.67,-0.005,'#b34732'],
    [0.105,0.56,0.05,0.015,0.375,0.156,leather,-0.56],
    [0.32,0.4,0.16,0,0.37,-0.19,'#604236'],
    [0.19,0.16,0.065,-0.13,0.095,0.165,leather],
  ]);
  fittings(rig.torso,metal,[[0.11,0.075,0.035,0.045,0.40,0.192,brass,-0.56]]);
  for(const arm of [rig.armL,rig.armR]) fittings(arm.children[0],matte,[
    [0.28,0.12,0.27,0,-0.42,0,cuff],
    [0.285,0.12,0.29,0,-0.54,0,'#664532'],
  ]);
  for(const leg of [rig.legL,rig.legR]) fittings(leg.children[0],matte,[
    [0.245,0.15,0.09,0,-0.36,0.115,'#374955'],
    [0.255,0.18,0.275,0,-0.62,0.013,leather],
    [0.265,0.13,0.34,0,-0.68,0.034,'#382f34'],
    [0.16,0.035,0.035,0,-0.62,0.157,'#b29977'],
  ]);
  if (!rig.mats.headPaint) fittings(rig.head.children[0],metal,[
    [0.12,0.055,0.44,0,0.612,-0.012,brass],
    [0.21,0.16,0.065,0,0.52,0.282,'#524d47'],
  ]);
}

// Render the back of each costume batch slightly expanded behind its surface.
// Sharing the skin and its bind matrix keeps the ink on elbows and knees.
export function inkCostume(rig) {
  const ink=new THREE.ShaderMaterial({
    side:THREE.BackSide, toneMapped:false,
    vertexShader:`
      #include <common>
      #include <skinning_pars_vertex>
      void main(){
        #include <beginnormal_vertex>
        #include <skinbase_vertex>
        #include <skinnormal_vertex>
        #include <begin_vertex>
        #include <skinning_vertex>
        vec4 view = modelViewMatrix * vec4(transformed,1.0);
        vec3 n = normalize(normalMatrix*objectNormal);
        float width = clamp(-view.z*0.00072,0.004,0.016);
        view.xy += n.xy*width;
        view.z -= width*1.6;
        gl_Position = projectionMatrix*view;
      }`,
    fragmentShader:`void main(){
      gl_FragColor=vec4(0.023,0.017,0.038,1.0);
      #include <colorspace_fragment>
    }`,
  });
  const parts=[];
  rig.face.traverse(o=>{
    if(o.isMesh && (o.material===rig.mats.matte || o.material===rig.mats.metal)) parts.push(o);
  });
  for(const part of parts){
    const line=part.isSkinnedMesh?new THREE.SkinnedMesh(part.geometry,ink):new THREE.Mesh(part.geometry,ink);
    if(part.isSkinnedMesh) line.bind(part.skeleton,part.bindMatrix);
    line.frustumCulled=part.frustumCulled;
    part.add(line);
  }
}
