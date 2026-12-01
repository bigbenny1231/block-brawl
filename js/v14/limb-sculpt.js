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
const upper=[[0,.12],[.04,.64],[.19,.86],[.44,.99],[.65,.88],[.84,1.10],[.97,.72],[1,.06]];
const fore=[[0,.09],[.05,.64],[.23,.72],[.53,.97],[.73,1],[.93,.68],[1,.08]];
const thigh=[[0,.10],[.05,.66],[.24,.79],[.53,.91],[.76,1.02],[.95,.83],[1,.08]];
const calf=[[0,.13],[.06,.57],[.29,.63],[.58,.98],[.77,.91],[.92,.68],[1,.11]];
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
function arms(def,c,k){
  const [r,,sleeve,lower,palm,,,,trim]=k,len=-def.handY;
  for(const [part,side] of [[def.armR,-1],[def.armL,1]]){
    clear(part);
    form(part,-len*.55,0,r,len*.64,r*.99,upper,sleeve);
    form(part,-len*.94,.013,r*.88,len*.51,r*.94,fore,lower);
    const protectedArm=armor.has(c.id);
    if(protectedArm || c.look || ['webline','pipper','bolt','rivet','blockjack'].includes(c.id)){
      form(part,-len*.86,.01,r*.87,len*(protectedArm?.25:.11),r,cuff,protectedArm?'#6b5b53':palm,protectedArm?gauntlet:{});
      form(part,-len*.77,.01,r*.94,len*.038,r*1.03,cuff,trim);
    }
    if(c.id==='gammoth'||c.id==='venomaw'){
      oval(part,side*r*.14,-len*.29,r*.34,r*.82,len*.22,r*.77,sleeve,{rz:side*.15});
    }
    hand(part,side,len,r*(claws.has(c.id)?1.08:1),palm,claws.has(c.id));
  }
}
function legs(def,c,k){
  const [,r,,,,upperColor,lower,shoe,trim]=k,len=def.hipY;
  for(const [part,side] of [[def.legR,-1],[def.legL,1]]){
    clear(part);
    form(part,-len*.53,-.012,r,len*.59,r*1.09,thigh,upperColor);
    if(c.look?.hunter && c.id!=='zoey'){
      form(part,-len*.28,0,r*1.06,len*.33,r*1.12,thigh,c.look.bottoms);
    }
    oval(part,0,-len*.51,r*.20,r*.76,r*.72,r*.75,lower);
    form(part,-len*.94,-.016,r*.87,len*.49,r*.98,calf,lower);
    const toe=r*(c.id==='bolt'?1.92:1.42), boot=bareFeet.has(c.id);
    oval(part,0,-len+r*.46,r*.45,r*.98,r*.52,toe,shoe);
    if(boot){
      for(let i=-1;i<=1;i++)oval(part,i*r*.49,-len+r*.27,r*(1.33-.14*Math.abs(i)),r*.34,r*.27,r*.56,shoe);
    }else{
      oval(part,0,-len+r*.17,r*.46,r*1.02,r*.19,toe*1.01,'#3c3540');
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
