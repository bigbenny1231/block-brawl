// Readable shapes on the camera-facing shoulder, hip and back. Coordinates
// are expressed in shoulder half-widths and fractions of hip-to-neck height.
import * as THREE from '../../lib/three.module.min.js';

const fittings={
  blockjack:['kerchief',-.65,.91,-.46,.58,.98,'#bd452d','#f7b45d'],
  bristle:['standard',.58,.90,-.62,.64,1.03,'#74312e','#ffd57a'],
  voidwalker:['shroud',.70,.92,-.45,.85,1.34,'#4d3567','#d9a8ff'],
  gogo:['utility',-.95,.27,.22,.48,.53,'#654630','#ffce53'],
  malgore:['standard',-.77,.93,-.45,.77,1.18,'#712d37','#f1a944'],
  bolt:['fin',0,.18,-.54,.42,.76,'#2763cc','#9dc7ff'],
  pipper:['utility',.86,.19,.38,.47,.46,'#995435','#f3bf6b'],
  webline:['web',.85,.87,-.35,.73,.80,'#31415e','#bfdbf7'],
  fizz:['leaf',-.65,.84,-.4,.75,1.05,'#40794e','#c3e88c'],
  rattle:['quiver',.38,.76,-.48,.60,.86,'#795537','#c6e3bf'],
  ironclad:['tasset',-.85,.31,.18,.77,.74,'#827e70','#dde3cb'],
  venomaw:['tendril',.67,.74,-.53,.69,1.26,'#322d4c','#a9a5cc'],
  gammoth:['torn',.79,.12,-.12,.52,.47,'#663d78','#ad78ad'],
  'gwi-ma':['flame',-.67,.85,-.44,.88,1.34,'#a12d61','#ffbc77'],
  cinderback:['standard',.82,.84,-.44,.68,1.19,'#45385c','#ebbe6c'],
  skiff:['pennon',-.84,.27,-.68,.58,.75,'#df8fa9','#fff1d0'],
  'hip-hop':['pennon',.91,.30,-1.18,.58,.99,'#e46a62','#ffe29c'],
  rivet:['utility',-.86,.20,.20,.48,.66,'#514358','#ee9a84'],
  brimshell:['tasset',-.84,.22,.18,.72,.79,'#4c6a76','#e4c491'],
  nebulo:['tendril',-.77,.60,-.52,.76,1.11,'#7765bd','#e8c9ff'],
};
const stageWear={
  rumi:['sash',-.95,.19,.1,.55,.97],mira:['train',.85,.21,-.16,.80,1.14],
  zoey:['kerchief',-.81,.26,-.12,.53,.70],jinu:['shroud',.73,.86,-.4,.85,1.04],
  abby:['torn',-.93,.22,.10,.64,.72],mystery:['train',-.68,.69,-.40,.68,1.17],
  romance:['sash',.87,.76,-.4,.52,1.14],'baby-saja':['sash',-.86,.23,.03,.54,.69],
};

function tube(part,path,radii,color,options={}){
  const curve=new THREE.CatmullRomCurve3(path.map(p=>new THREE.Vector3(...p)));
  const n=12,g=new THREE.TubeGeometry(curve,n,1,7,false),pos=g.attributes.position;
  const point=new THREE.Vector3(),v=new THREE.Vector3();
  for(let i=0;i<=n;i++){
    const u=i/n*(radii.length-1),k=Math.min(radii.length-2,Math.floor(u));
    const radius=THREE.MathUtils.lerp(radii[k],radii[k+1],u-k);curve.getPointAt(i/n,point);
    for(let j=0;j<=7;j++){const index=i*8+j;v.fromBufferAttribute(pos,index).sub(point).multiplyScalar(radius).add(point);pos.setXYZ(index,v.x,v.y,v.z);}
  }
  g.computeVertexNormals();part.geo(g,0,0,0,color,options);
}

