// Contact poses in rig-local radians. The first pose gathers weight, the
// second meets the target and the third carries the action past contact.
const strikes={
  hew:[
    {aRx:-2.84,eR:-.98,aLx:-1.6,hx:-.32,hy:.58,crouch:.32,wrist:.55},
    {aRx:-.98,eR:-.13,aLx:.50,hx:.49,hy:-.69,wrist:-.47},
    {aRx:-.40,aRz:.47,eR:-.43,aLx:.84,hx:.56,hy:-.85}],
  draw:[
    {aRx:.12,eR:-1.58,shoulderYaw:.96,aRz:-.30,aLx:-.98,hy:.59,crouch:.43},
    {aRx:-1.62,eR:-.12,shoulderYaw:-.66,aRz:-.39,aLx:.66,hy:-.77,wrist:-.41},
    {aRx:-1.98,aRz:-.87,eR:-.35,aLx:.94,hy:-.87,hd:.11}],
  thrust:[
    {aRx:.72,eR:-1.23,aLx:-1.03,aLz:.36,hy:.58,hx:-.20},
    {aRx:-1.67,eR:-.07,aLx:.98,aLz:.63,hx:.49,hy:-.60},
    {aRx:-1.42,eR:-.37,aLx:.65,hx:.34,hy:-.76}],
  hammer:[
    {aRx:-2.76,aLx:-2.45,eL:-1.10,eR:-1.23,hx:-.36,crouch:.60},
    {aRx:-.96,aLx:-1.03,eR:-.12,eL:-.19,hx:.65,crouch:.42},
    {aRx:-.46,aLx:-.58,hx:.77,eR:-.72,eL:-.80,crouch:.66}],
  hook:[
    {aRx:.64,eR:-1.77,aRz:-.63,aLx:-1.24,eL:-.93,hy:.70,crouch:.47},
    {aRx:-1.46,aRz:-.68,eR:-.57,aLx:.10,eL:-1.40,hy:-.91,hx:.37},
    {aRx:-1.81,aRz:.49,eR:-1.18,aLz:.44,hy:-1.08,hx:.43}],
  sweep:[
    {aRx:-2.37,eR:-.82,aRz:-.99,aLz:.80,hy:.52,lLx:-.85,kL:1.58},
    {aRx:-1.39,aRz:.51,eR:-.26,aLx:.89,aLz:.75,hy:-.84,hx:.29},
    {aRx:-.58,aRz:.85,aLx:1.04,aLz:.51,hy:-1.05,wrist:-.60}],
  punt:[
    {lRx:-1.53,kR:2.17,aRx:-1.07,aLx:.58,aLz:.66,hx:-.19},
    {lRx:-1.52,kR:.06,lLx:.24,aRx:.83,aLx:-1.07,hx:-.38,hy:-.36},
    {lRx:-1.14,kR:.72,aRx:.94,aLz:.63,hx:-.32,hy:-.55}],
  claw:[
    {aRx:.62,aRz:-1.02,eR:-1.27,aLx:-1.55,aLz:.60,hx:.29,crouch:.68},
    {aRx:-1.85,aRz:.13,eR:-.26,aLx:.75,aLz:1.08,hx:.48,hy:-.81},
    {aRx:-.66,aRz:.93,eR:-.74,aLx:.95,hy:-.98,hx:.71}],
  cast:[
    {aRx:-1.93,eR:-1.50,aLx:-1.61,eL:-1.27,aRz:-.58,aLz:.58,hx:-.27,hy:.44},
    {aRx:-1.65,aLx:-1.28,eR:-.10,eL:-.23,aRz:-.36,aLz:.46,hx:.19,hy:-.31},
    {aRx:-1.98,aLx:-1.49,eR:-.67,eL:-.50,aRz:-.56,aLz:.72,hx:-.19}],
  aim:[
    {aLx:-1.45,eL:-.30,aRx:-1.07,eR:-1.83,shoulderYaw:.72,hy:.67},
    {aLx:-1.71,eL:-.11,aRx:.65,eR:-1.37,shoulderYaw:-.36,hy:-.31,hx:-.11},
    {aLx:-1.40,aRx:.95,eR:-1.70,hy:-.44,hd:-.11}],
  ram:[
    {hx:-.31,aRx:-.97,aLx:-1,eR:-1.59,eL:-1.34,crouch:.69},
    {hx:.73,aRx:-.57,aLx:-.43,eR:-1.0,eL:-1.2,hd:-.43,hy:-.34},
    {hx:.55,aRx:.29,aLx:-.23,eR:-.72,hd:-.25,crouch:.35}],
};
// Each roster entry specifies a ground heavy, forward aerial, silhouette in
// the air, and its neutral-attack rhythm. Profiles are shared by equipment.
const cast={
  blockjack:['hew','hammer','arms','weapon'],bristle:['thrust','draw','arms','weapon'],
  voidwalker:['cast','claw','float','focus'],gogo:['aim','ram','compact','focus'],
  malgore:['hammer','hew','tank','weapon'],bolt:['punt','ram','dash','kick'],
  pipper:['hook','punt','compact','box'],webline:['punt','claw','acrobat','kick'],
  fizz:['ram','ram','charge','ram'],rattle:['aim','thrust','arms','focus'],
  ironclad:['hammer','hammer','tank','box'],venomaw:['claw','ram','prowl','claw'],
  gammoth:['hook','hammer','tank','box'],rumi:['draw','hew','arms','weapon'],
  mira:['sweep','draw','acrobat','weapon'],zoey:['thrust','punt','dash','weapon'],
  jinu:['cast','sweep','float','focus'],abby:['hook','ram','tank','box'],
  mystery:['claw','sweep','prowl','claw'],romance:['sweep','punt','float','kick'],
  'baby-saja':['punt','claw','compact','kick'],'gwi-ma':['cast','hammer','float','focus'],
  cinderback:['hew','thrust','tank','weapon'],skiff:['ram','sweep','charge','ram'],
  'hip-hop':['ram','ram','charge','ram'],rivet:['aim','cast','arms','focus'],
  brimshell:['hammer','ram','tank','box'],nebulo:['sweep','cast','float','weapon'],
};
const airPoses={
  arms:{aRx:-2.24,eR:-.61,aLx:.55,aLz:.71,hy:.41},
  dash:{aRx:-1.63,aLx:1.21,eR:-1.43,eL:-.62,lLx:-1.48,lRx:.76,hx:.39},
  acrobat:{aRz:-1.17,aLz:.53,lLx:-1.60,kL:1.61,lRx:.87,kR:.39,hy:.58},
  tank:{aRz:-.79,aLz:.83,eR:-1.20,eL:-1.0,kL:1.58,kR:1.33,hx:.44,hd:-.28},
  float:{aRx:-.92,aLx:-1.26,aRz:-1.21,aLz:1.07,lLx:-.70,kL:1.38,hd:-.17,hy:.37},
  prowl:{aRx:-1.67,eR:-.50,aLx:.75,aLz:.92,kR:1.83,lLx:-1.34,hx:.57,hd:-.36},
  compact:{aRx:-2.60,aLx:.69,eL:-.84,lLx:-1.38,kL:1.56,hy:.40},
  charge:{aRx:-.78,aLx:-.80,hx:-.35,hd:.12},
};
const clamp=t=>Math.max(0,Math.min(1,t));
const ease=t=>{t=clamp(t);return t*t*(3-2*t);};
function towards(p,target,weight){
  for(const key in target)p[key]+=(target[key]-p[key])*weight;
}
export function attackLimb(f){
  const style=cast[f.id];if(!style)return null;
  if(f.moveKey==='jab'){
    if(f.jabBeat===1 && (style[3]==='box'||style[3]==='claw'))return 'left';
    if(f.jabBeat===2 && style[3]==='kick')return 'foot';
  }
  if((f.moveKey==='ftilt' && style[0]==='punt')||(f.moveKey==='fair' && style[1]==='punt'))return 'foot';
  return null;
}
export function choreograph(f,p,frame,time){
  const style=cast[f.id];if(!style || f.buffs.hammer || f.victory)return;
  const st=f.state;
  if(st==='attack'){
    const m=f.move,h=m.hb[0],last=m.hb[m.hb.length-1].f1;
    let clip=f.moveKey==='ftilt'?style[0]:f.moveKey==='fair'?style[1]:null;
    if(f.moveKey==='jab'){
      const beats={weapon:['thrust','draw','hew'],box:['thrust','thrust','hook'],claw:['claw','claw','sweep'],
        focus:['cast','aim','cast'],kick:['thrust','hook','punt'],ram:['ram','ram','ram']};
      clip=beats[style[3]][f.jabBeat||0];
    }
    if(!clip)return;
    const [load,hit,finish]=strikes[clip],apex=h.f0*(f.moveKey==='jab'?.30:.55);
    const relax=1-ease((frame-last-2)/Math.max(1,m.t-last-3));
    const weight=f.moveKey==='jab'?.83:.95;
    towards(p,load,weight*ease((frame+.35)/Math.max(.5,apex))*relax);
    towards(p,hit,weight*ease((frame-apex)/Math.max(.5,h.f0-apex))*relax);
    towards(p,finish,weight*.90*ease((frame-h.f0)/Math.max(2,last+2-h.f0))*relax);
    if(attackLimb(f)==='left'){
      [p.aRx,p.aLx]=[p.aLx,p.aRx];[p.eR,p.eL]=[p.eL,p.eR];
      [p.aRz,p.aLz]=[-p.aLz,-p.aRz];p.hy=-p.hy;
    }
    return;
  }
  if(st==='air'||st==='airdodge'){
    const suspension=1-clamp(Math.abs(f.vy)/f.c.jump);
    towards(p,airPoses[style[2]],(st==='air'?.43:.20)+.35*suspension);
  }
  if(st==='shield'||st==='grab'||st==='ledge'||st==='hitstun'){
    const accent=style[2],w=st==='hitstun'?.18:st==='ledge'?.16:.32;
    if(accent==='tank'||accent==='charge'){p.hx+=w;p.eR-=w;p.crouch+=w*.62;}
    else if(accent==='float'||accent==='acrobat'){p.hy-=w;p.aLz+=w;p.lRx+=w*.76;}
    else{p.hy+=w;p.eL-=w;p.aLx+=w*.73;}
  }
  if(st==='idle' && f.game.phase==='countdown' && f.introFrame!=null){
    const t=f.game.frame-f.introFrame;
    const amount=ease(t/10)*(1-ease((t-18)/21));
    towards(p,strikes[style[0]][0],amount*.87);
  }else if(st==='idle'){
    const beat=Math.sin(time*(style[2]==='tank'?2.7:3.7)+f.slot);
    p.hy+=beat*.072;p.eL-=beat*.10;p.eR+=beat*.08;
  }
}

