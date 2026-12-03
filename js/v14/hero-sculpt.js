// Profiles are measured in local rig space. V is height, U runs from one
// side seam to the other. The painted front and plain back share their rim.
import * as THREE from '../../lib/three.module.min.js';
import { PALETTES, dyeForFighter, hasSignatureDye } from '../characters.js';

const clamp=THREE.MathUtils.clamp;
const paintOrder=[
  'blockjack','bristle','voidwalker','gogo','malgore','bolt','pipper','webline',
  'fizz','rattle','ironclad','venomaw','gammoth','gwi-ma',null,null,
  'rumi','mira','zoey','jinu','abby','mystery','romance','baby-saja',
  'cinderback','skiff','hip-hop','rivet','brimshell','nebulo',
];
const profiles={
  jacket:[[0,.90,.81],[.085,.92,.83],[.23,.76,.77],[.40,.81,.85],[.64,.98,1.06],[.79,1.09,1.04],[.88,1.08,.94],[1,.61,.66]],
  armor:[[0,.73,.76],[.12,.82,.84],[.28,.70,.78],[.44,.88,.93],[.60,1.03,1.09],[.76,1.14,1.12],[.87,1.09,.96],[1,.59,.66]],
  round:[[0,.47,.42],[.13,.76,.70],[.42,.98,1],[.65,1,1],[.86,.85,.86],[1,.53,.49]],
  jaw:[[0,.57,.70],[.12,.82,.90],[.36,1,.98],[.71,1,1],[.88,.97,1],[1,.77,.84]],
};
function power(x,k) {return Math.sign(x)*Math.abs(x)**k;}

