import * as THREE from '../../lib/three.module.min.js';
import { gunzipSync } from '../../lib/fflate-gunzip.min.js';
import { installBodies } from './body-models.js';
import { installHeadArt } from './head-models.js';
import { mulberry } from '../stages.js';

const themes = {
  overworld: { depth: [1.8,3.4,3.1,5.2,6.4,5.5,7.1,4.6,4.9,3.1,1.7], side: '#354854' },
  nether: { depth: [4.5,5.7,5.7,7,7,7,7,7,5.7,5.7,4.5], side: '#382738' },
  loop: { depth: [1.7,3.2,3.3,4.3,5.7,5.5,6.6,5.2,4.5,3.4,1.9], side: '#83563b' },
  castle: { depth: [5.5,5.5,4.9,4.9,6.4,6.4,6.4,4.9,4.9,5.5,5.5], side: '#9d7a70' },
  rooftops: { depth: Array(11).fill(17), side: '#263044' },
};
const art = new Map();

export function artURL(name) {
  return new URL('../../art/v14/' + name + '.webp', import.meta.url).href;
}

export function costumeTexture() { return art.get('costume-materials'); }

export async function loadArt() {
  const loader = new THREE.TextureLoader();
  const names = Object.keys(themes).flatMap(id => [id + '-wall', id + '-deck', id + '-vista']);
  names.push('costume-materials', 'stadium-vista', 'timber-wall', 'timber-deck');
  await Promise.all([loadBodies(loader),loadHeads(loader), ...names.map(async name => {
    const texture = await loader.loadAsync(artURL(name));
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
    art.set(name, texture);
  })]);
}

async function loadBodies(loader) {
  const [response, sculpt, finish, reference] = await Promise.all([
    fetch(new URL('../../art/v14/fighter-detail.bin.gz', import.meta.url)),
    fetch(new URL('../../art/v14/gammoth-sculpt.bin.gz', import.meta.url)),
    loader.loadAsync(artURL('fighter-microfinish')),
    loader.loadAsync(artURL('gammoth-finish')),
  ]);
  if (!response.ok || !sculpt.ok) throw Error('Could not load fighter detail');
  finish.wrapS = finish.wrapT = THREE.RepeatWrapping;
  finish.anisotropy = 4;
  reference.colorSpace = THREE.SRGBColorSpace;
  reference.anisotropy = 4;
  const archives = await Promise.all([response.arrayBuffer(), sculpt.arrayBuffer()]);
  for (const [i, archive] of archives.entries()) {
    installBodies(gunzipSync(new Uint8Array(archive)).buffer, finish, { replaceRoster: i === 0, reference: i === 1 ? reference : null });
  }
}

async function loadHeads(loader) {
  const [paint,response]=await Promise.all([
    loader.loadAsync(artURL('head-paint')),
    fetch(new URL('../../art/v14/head-forms.bin',import.meta.url))
  ]);
  if(!response.ok)throw Error('Could not load fighter sculpts.');
  paint.colorSpace=THREE.SRGBColorSpace;paint.anisotropy=4;
  installHeadArt(await response.arrayBuffer(),paint);
}