// The shoulder girdle translates relative to the chest. Keeping the sockets
// fixed makes an extended punch a rotation at the end of a rigid coat hanger.
export function shoulders(f,p,frame,phase){
  const r=f.rig;
  if(!r.spine)return;
  const rest=r.shoulderRest || (r.shoulderRest=[r.armR.position.clone(),r.armL.position.clone()]);
  const span=rest[1].x-rest[0].x;
  let reachR=0,reachL=0,rise=0,turn=0;
  if(f.state==='attack'){
    const hit=f.move.hb[0],last=f.move.hb[f.move.hb.length-1].f1;
    const drive=ease((frame-hit.f0*.43)/Math.max(1,hit.f0*.57))*
      (1-ease((frame-last)/Math.max(1,f.move.t-last)));
    const load=ease(frame/Math.max(1,hit.f0*.5))*(1-drive);
    reachR=(drive*.21-load*.105);reachL=-reachR*.62;
    if(f.activeLimb==='left')[reachR,reachL]=[reachL,reachR];
    if(f.activeLimb==='foot'){reachR*=-.52;reachL*=-.52;}
    rise=.043*load;turn=reachR*.55;
  }else if(f.state==='run'){
    const drive=Math.min(1,Math.abs(f.vx)/f.c.run);
    reachR=.093*Math.cos(phase)*drive;reachL=-reachR;rise=.038*drive;
  }else if(f.state==='shield'){
    reachR=.105;reachL=.125;rise=.072;
  }else if(f.state==='hitstun'){
    rise=.085*(1-clamp(frame/Math.max(5,f.hitstun)));reachR=-rise;reachL=-rise*.4;
  }else if(f.state==='special'){
    const pulse=Math.sin(Math.PI*clamp((frame-(f.specData.cueFrame??(frame+1))+1)/9));
    reachR=pulse*.14;reachL=-pulse*.042;rise=pulse*.048;
  }else if(f.state==='grab'){reachR=.17;reachL=.14;rise=.04;}
  r.armR.position.copy(rest[0]);r.armL.position.copy(rest[1]);
  r.armR.position.z+=span*reachR;r.armL.position.z+=span*reachL;
  r.armR.position.y+=span*rise;r.armL.position.y+=span*rise*.85;
  r.armL.rotation.y-=turn;
}
