// The shoulder, elbow, hip and knee pivots come from each fighter's combat rig.
// Rings narrow at joints and flare at muscle bellies, cuffs and boot soles.
import * as THREE from '../../lib/three.module.min.js';

const kits = {
  // Arm radius, thigh radius, upper arm, forearm, palm, thigh, shin, shoe, detail.
  blockjack:[.145,.152,'#167e80','#c8936a','#775138','#294667','#344960','#704833','#ddae54'],
  bristle:[.165,.169,'#a56355','#df9a89','#cb8a78','#754a40','#805840','#553a30','#f4c863'],
  voidwalker:[.073,.085,'#38283f','#38243c','#6b477f','#251b2c','#32223a','#32203d','#be83ee'],
  gogo:[.088,.109,'#f1be16','#f4c529','#353143','#365882','#273b5a','#353444','#eabd50'],
  malgore:[.25,.241,'#543545','#8e625b','#634c49','#473343','#4a3940','#4a3938','#e6ad48'],
  bolt:[.076,.095,'#d6a87e','#e8bd91','#fff1dd','#245cc9','#214db6','#d32e34','#ffead0'],
  pipper:[.109,.14,'#dd3037','#cf2932','#fff3df','#354baf','#364d97','#815336','#e0a744'],
  webline:[.115,.137,'#b9273a','#963047','#df3546','#274489','#294080','#b62b3f','#273550'],
  rattle:[.065,.082,'#d3c7ae','#e5d8bb','#d9c9ab','#d1c4aa','#c6baa1','#816e58','#5d8075'],
  ironclad:[.253,.244,'#b4ad98','#929581','#bbb8a6','#a79c88','#aaa997','#8a8779','#768751'],
  venomaw:[.181,.166,'#28243a','#312b46','#322d43','#272237','#2b293d','#2c2938','#adb3c9'],
  gammoth:[.307,.273,'#699e37','#78ab45','#659739','#6a4273','#659942','#64973c','#95806f'],
  'gwi-ma':[.256,.241,'#752349','#9d2855','#d03c64','#4d203c','#772443','#672239','#fc9963'],
  cinderback:[.191,.203,'#453f6a','#353654','#388464','#423e61','#383650','#443b46','#e0b45d'],
  rivet:[.117,.116,'#363343','#2f2c39','#28232f','#302e37','#272633','#2b2531','#ad5d5b'],
  brimshell:[.251,.254,'#426478','#527386','#476978','#365c6b','#496879','#56717b','#ddc291'],
  nebulo:[.130,.136,'#6c58aa','#957ace','#aa91da','#755db7','#8e71c4','#8d70b8','#efe0ad'],
};
const claws=new Set(['bristle','malgore','voidwalker','venomaw','gwi-ma','cinderback','brimshell','nebulo']);
const bareFeet=new Set(['venomaw','gammoth','brimshell','nebulo']);
const armor=new Set(['ironclad','bristle','malgore','brimshell','cinderback']);
const gauntlet={kind:'metal'};
function clear(part) {
  for(const batch of [part.m,part.k,part.g]){
    for(const g of batch)g.dispose();
    batch.length=0;
  }
}
function oval(part,x,y,z,w,h,d,color,options={}){
  const small=Math.max(w,h,d)<.095;
  part.geo(new THREE.SphereGeometry(1,small?8:10,small?5:7).scale(w,h,d),x,y,z,color,options);
}
// Rows run from bottom to top. The profile is closed at both ends.
function form(part,y,z,width,height,depth,rings,color,options={}){
  const points=rings.map(([u,r])=>new THREE.Vector2(r,height*u));
  const g=new THREE.LatheGeometry(points,12);g.scale(width,1,depth);
  part.geo(g,0,y,z,color,options);
}
// Each section describes width, depth and the fore/aft position of its center.
// The elbow travels behind the biceps, the knee ahead of the shin and the calf
// behind it. Continuous skin across the joints keeps the silhouette intact.
const armSections=[
  [-.10,.14,.19,0],[-.055,.79,.81,0],[.025,1.12,1.06,.02],
  [.15,1.13,1.09,.04],[.26,.91,1.00,.13],[.36,.84,1.03,.17],
  [.45,.73,.82,-.06],[.50,.69,.72,-.19],[.57,.79,.87,-.16],
  [.66,.90,.94,-.02],[.77,.75,.81,.08],[.91,.52,.58,.13],[.98,.51,.55,.16]
];
const legSections=[
  [-.04,.64,.73,-.06],[.04,.96,.99,-.08],[.16,1.02,1.13,.01],
  [.29,.91,1.08,.11],[.41,.73,.89,.14],[.49,.69,.76,.19],
  [.54,.63,.70,.05],[.63,.74,.92,-.15],[.71,.80,.96,-.28],
  [.81,.60,.70,-.27],[.92,.46,.53,-.13],[.98,.46,.54,-.05]
];
const lithe=new Set(['voidwalker','bolt','webline','rattle','rivet']);
// Upper sleeve, forearm, thigh, shin. Painted cloth has a longitudinal seam
// at the back of the limb so the front and both fighting profiles read cleanly.
const fabric={
  blockjack:[64,68,75,66],bristle:[66,68,66,65],voidwalker:[79,79,74,79],
  gogo:[64,68,75,66],malgore:[65,70,66,65],bolt:[68,68,67,67],
  pipper:[64,64,75,75],webline:[67,67,67,67],rattle:[69,69,69,69],
  ironclad:[70,70,70,70],venomaw:[77,77,77,77],gammoth:[68,68,75,68],
  'gwi-ma':[76,76,79,76],cinderback:[65,71,74,65],rivet:[73,66,74,66],
  brimshell:[71,71,71,71],nebulo:[79,77,79,77],
};
function materials(c){
  if(!c.look)return fabric[c.id];
  return c.look.hunter?[73,68,c.id==='zoey'?74:68,78]:[72,72,74,66];
}
function sectionMesh(part,rows,len,r,side,color,angular,options={}){
  const count=angular?10:14,pos=[],uv=[],tri=[];
  const pow=v=>Math.sign(v)*Math.pow(Math.abs(v),angular?.68:.91);
  for(const [t,w,d,z] of rows){
    for(let i=0;i<=count;i++){
      const a=i/count*Math.PI*2+Math.PI, lateral=pow(Math.sin(a));
      const sweep=Math.sin(Math.PI*Math.max(0,t))*.14;
      pos.push(r*(w*lateral+side*sweep),-len*t,r*(z+d*pow(Math.cos(a))));
      uv.push(i/count,1-(t-rows[0][0])/(rows[rows.length-1][0]-rows[0][0]));
      if(i && pos.length/3>count+1){
        const k=pos.length/3-1;tri.push(k-count-2,k-1,k,k-count-2,k,k-count-1);
      }
    }
  }
  const g=new THREE.BufferGeometry();
  g.setIndex(tri);g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.computeVertexNormals();
  part.geo(g,0,0,0,color,options);
}
function shell(part,rows,len,r,side,base,lower,cut,angular,tiles){
  sectionMesh(part,rows.slice(0,cut+1),len,r,side,base,angular,{tile:tiles[0]});
  sectionMesh(part,rows.slice(cut),len,r,side,lower,angular,{tile:tiles[1]});
}
// A boot last with a full heel, narrower instep and broad toe box. Cross
// sections follow its length so the toe and sole have a flat contact patch.
function shoeLast(part,len,r,reach,color,sole){
  const rings=[[-.82,.47,.63],[-.69,.77,.98],[-.32,.86,1.30],
    [.12,.89,1.19],[.55,1,.70],[.86,.94,.54],[1,.61,.44],[1.06,.02,.24]];
  const outline=[[-.77,0],[-1,.19],[-.95,.60],[-.66,.91],[0,1],[.66,.91],[.95,.60],[1,.19],[.77,0]];
  const pos=[],uv=[],indices=[],n=outline.length;
  for(const [z,w,h] of rings){
    for(let i=0;i<=n;i++){
      const [x,y]=outline[i%n],k=pos.length/3;
      pos.push(x*r*w,-len+r*(sole?.16*y:.14+y*h),z*(z<0?r:reach));
      uv.push(i/n,(z+.82)/1.88);
      if(i&&k>n)indices.push(k-n-2,k-1,k,k-n-2,k,k-n-1);
    }
  }
  // Close the heel and toe using the section endpoints.
  for(let i=1;i<n-1;i++){
    const end=(rings.length-1)*(n+1);indices.push(0,i,i+1,end,end+i+1,end+i);
  }
  const g=new THREE.BufferGeometry();g.setIndex(indices);
  g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.computeVertexNormals();
  part.geo(g,0,0,0,color);
}
const cuff=[[0,.62],[.12,1],[.29,1.04],[.84,.96],[1,.76]];
function hand(part,side,len,r,skin,clawed){
  const y=-len;
  oval(part,0,y,.025,r*.91,r*.86,r*.80,skin);
  oval(part,-side*r*.66,y+r*.14,r*.42,r*.38,r*.54,r*.45,skin,{rz:side*.52});
  for(let i=0;i<(clawed?3:4);i++){
    const x=side*r*(i-(clawed?1:1.5))*(clawed?.55:.36);
    const knuckle=y-r*(.30+.12*Math.sin(i));
    oval(part,x,knuckle,r*.51,r*(clawed?.34:.25),r*.43,r*.37,skin);
    if(clawed){
      const fang=new THREE.ConeGeometry(r*.215,r*(i===1?.92:.75),7);
      fang.rotateX(Math.PI-.40);part.geo(fang,x,knuckle-r*.47,r*.60,'#e3d9c3');
    }
  }
}
function openHand(part,side,len,r,color){
  const y=-len;
  oval(part,0,y+.08*r,.025,r*.81,r*.95,r*.49,color);
  oval(part,-side*r*.78,y+r*.16,r*.23,r*.30,r*.69,r*.29,color,{rz:-side*.63});
  for(let i=0;i<4;i++){
    const finger=(i-1.5)/1.5,extent=r*(.61+.18*Math.cos(finger*2));
    const x=side*r*finger*.65;
    oval(part,x,-len-r*.63-extent*.62,r*.23,r*.205,extent,r*.235,color,{rz:side*finger*.15,rx:-.23});
  }
}
function arms(def,c,k){
  const [r,,sleeve,lower,palm,,,,trim]=k,len=-def.handY;
  for(const [part,side] of [[def.armR,-1],[def.armL,1]]){
    clear(part);
    shell(part,armSections,len,r,side,sleeve,lower,c.look?.hunter?4:7,armor.has(c.id),materials(c).slice(0,2));
    if(armor.has(c.id)){
      // Flared outer pauldron and a stepped vambrace cast their own silhouette.
      oval(part,side*r*.26,-len*.075,0,r*1.16,len*.18,r*1.12,sleeve,gauntlet);
      oval(part,side*r*.61,-len*.66,.008,r*.61,len*.13,r*.91,lower,gauntlet);
    }else if(c.look){
      // A peaked sleeve head and cuff piping carry the jacket down the arm.
      oval(part,side*r*.28,-len*.055,0,r*1.07,len*.135,r,sleeve);
      form(part,-len*(c.look.hunter?.27:.91),.012,r*(c.look.hunter?.96:.62),len*.036,r*(c.look.hunter?1.02:.68),cuff,trim);
    }
    const protectedArm=armor.has(c.id);
    if(protectedArm || c.look || ['webline','pipper','bolt','rivet','blockjack'].includes(c.id)){
      form(part,-len*.86,.01,r*.87,len*(protectedArm?.25:.11),r,cuff,protectedArm?'#6b5b53':palm,protectedArm?gauntlet:{});
      form(part,-len*.77,.01,r*.94,len*.038,r*1.03,cuff,trim);
    }
    if(c.id==='gammoth'||c.id==='venomaw'){
      oval(part,side*r*.14,-len*.29,r*.34,r*.82,len*.22,r*.77,sleeve,{rz:side*.15});
    }
    if(side===1 && (c.look || ['voidwalker','rattle','webline','rivet','nebulo'].includes(c.id))){
      openHand(part,side,len,r,palm);
    }else hand(part,side,len,r*(claws.has(c.id)?1.08:1),palm,claws.has(c.id));
  }
}
function legs(def,c,k){
  const [,r,,,,upperColor,lower,shoe,trim]=k,len=def.hipY;
  for(const [part,side] of [[def.legR,-1],[def.legL,1]]){
    clear(part);
    shell(part,legSections,len,r,side,upperColor,lower,6,armor.has(c.id),materials(c).slice(2));
    if(c.look?.hunter && c.id!=='zoey'){
      sectionMesh(part,legSections.slice(0,4),len,r*1.085,side,c.look.bottoms,false);
    }
    if(armor.has(c.id)){
      oval(part,side*r*.06,-len*.49,r*.63,r*.76,len*.115,r*.40,trim,gauntlet);
      oval(part,side*r*.14,-len*.72,r*.53,r*.64,len*.16,r*.36,lower,gauntlet);
    }else if(c.look || lithe.has(c.id)){
      oval(part,side*r*.71,-len*.23,.02,r*.23,len*.16,r*.38,upperColor);
    }
    if(c.id==='gammoth'){
      // A broken silhouette at the hem keeps the denim shorts separate from
      // the green thigh. The fabric folds and waistband follow the hip.
      sectionMesh(part,legSections.slice(0,5),len,r*1.075,side,upperColor,false,{tile:75});
      for(let i=0;i<5;i++){
        const angle=(i+.3)*Math.PI*2/5,hem=new THREE.ConeGeometry(r*.29,len*(i%2?.17:.11),5);
        hem.rotateZ(Math.PI+side*.20);
        part.geo(hem,r*.72*Math.sin(angle),-len*.405,r*.82*Math.cos(angle),upperColor,{tile:75});
      }
    }
    const toe=r*(c.id==='bolt'?2.16:1.79),boot=bareFeet.has(c.id);
    if(boot)oval(part,0,-len+r*.46,r*.45,r*.98,r*.52,toe,shoe);
    if(boot){
      for(let i=-1;i<=1;i++)oval(part,i*r*.49,-len+r*.27,r*(1.33-.14*Math.abs(i)),r*.34,r*.27,r*.56,shoe);
    }else{
      shoeLast(part,len,r,toe,shoe,false);
      shoeLast(part,len,r*1.025,toe*1.025,'#302c35',true);
      form(part,-len+r*.45,-.015,r*.87,r*1.08,r*.86,cuff,shoe);
      form(part,-len+r*1.25,-.015,r*.86,r*.23,r*.88,cuff,trim);
      if(c.look||c.id==='bolt')for(let i=0;i<2;i++)oval(part,side*r*.04,-len+r*(.72-i*.085),r*(.81+i*.29),r*.62,r*.12,r*.12,trim,{rz:side*.09});
    }
  }
}
export function sculptLimbs(def,c){
  const l=c.look;
  const k=l?[l.frame*.19,l.frame*.233,l.jacket,l.hunter?l.skin:l.jacket,l.skin,l.hunter&&c.id!=='zoey'?l.skin:l.bottoms,l.boots,l.boots,l.trim]:kits[c.id];
  if(!k)return; // The rocker, kart and Fizz retain their bespoke undercarriages.
  arms(def,c,k);legs(def,c,k);
  if(c.id==='rattle'){
    for(const [leg,side] of [[def.legR,-1],[def.legL,1]]){
      clear(leg);const h=def.hipY,color='#d8ccb4';
      oval(leg,0,-h*.24,.004,.061,h*.255,.067,color,{rz:side*.07,tile:69});
      oval(leg,0,-h*.49,.016,.078,.071,.066,'#c6b9a1',{tile:69});
      oval(leg,-side*.026,-h*.74,.010,.040,h*.224,.051,color,{rz:side*.04,tile:69});
      oval(leg,side*.039,-h*.74,-.011,.025,h*.196,.030,'#bbaa94',{rz:-side*.05,tile:69});
      shoeLast(leg,h,.083,.155,'#776552',false);shoeLast(leg,h,.086,.157,'#433a38',true);
    }
  }
  const top=def.neckY-def.hipY;
  if(c.id!=='gogo'){
    const neckRadius=c.look?c.look.frame*.178:k[0]*.80;
    const neckColor=c.look?c.look.skin:k[3];
    form(def.torso,top-.12,.004,neckRadius,.25,neckRadius*.91,
      [[0,.54],[.1,1.22],[.46,.92],[.78,.89],[1,.68]],neckColor);
  }
  const hip=def.legX+k[1]*.82;
  oval(def.torso,0,-.015,-.012,hip,k[1]*.78,k[1]*1.13,c.look?.bottoms||k[5]);
}