// Both sides and the hem are closed. A central ridge, turned-under edge and
// contrasting piping remain visible when a panel swings across the silhouette.
function panel(part,anchor,path,color,trim,tile){
  const [ax,ay,az]=anchor, pos=[],uv=[],indices=[];
  const widths=[-1,-.78,0,.78,1],edges=[[],[]];
  for(let i=0;i<path.length;i++){
    const [x,y,z,w]=path[i];
    for(let side=0;side<2;side++){
      for(let j=0;j<5;j++){
        const u=widths[j],px=ax+x+w*u,py=ay+y+.12*w*u,pz=az+z+w*(.23*u+.24*u*u)-(side?.004:-.008);
        pos.push(px,py,pz);uv.push((u+1)/2,1-i/(path.length-1));
        if(side===0 && (j===0||j===4))edges[j===0?0:1].push([px,py,pz]);
        if(i && j){const a=pos.length/3-1; if(side)indices.push(a-11,a,a-1,a-11,a-10,a);else indices.push(a-11,a-1,a,a-11,a,a-10);}
      }
    }
  }
  for(let i=1;i<path.length;i++)for(const j of [0,4]){
    const a=i*10+j;indices.push(a-10,a,a+5,a-10,a+5,a-5);
  }
  const g=new THREE.BufferGeometry();g.setIndex(indices);g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.computeVertexNormals();part.geo(g,0,0,0,color,{tile});
  for(const e of edges)tube(part,e,[.008,.010,.005],trim);
}

