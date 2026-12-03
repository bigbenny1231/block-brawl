// Closed projection hulls reconstructed from registered frontal and profile
// studies. Texture coordinates stay on the surface as the head or camera turns.
import * as THREE from '../../lib/three.module.min.js';
import { addFighterPalette, fighterPalette } from './fighter-palette.js';

const forms=new Map(), geometries=new Map();
let paint;
// Width, height, depth, chin offset and depth offset relative to the neck.
const fits={
  blockjack:[.65,.66,.56,-.022,0],bristle:[.76,.80,.72,-.04,.025],
  voidwalker:[.69,.77,.59,-.10,-.012],gogo:[.82,.74,.84,-.112,.038],
  malgore:[1.16,1.05,1.01,-.09,.04],bolt:[.84,.84,1.02,-.10,-.07],
  pipper:[.74,.71,.70,-.055,.045],webline:[.47,.54,.47,-.09,.01],
  fizz:[.65,.76,.63,-.045,0],rattle:[.58,.57,.53,-.09,0],
  ironclad:[.69,.78,.72,-.08,.055],venomaw:[.77,.78,.83,-.09,.035],
  gammoth:[.87,.745,.755,-.159,.033],'gwi-ma':[1.47,1.37,1.01,-.18,-.01],
  cinderback:[1.01,.99,1.07,-.13,.075],skiff:[.76,.72,.79,-.09,.05],
  rivet:[.54,.66,.55,-.04,0],brimshell:[1.24,1.17,1.04,-.14,.045],
  nebulo:[.71,.91,.74,-.1,.035],hip:[.412,.439,.424,-.085,.074],
  hop:[.41,.452,.416,-.004,-.105],
};
export function installHeadArt(buffer,texture){
  const view=new DataView(buffer), bytes=new Uint8Array(buffer),decoder=new TextDecoder();
  if(decoder.decode(bytes.subarray(0,4))!=='BBH1')throw Error('Invalid head model header');
  const loaded=new Map();let cursor=5;
  for(let i=0;i<bytes[4];i++){
    const n=bytes[cursor++],id=decoder.decode(bytes.subarray(cursor,cursor+n));cursor+=n;
    const vertices=view.getUint16(cursor,true),triangles=view.getUint16(cursor+2,true);cursor+=4;
    const unpack=count=>{
      const a=new Uint16Array(count);
      for(let j=0;j<count;j++,cursor+=2)a[j]=view.getUint16(cursor,true);
      return a;
    };
    loaded.set(id,{atlasIndex:i,points:unpack(vertices*3),indices:unpack(triangles*3)});
  }
  if(cursor!==buffer.byteLength || loaded.size!==bytes[4])throw Error('Incomplete head model set');
  for(const geometry of geometries.values()) geometry.dispose();
  geometries.clear();
  forms.clear();
  for(const [id,form] of loaded)forms.set(id,form);
  paint=texture;
}
export function hasHeadArt(id){return Boolean(paint) && forms.has(id);}
function headGeometry(id,fit){
  if (geometries.has(id)) return geometries.get(id);
  const {points,indices,atlasIndex}=forms.get(id),col=(atlasIndex%3)*2,row=Math.floor(atlasIndex/3);
  const [w,h,d,bottom,center]=fit;
  const position=new Float32Array(points.length),uv=new Float32Array(points.length/3*2);
  const side=new Float32Array(points.length);
  for(let i=0;i<points.length;i+=3){
    const x=points[i]/65535,y=points[i+1]/65535,z=points[i+2]/65535,j=i/3*2;
    position[i]=(x-.5)*w+(id==='hip'?.055*Math.max(0,2*y-1)**2:0);position[i+1]=bottom+y*h;position[i+2]=(z-.5)*d+center;
    uv[j]=(col+.013+.974*x)/6;uv[j+1]=(5-row+.013+.974*y)/6;
    side[i]=(col+1.013+.974*z)/6;side[i+1]=uv[j+1];side[i+2]=z;
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.BufferAttribute(position,3));
  geo.setAttribute('uv',new THREE.BufferAttribute(uv,2));
  geo.setAttribute('profilePaint',new THREE.BufferAttribute(side,3));
  geo.setIndex(new THREE.BufferAttribute(indices,1));
  geo.computeVertexNormals();geo.computeBoundingSphere();
  geo.userData.sharedBody=true;
  geometries.set(id,geo);
  return geo;
}
export function fitHeads(rig,c,cos){
  const ids=c.id==='hip-hop'?['hip','hop']:[c.id];
  if(!paint || !ids.every(id=>forms.has(id)))return;
  const old=rig.head.children[0];
  old.traverse(o=>o.geometry?.dispose());old.clear();
  // The singers keep their long animated hair. The sculpt includes the other
  // head-mounted fittings; replacing them here avoids double plumes or tongues.
  rig.accessories=rig.accessories.filter(({hinge,motion})=>{
    if(hinge.parent!==rig.head||motion==='hair')return true;
    hinge.traverse(o=>o.geometry?.dispose());rig.head.remove(hinge);return false;
  });
  const material=new THREE.MeshStandardMaterial({map:paint,roughness:.68,metalness:.01});
  material.envMapIntensity=.52;
  rig.mats.headPaint=material;
  for(const id of ids){
    const fit=fits[id]||[c.look.frame*1.01,c.h*.255,c.look.frame*.93,-.055,0];
    const mesh=new THREE.Mesh(headGeometry(id,fit),material);
    if(ids.length===2)mesh.position.x=id==='hip'?-.235:.235;
    mesh.name='painted-head-'+id;mesh.castShadow=mesh.receiveShadow=true;
    rig.head.add(mesh);
  }
  // These share mutable colors with the combat material for damage flash,
  // shield stun and helpless darkening.
  material.color=rig.mats.matte.color;material.emissive=rig.mats.matte.emissive;
  const palette = fighterPalette(c, cos.skin);
  const preserveSkin = Boolean(c.look) || ['blockjack','pipper','bristle','gogo','bolt'].includes(c.id);
  const olive = c.id === 'gammoth';
  material.customProgramCacheKey=()=> 'projection-head-v3-'+[Boolean(palette.dye), palette.signature, palette.greenPipper, preserveSkin, olive].join('-');
  material.onBeforeCompile=shader=>{
    shader.uniforms.headStrike=rig.contact?.strength || {value:0};
    shader.uniforms.headStrikeCenter=rig.contact?.center || {value:new THREE.Vector2()};
    shader.uniforms.headStrikeRadius=rig.contact?.radius || {value:1};
    shader.vertexShader='varying vec2 headWorld; attribute vec3 profilePaint; varying vec3 vProfile; varying vec3 vHeadRestNormal; varying float vHeadHeight;\n'+shader.vertexShader.replace(
      '#include <project_vertex>',`#include <project_vertex>
      headWorld=(modelMatrix*vec4(transformed,1.)).xy;
      vProfile = profilePaint;
      vHeadRestNormal = normal;
      vHeadHeight = position.y;`);
    shader.fragmentShader='uniform float headStrike,headStrikeRadius; uniform vec2 headStrikeCenter; varying vec2 headWorld; varying vec3 vProfile; varying vec3 vHeadRestNormal; varying float vHeadHeight;\n'+shader.fragmentShader;
    addFighterPalette(shader, palette);
    shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
      vec3 frontPaint=texture2D(map,vMapUv).rgb;
      vec3 sidePaint=texture2D(map,vProfile.xy).rgb;
      float forward = normalize(vHeadRestNormal).z;
      float around = 1.-smoothstep(.43,.70,vProfile.z);
      float sideward = 1.-smoothstep(-.09,.67,forward);
      // Bind the front/profile blend to the sculpture. Eyes, nose and
      // paint no longer swim across the cheek when the fighter turns.
      vec3 pigment=mix(frontPaint,sidePaint,max(around,sideward*.91));
      ${olive ? `
        // Olive skin tonality is shared with the torso. Keep the brows,
        // scalp, eye sockets and recessed creases dark.
        float green = smoothstep(.002,.027,pigment.g-pigment.r);
        float light = dot(pigment,vec3(.22,.64,.14));
        float skin = green * smoothstep(.016,.070,light);
        vec3 olivePigment=vec3(.169,.230,.103)*(.59+1.40*smoothstep(.022,.33,light));
        pigment=mix(pigment,olivePigment,.67*skin);
      ` : ''}
      ${palette.dye ? `
        float mask=1.;
        ${palette.greenPipper ? 'mask = smoothstep(.321,.405,vHeadHeight);' : preserveSkin ?
          `mask -= smoothstep(.022,.105,pigment.r-pigment.b) * smoothstep(.006,.045,pigment.g-pigment.b);` : ''}
        diffuseColor.rgb *= shadeFighterPalette(pigment, mask);
      ` : 'diffuseColor.rgb *= pigment;'}
`).replace('#include <opaque_fragment>',`
      outgoingLight=mix(diffuseColor.rgb+totalEmissiveRadiance,outgoingLight,.92);
      float impulse=1.-smoothstep(0.,max(.001,headStrikeRadius),distance(headWorld,headStrikeCenter));
      outgoingLight+=vec3(1.,.81,.56)*headStrike*impulse*impulse;
      #include <opaque_fragment>`);
  };
}