// Draw the sky at infinity. The overscan reserves space for camera tracking even
// when the viewport is wider than the painting. No full-screen render target.
export function addVista(group, id) {
  const map = art.get(id + '-vista');
  const mat = new THREE.ShaderMaterial({
    uniforms: { painting: {value: map}, crop: {value: new THREE.Vector2()}, pan: {value: new THREE.Vector2()},
      gain: {value: id === 'stadium' ? 0.55 : 0.78} },
    depthTest: false, depthWrite: false, toneMapped: false,
    vertexShader: `varying vec2 coord;
      void main(){ coord=uv; gl_Position=vec4(position.xy,0.99999,1.0); }`,
    fragmentShader: `uniform sampler2D painting; uniform vec2 crop, pan; uniform float gain; varying vec2 coord;
      void main(){
        vec3 rgb = texture2D(painting,(coord-0.5)*crop+0.5+pan).rgb;
        float luminance = dot(rgb,vec3(0.2126,0.7152,0.0722));
        float vignette = smoothstep(0.12,0.76,length(coord-vec2(0.5,0.58)));
        gl_FragColor = vec4(mix(vec3(luminance),rgb,0.88)*gain*(1.0-0.25*vignette),1.0);
        #include <colorspace_fragment>
      }`,
  });
  const sky = new THREE.Mesh(new THREE.PlaneGeometry(2,2), mat);
  sky.frustumCulled = false; sky.renderOrder = -1000;
  sky.onBeforeRender = (_r, _s, camera) => {
    const aspect = camera.aspect / (map.image.width / map.image.height);
    const zoom = 0.94 + THREE.MathUtils.clamp((camera.position.z - 22) * 0.001, -0.025, 0.025);
    mat.uniforms.crop.value.set(Math.min(1,aspect)*zoom, Math.min(1,1/aspect)*zoom);
    mat.uniforms.pan.value.set(Math.tanh(camera.position.x / 15)*0.017, Math.tanh((camera.position.y-4) / 12)*0.017);
  };
  group.add(sky);
}

// UVs span the whole cliff. Each strip has its own depth and face angle so
// close-ups reveal a sculpted edge without repeating pieces of the painting.
export function addArenaBody(group,id) {
  const {depth,side}=themes[id], pos=[], uv=[], indices=[];
  const width=16, n=depth.length-1, height=id==='rooftops'?6.2:6.8;
  for(let i=0;i<=n;i++){
    const x=-8+width*i/n, z=2.47-0.10*Math.abs(Math.sin(i*1.6));
    pos.push(x,0,z, x,-0.26,z+0.07, x,-depth[i],z-0.20);
    uv.push(i/n,1, i/n,1-0.26/height, i/n,1-depth[i]/height);
    if(i<n){const a=3*i; indices.push(a,a+1,a+3, a+3,a+1,a+4, a+1,a+2,a+4, a+4,a+2,a+5);}
  }
  const frontGeo=new THREE.BufferGeometry();
  frontGeo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  frontGeo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2)); frontGeo.setIndex(indices); frontGeo.computeVertexNormals();
  const wall=art.get(id+'-wall');
  if(id==='rooftops') wall.wrapT=THREE.RepeatWrapping;
  const face=new THREE.Mesh(frontGeo,new THREE.MeshStandardMaterial({map:wall,roughness:0.94,envMapIntensity:0.16}));
  face.receiveShadow=true; group.add(face);
  const outline=new THREE.Shape(); outline.moveTo(-8,0); outline.lineTo(8,0);
  for(let i=n;i>=0;i--) outline.lineTo(-8+width*i/n,-depth[i]);
  outline.closePath();
  const core=new THREE.Mesh(new THREE.ExtrudeGeometry(outline,{depth:4.54,bevelEnabled:false}),
    new THREE.MeshStandardMaterial({color:side,roughness:0.95}));
  core.position.z=-2.5; core.castShadow=true; core.receiveShadow=true; group.add(core);
  const surface=new THREE.Mesh(new THREE.PlaneGeometry(16,5),new THREE.MeshStandardMaterial({
    map:art.get(id + '-deck'), color:0xc9c3b9,roughness:0.86,envMapIntensity:0.26,
  }));
  surface.rotation.x=-Math.PI/2; surface.position.y=0.003; surface.receiveShadow=true; group.add(surface);
}