// An inset shield with a bevel and a raised center. The folded surface catches
// the stage light when seen from the side, even on mobile without bloom.
function relief(part,outline,crown,tint,options={}){
  const points=[],uv=[],index=[],n=outline.length;
  const center=outline.reduce((v,p)=>v.add(new THREE.Vector3(...p)),new THREE.Vector3()).multiplyScalar(1/n);
  const [cx,cy,cz]=center.toArray();
  for(const [scale,rise] of [[1,-.010],[1,0],[.83,crown*.52],[.18,crown]]){
    for(const [x,y,z] of outline){
      points.push(cx+(x-cx)*scale,cy+(y-cy)*scale,cz+(z-cz)*scale+rise);
      uv.push(.5+(x-cx)*scale*1.8,.5+(y-cy)*scale*1.8);
    }
  }
  for(let k=0;k<3;k++)for(let j=0;j<n;j++){
    const a=k*n+j,b=k*n+(j+1)%n;index.push(a,b,b+n,a,b+n,a+n);
  }
  for(let j=1;j<n-1;j++)index.push(3*n,3*n+j,3*n+j+1);
  const g=new THREE.BufferGeometry();g.setIndex(index);g.setAttribute('position',new THREE.Float32BufferAttribute(points,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.computeVertexNormals();part.geo(g,0,0,0,tint,options);
}
const harness={
  bristle:['#925b3c','#fac569',65],malgore:['#644253','#d59c63',65],
  ironclad:['#a2a491','#d7d7ba',70],cinderback:['#514564','#e7ba69',65],
  brimshell:['#54727c','#dfbf90',71],'gwi-ma':['#92294f','#f39864',76],
};
function finishBodice(def,c){
  const s=def.shX,h=def.neckY-def.hipY,gear=harness[c.id],l=c.look;
  if(!gear&&!l)return;
  const width=l?l.frame*.56:s*.85,depth=l?l.frame*.35:s*(c.id==='brimshell'?.80:.62);
  // The Saja jackets have long lapels. The hunters wear short, cut-away
  // lapels clear of the midriff. Heavy plate wraps the rib cage in two leaves.
  for(const side of [-1,1]){
    const coords=l ? [[.25,.96,.61],[.58,.90,.90],[.77,.80,.87],[.53,.72,1.08],
      [.63,.65,1.07],[.23,l.hunter?.51:.34,1.01],[.35,.76,1.09]]
      : [[.10,.82,1.00],[.69,.91,.88],[1.00,.78,.58],[.94,.65,.77],
        [.66,.54,1.03],[.12,.66,1.10]];
    const path=coords.map(([x,y,z])=>[x*width*side,y*h,z*depth]);
    if(side>0)path.reverse();
    relief(def.torso,path,width*(l?.10:.20),l?l.jacket:gear[0],{tile:l?72:gear[2],kind:l?'matte':'metal'});
    const edge=[coords[3],coords[4],coords[5]]
      .map(([x,y,z])=>[x*width*side,y*h,z*depth+.012]);
    tube(def.torso,edge,[.010,.015,.007],l?l.trim:gear[1],{tile:13});
  }
}
export function tailor(def,c,attach){
  finishBodice(def,c);
  const look=c.look, spec=stageWear[c.id]||fittings[c.id];
  if(!spec)return;
  const [kind,side,level,back,width,length]=spec;
  const base=look?.jacket||spec[6],trim=look?.trim||spec[7],s=def.shX,h=def.neckY-def.hipY;
  const anchor=[s*side,h*level,s*back],w=s*width,l=Math.min(h*length,h*level+def.hipY*.78);
  const sign=Math.sign(side)||1,plate=kind==='tasset',mount=kind==='pennon';
  if(kind==='utility'){
    const [x,y,z]=anchor;
    def.torso.box(w*1.38,l*.64,w*.72,x,y,z,base,{rz:sign*.15,tile:2});
    def.torso.box(w*1.45,l*.22,w*.80,x,y+l*.17,z,trim,{rz:sign*.15,tile:2});
    def.torso.box(w*.28,l*.15,w*.18,x,y+l*.01,z+w*.41,'#ffe4af',{kind:'metal'});
    return;
  }
  if(kind==='quiver'){
    const [x,y,z]=anchor;
    tube(def.torso,[[x-s*.32,y-l*.68,z-s*.25],[x,y,z-s*.43],[x+s*.28,y+l*.22,z-s*.52]],[w*.36,w*.48,w*.52],base,{tile:2});
    for(let i=0;i<3;i++){
      const dx=x+s*(.13+i*.16),dy=y+l*(.17+i*.06);
      tube(def.torso,[[dx,dy,z-s*.50],[dx+s*.10,dy+l*.28,z-s*.56]],[.014,.013],trim);
      def.torso.geo(new THREE.OctahedronGeometry(1).scale(.027,l*.105,.046),dx+s*.09,dy+l*.24,z-s*.56,trim);
    }return;
  }
  if(mount){
    anchor[1]+=h*.39;
    tube(def.torso,[[anchor[0],h*level,anchor[2]],[anchor[0],anchor[1],anchor[2]-.06]],[.020,.014],trim,{kind:'metal'});
    anchor[2]-=.06;
  }
  const pendant=attach('torso',anchor,'cloth-'+kind);
  if(['fin','tendril','flame','leaf'].includes(kind)){
    const count=kind==='fin'?1:kind==='flame'?3:2;
    for(let i=0;i<count;i++){
      const up=kind==='flame'?.62:kind==='fin'?.03:-.36;
      const points=[[0,0,0],[sign*w*(.18+i*.11),l*(up*.25+i*.04),-l*.23],
        [sign*w*(.40-i*.21),l*(up*.58+i*.10),-l*(.53-i*.10)],
        [sign*w*(.20+i*.23),l*(up+i*.18),-l*(.80-i*.13)]];
      const world=points.map(v=>v.map((val,j)=>val+anchor[j]));
      tube(pendant,world,[w*.31,w*(kind==='leaf'?.44:.26),w*.15,.006],base,{tile:kind==='flame'?76:71});
      if(kind!=='fin')tube(pendant,world.map(([x,y,z])=>[x+w*.12,y+.01,z]),[.009,.016,.011,.002],trim);
    }return;
  }
  const count=['train','shroud','web','torn'].includes(kind)?2:1;
  for(let i=0;i<count;i++){
    const dx=sign*(.44-i*.60), dz=mount?1.24:plate?.15:.65;
    const vertical=mount?.27:1,scale=1-i*.27;
    const path=[[i*w*.24,0,0,w*.19],
      [w*dx*.53,-l*.13*vertical,-l*.12*dz,w*.49],
      [w*dx,-l*.39*vertical,-l*.32*dz,w*(kind==='sash'?.30:.58)],
      [w*(dx+.22),-l*.65*vertical*scale,-l*.56*dz,w*(plate?.48:.38)],
      [w*(dx+.14-i*.3),-l*.80*vertical*scale,-l*.76*dz,w*(kind==='torn'?.075:.035)]];
    panel(pendant,anchor,path,base,trim,plate?65:look?72:64);
  }
}

// A second damped angle bends the loose end behind the mounting point. Cache
// bind-space vertices once. All three material batches and the ink pass use
// the same deformed surface, including while the skeleton turns in profile.
function clothSurface(hinge){
  const meshGroup=hinge.children[0],origin=meshGroup.position.clone().negate();
  const surfaces=meshGroup.children.filter(o=>o.isMesh).map(o=>{
    const attr=o.geometry.attributes.position,norm=o.geometry.attributes.normal;
    const bind=attr.array.slice(),normals=norm.array.slice(),weights=new Float32Array(attr.count);
    for(let i=0;i<weights.length;i++){
      weights[i]=Math.hypot(bind[3*i]-origin.x,bind[3*i+1]-origin.y,bind[3*i+2]-origin.z);
    }
    return {attr,norm,bind,normals,weights};
  });
  let max=0;
  for(const s of surfaces)for(const w of s.weights)max=Math.max(w,max);
  for(const s of surfaces)for(let i=0;i<s.weights.length;i++)s.weights[i]=Math.max(0,(s.weights[i]/(max||1)-.28)/.72);
  return {origin,surfaces,pitch:0,tip:0,roll:0,lastTip:Infinity};
}
export function dressDynamics(accessory,f,p,dt,time){
  const {hinge,motion}=accessory;
  const d=accessory.drape || (accessory.drape=clothSurface(hinge));
  const stiff=motion==='cloth-tasset'||motion==='cloth-fin';
  const reduced=f.game.reducedMotion, speed=Math.min(1,Math.abs(f.vx)/f.c.run);
  const flex=stiff?.28:1,drive=f.vx*f.facing/f.c.run;
  const breeze=reduced?0:Math.sin(time*(3.2+speed*3)+f.slot)*(.04+speed*.06);
  const pitch=flex*(.61*drive+.26*Math.max(-1,Math.min(1,f.vy/f.c.jump))+.21*p.hx+breeze);
  const roll=flex*(-.39*p.hy-.25*f.anim.accel*f.facing);
  const k=1-Math.exp(-dt*(stiff?15:10));
  d.pitch+=(pitch-d.pitch)*k;d.roll+=(roll-d.roll)*k;
  d.tip+=(d.pitch-d.tip)*(1-Math.exp(-dt*6));
  hinge.rotation.set(d.pitch,d.roll*.31,d.roll);
  const angle=(d.tip-d.pitch)*1.6+d.tip*.33;
  if(Math.abs(angle-d.lastTip)<.003)return;
  d.lastTip=angle;
  const {origin}=d;
  for(const {attr,norm,bind,normals,weights} of d.surfaces){
    for(let i=0;i<weights.length;i++){
      const j=i*3,theta=angle*weights[i],c=Math.cos(theta),s=Math.sin(theta);
      const y=bind[j+1]-origin.y,z=bind[j+2]-origin.z;
      attr.array[j+1]=origin.y+c*y-s*z;attr.array[j+2]=origin.z+s*y+c*z;
      norm.array[j+1]=c*normals[j+1]-s*normals[j+2];norm.array[j+2]=s*normals[j+1]+c*normals[j+2];
    }
    attr.needsUpdate=true;norm.needsUpdate=true;
  }
}
