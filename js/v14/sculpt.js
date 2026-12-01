import * as THREE from '../../lib/three.module.min.js';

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