// A strip grid, also used for curved face paint and the kart's sloped bonnet.
function grid(uCount,vCount,point) {
  const positions=[],uv=[],indices=[];
  for(let j=0;j<=vCount;j++) for(let i=0;i<=uCount;i++) {
    const u=i/uCount,v=j/vCount;
    positions.push(...point(u,v,j));uv.push(u,v);
    if(i&&j){const d=j*(uCount+1)+i,a=d-uCount-2;indices.push(a,a+1,d,a,d,d-1);}
  }
  const g=new THREE.BufferGeometry();
  g.setIndex(indices);g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.computeVertexNormals();
  return g;
}
function loft(width,height,depth,rows,start,end,squareness=.75) {
  const g=grid(14,rows.length-1,(u,_v,j)=>{
    const [v,w,d]=rows[j],angle=start+u*(end-start);
    return [width*w*.5*power(Math.sin(angle),squareness),height*v,depth*d*.5*power(Math.cos(angle),squareness)];
  });
  const uv=g.attributes.uv;
  for(let i=0;i<uv.count;i++) uv.setY(i,rows[Math.floor(i/15)][0]);
  return g;
}
function body(part,id,width,height,depth,bottom,profile,color,centerZ=0){
  const rows=profiles[profile],tile=16+paintOrder.indexOf(id);
  part.geo(loft(width,height,depth,rows,-Math.PI/2,Math.PI/2),0,bottom,centerZ,'#ffffff',{paintTile:tile,j:0});
  part.geo(loft(width,height,depth,rows,Math.PI/2,Math.PI*1.5),0,bottom,centerZ,color);
  // The back yoke follows the shoulder blades and darts into the waist.
  // A wrap panel remains readable as the character turns away from the camera.
  if(profile!=='round'){
    const hard=profile==='armor',tint=new THREE.Color(color);
    const shade='#'+tint.clone().multiplyScalar(.66).getHexString();
    const edge='#'+tint.clone().lerp(new THREE.Color('#d1c5b5'),hard?.30:.15).getHexString();
    for(const side of [-1,1]){
      const panel=(narrow,col)=>{
        const g=grid(6,rows.length-1,(u,_v,j)=>{
          const [v,w,d]=rows[j], across=narrow?.065:.56;
          const sweep=.27*Math.sin(v*Math.PI)+.39*v;
          const angle=side*(Math.PI*(.52+sweep*.38)+(narrow?u*across:(u-1)*across));
          const offset=narrow?.017:.011;
          return [(width*w*.5+offset)*power(Math.sin(angle),.75),height*v,
            (depth*d*.5+offset)*power(Math.cos(angle),.75)];
        });
        if(side<0){const idx=g.index.array;for(let i=0;i<idx.length;i+=3)[idx[i+1],idx[i+2]]=[idx[i+2],idx[i+1]];g.computeVertexNormals();}
        part.geo(g,0,bottom,centerZ,col,{tile:hard?2:1});
      };
      panel(false,shade);panel(true,edge);
    }
  }
  for(const end of [0,rows.length-1]){
    const [v,w,d]=rows[end],cap=new THREE.CircleGeometry(1,28);
    cap.rotateX(end===0?Math.PI/2:-Math.PI/2);
    const vertices=cap.attributes.position;
    for(let i=0;i<vertices.count;i++){
      vertices.setXYZ(i,width*w*.5*power(vertices.getX(i),.75),0,depth*d*.5*power(vertices.getZ(i),.75));
    }
    part.geo(cap,0,bottom+height*v,centerZ,color);
  }
}
function removeWhere(part,remove) {
  for(const group of [part.m,part.k,part.g]){
    for(let i=group.length-1;i>=0;i--){
      const g=group[i];g.computeBoundingBox();
      const box=g.boundingBox,center=box.getCenter(new THREE.Vector3());
      if(remove(center,box)){group.splice(i,1);g.dispose();}
    }
  }
}
const builds={
  // width, height, depth, hem, profile, back color
  blockjack:[.56,.73,.34,.02,'jacket','#227b7a'],bristle:[.71,.80,.40,.03,'armor','#865936'],
  voidwalker:[.50,.79,.31,.01,'jacket','#302238'],malgore:[1.18,.95,.72,.03,'armor','#49313a'],
  bolt:[.60,.53,.51,.01,'round','#2362c9'],pipper:[.64,.66,.57,-.015,'round','#3657a4'],
  webline:[.57,.73,.33,.005,'armor','#334687'],fizz:[.51,.81,.34,-.004,'jacket','#528e42'],
  ironclad:[1.26,1.04,.71,.005,'armor','#a6a38f'],venomaw:[.94,.86,.65,-.008,'armor','#262739'],
  gammoth:[1.46,1.20,.94,.13,'armor','#5c9b43'],'gwi-ma':[1.24,1.01,.70,.015,'armor','#59253e'],
  cinderback:[1.04,.98,.70,-.015,'jacket','#423858'],rivet:[.60,.785,.37,.006,'jacket','#343342'],
};
function patch(part,id,width,height,y,z,bend,angle=0){
  const geo=grid(12,9,(u,v)=>{
    const x=(u-.5)*width;
    return [x,(v-.5)*height,bend*(1-(2*u-1)**2)-.012*(2*v-1)**2];
  });geo.rotateX(angle);
  part.geo(geo,0,y,z,'#ffffff',{paintTile:16+paintOrder.indexOf(id),j:0});
}
export function modelTorso(def,c) {
  const p=def.torso,id=c.id,top=def.neckY-def.hipY;
  if(c.look){
    const l=c.look,hem=l.hunter?top*.29:.07;
    // Keep belts, the dancer's skirt, exposed midriff and the neck collar.
    removeWhere(p,v=>v.y>hem+.012&&v.y<top-.053);
    body(p,id,l.frame*1.10,top-hem-.035,l.frame*.68,hem,'jacket',l.jacket);
    return;
  }
  if(builds[id]){
    // Restore the pack, cape anchors, pauldrons and waistband around the new core.
    const [w,h,d,y,profile,back]=builds[id];
    removeWhere(p,(v,b)=>v.y>=y-.045&&v.y<=y+h+.05&&Math.abs(v.x)<w*.48&&v.z>=-d*.51&&
      !(id==='malgore'&&v.y>.91)&&!(id==='gammoth'&&v.y<.168)&&!(id==='pipper'&&b.max.y<.07));
    body(p,id,w,h,d,y,profile,back);
    return;
  }
  // These silhouettes depend on the existing vehicle, rocker, skeleton,
  // shell or capsule. Their UVs follow the relevant fitted piece.
  if(id==='hip-hop') patch(p,id,.64,.43,.216,.548,.022,-Math.PI/2+.14);
  if(id==='skiff') patch(p,id,.47,.30,.635,.271,.020);
  if(id==='brimshell') patch(p,id,.74,.77,.60,.455,.049);
  if(id==='nebulo') patch(p,id,.44,.40,.277,.270,.036);
  if(id==='rattle') patch(p,id,.40,.22,.665,.137,.027);
  if(id==='gogo') patch(p,id,.36,.31,.56,.397,.026);
}

// Retain the straight edges of helmets, tools and buckles. Organic base
// volumes taper towards their jaws, joints and toes.
const organic={
  blockjack:['#c8936a'],bristle:['#e3a096','#c9827a','#f2b6aa'],malgore:['#9a625e','#7a4a46','#b27a72'],
  rivet:['#d6a180','#bd876e','#271c24','#62404a'],gammoth:['#5fae3a','#4a8f2c','#1c1a14'],
  brimshell:['#335a70','#233f4f','#4a7489','#cdb88c'],nebulo:['#8b74e0','#6a54c2','#e6d8ff'],
  cinderback:['#265c43','#34744e','#194638'],skiff:['#265c43','#34744e','#194638'],
  'hip-hop':['#dfa554','#dd9a52','#ffeb9e'],
};
export function organicBox(id,w,h,d,color) {
  if(!organic[id]?.includes(color)||Math.min(w,h,d)<.075) return null;
  const rows=profiles.jaw;
  const g=loft(w,h,d,[[0,.001,.001],...rows,[1,.001,.001]],-Math.PI,Math.PI,.39);
  g.translate(0,-h/2,0);return g;
}