export function addLedge(group,p,id,h,depth) {
  const root = new THREE.Group(), width=p.x1-p.x0;
  const deck=new THREE.MeshStandardMaterial({map:art.get(id+'-deck'),roughness:0.88});
  const edge=new THREE.MeshStandardMaterial({map:art.get(id+'-wall'),roughness:0.9});
  // Map a shallow cut of the wall onto the narrow front, in proportion to
  // the ledge. Chamfer the ends and keep the top exactly on its collider.
  const section=new THREE.Shape();
  section.moveTo(-width/2,0); section.lineTo(-width/2,-h*0.48);
  section.lineTo(-width/2+0.22,-h); section.lineTo(width/2-0.22,-h);
  section.lineTo(width/2,-h*0.48); section.lineTo(width/2,0); section.closePath();
  const g=new THREE.ExtrudeGeometry(section,{depth,bevelEnabled:false});
  const pos=g.attributes.position, norm=g.attributes.normal, uv=g.attributes.uv;
  g.clearGroups();
  let previous=-1;
  for(let i=0;i<pos.count;i+=3){
    const top=norm.getY(i)>0.99, matIndex=top?0:1;
    if(matIndex!==previous){g.addGroup(i,0,matIndex); previous=matIndex;}
    g.groups[g.groups.length-1].count+=3;
    for(let j=i;j<i+3;j++){
      const u=pos.getX(j)/width+0.5;
      uv.setXY(j,Math.abs(norm.getX(j))>0.9?pos.getZ(j)/depth:u,top?1-pos.getZ(j)/depth:1+pos.getY(j)*1.9/width);
    }
  }
  const mesh=new THREE.Mesh(g,[deck,edge]); mesh.castShadow=mesh.receiveShadow=true;
  mesh.position.z=-depth/2; root.add(mesh);
  root.position.set((p.x0+p.x1)/2,p.y,0);group.add(root);return root;
}

// Folded leaves and small flower clusters sit on the back lip of the island.
// All petals, stems and blades share one opaque double-sided draw.
export function addMeadow(group, tropical=false) {
  const pos=[],colors=[],rng=mulberry(tropical?719:316);
  function tri(a,b,c,tint){
    pos.push(...a,...b,...c); const color=new THREE.Color(tint);
    for(let i=0;i<3;i++) colors.push(color.r,color.g,color.b);
  }
  for(const cx of [-7.2,-5.6,-2.8,0.8,3.7,6.7]){
    for(let n=0;n<14;n++){
      const x=cx+(rng()-0.5)*1.35,z=-2.15+(rng()-0.5)*0.45;
      const angle=rng()*Math.PI*2, size=(tropical?0.34:0.22)+rng()*0.36;
      const dx=Math.cos(angle)*size,dz=Math.sin(angle)*size;
      const tip=[x+dx,size*(0.55+rng()*0.8),z+dz], root=[x,0,z];
      const ridge=[x+dx*0.46,size*0.54,z+dz*0.46];
      const left=[ridge[0]-0.20*dz,ridge[1]-0.035,ridge[2]+0.20*dx];
      const right=[ridge[0]+0.20*dz,ridge[1]-0.035,ridge[2]-0.20*dx];
      tri(root,left,ridge,'#447052');tri(left,tip,ridge,'#679655');
      tri(root,ridge,right,'#396b50');tri(ridge,tip,right,'#81a956');
    }
    for(let i=0;i<3;i++){
      const x=cx+(rng()-0.5)*0.8,y=0.27+rng()*0.25,z=-2.06;
      tri([x-0.015,0,z],[x+0.015,0,z],[x+0.035,y,z],'#376a45');
      for(let j=0;j<5;j++){
        const a=j*Math.PI*0.4,r=tropical?0.12:0.085;
        tri([x,y,z+0.025],[x+Math.cos(a-0.42)*r,y+Math.sin(a-0.42)*r,z],
          [x+Math.cos(a+0.42)*r,y+Math.sin(a+0.42)*r,z],tropical?'#ffb322':(i%2?'#c38bd9':'#f4c79c'));
      }
    }
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3)); g.computeVertexNormals();
  group.add(new THREE.Mesh(g,new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide})));
}