export function paintedFace(head,c){
  const l=c.look,h=c.h*.208,w=(l.frame*.72+.1)*.54;
  const rows=[[0,.28,.46],[.08,.54,.69],[.21,.76,.86],[.38,.94,.99],[.55,1,1],[.72,.97,.99],[.87,.87,.86],[1,.62,.66]];
  const widthAt=v=>{
    let j=1;while(j<rows.length-1&&v>rows[j][0])j++;
    const a=rows[j-1],b=rows[j],t=(v-a[0])/(b[0]-a[0]);
    return [THREE.MathUtils.lerp(a[1],b[1],t),THREE.MathUtils.lerp(a[2],b[2],t)];
  };
  const face=grid(28,24,(u,v)=>{
    const ang=(u-.5)*Math.PI,[rx,rz]=widthAt(v),lx=Math.sin(ang);
    const gauss=(x,y,sx,sy)=>Math.exp(-((lx-x)**2/sx**2+(v-y)**2/sy**2));
    const nose=.031*gauss(0,.33,.16,.083)+.017*gauss(0,.46,.096,.16);
    const cheek=.021*(gauss(-.48,.42,.25,.14)+gauss(.48,.42,.25,.14));
    const sockets=-.015*(gauss(-.39,.56,.21,.094)+gauss(.39,.56,.21,.094));
    return [w*rx*lx,v*h,.207*rz*Math.cos(ang)+nose+cheek+sockets+.014*gauss(0,.24,.34,.085)];
  });
  // A frontal painting is an orthographic projection. Cylindrical UVs here
  // would stretch the eyes around the temples and distort a three-quarter view.
  const uv = face.attributes.uv;
  for (let i=0;i<uv.count;i++) uv.setX(i,.5+.5*Math.sin((uv.getX(i)-.5)*Math.PI));
  head.geo(face,0,0,0,'#ffffff',{paintTile:48+paintOrder.indexOf(c.id)-16,j:0});
  head.geo(loft(w*2,h,.414,rows,Math.PI/2,Math.PI*1.5,1),0,0,0,l.skin);
}
const lutCache=new Map();
export function paletteMap(skin, id){
  const key = hasSignatureDye(id,skin) ? id + ':' + skin : skin;
  if(lutCache.has(key))return lutCache.get(key);
  const n=16,data=new Uint8Array(n*n*n*4),col=new THREE.Color(),fn=dyeForFighter(id,skin);
  for(let z=0;z<n;z++)for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    col.setRGB(x/(n-1),y/(n-1),z/(n-1));fn(col);
    const off=(x+n*(y+n*z))*4;
    data[off]=255*clamp(col.r,0,1);data[off+1]=255*clamp(col.g,0,1);data[off+2]=255*clamp(col.b,0,1);data[off+3]=255;
  }
  const tex=new THREE.Data3DTexture(data,n,n,n);
  tex.format=THREE.RGBAFormat;tex.minFilter=tex.magFilter=THREE.LinearFilter;tex.needsUpdate=true;
  lutCache.set(key,tex);return tex;
}
// Apply the same locker dye transform to painted thread and leather as to its
// neighboring vertex-painted sleeve. The bottom atlas rows hold protected faces.
export function colorPaintedKit(rig,skin,id) {
  if(!PALETTES[skin]?.fn)return;
  const palette=paletteMap(skin,id);
  for(const material of [rig.mats.matte,rig.mats.metal]){
    const light=material.onBeforeCompile;
    material.customProgramCacheKey=()=> 'painted-kit-lut-v1';
    material.onBeforeCompile=(shader,renderer)=>{
      light(shader,renderer);
      shader.uniforms.kitPalette={value:palette};
      shader.fragmentShader='uniform highp sampler3D kitPalette;\n'+shader.fragmentShader.replace(
        '#include <map_fragment>',`#include <map_fragment>
         #ifdef USE_MAP
         if (vMapUv.x < .8 && vMapUv.y < .75 && vMapUv.y > .25) {
           diffuseColor.rgb = texture(kitPalette, (clamp(diffuseColor.rgb,0.0,1.0)*15.0+0.5)/16.0).rgb;
         }
         #endif`);
    };
  }
}
