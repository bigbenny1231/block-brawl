// Stride length is in model units. A fast, short-legged fighter spends more
// of the cycle airborne instead of stretching its leg or sliding the shoe.
import { BASE_YAW } from '../characters.js';

const TAU = 2*Math.PI;
const clamp = (v,min,max)=>Math.max(min,Math.min(max,v));
const mix = (a,b,t)=>a+(b-a)*t;
const smooth = t=>t*t*(3-2*t);
export function cycleLength(f){
  const leg=f.rig.legR.position.y;
  return Math.max(leg*2.25,Math.abs(f.vx)/(f.size*2.65*f.motion.stride));
}

function solveLeg(leg,knee,foot,forward,down,pitch,yaw,blend){
  const thigh=-knee.position.y,shin=-foot.position.y;
  const cos=clamp((down*down+forward*forward-thigh*thigh-shin*shin)/(2*thigh*shin),-1,.9999);
  const bend=Math.acos(cos);
  const swing=-Math.atan2(forward,down)-Math.atan2(shin*Math.sin(bend),thigh+shin*cos);
  leg.rotation.order='YXZ';
  leg.rotation.x=mix(leg.rotation.x,swing,blend);
  leg.rotation.y=yaw*blend;
  leg.rotation.z*=1-blend;
  knee.rotation.x=mix(knee.rotation.x,bend,blend);
  foot.rotation.x=mix(0,pitch-swing-bend,blend);
}

function step(q,duty,reach,h,speed){
  if(q<duty)return [reach*(1-2*q/duty),0,0];
  const t=(q-duty)/(1-duty);
  const lift=Math.sin(Math.PI*t)**2;
  // Continue the support velocity across liftoff and touchdown. The tucked
  // ankle clears the floor early and the forefoot unrolls ahead of the body.
  const overstep=Math.min(reach*.52,reach*(1-duty)/(Math.PI*duty));
  return [-reach+2*reach*smooth(t)-overstep*Math.sin(TAU*t),
    h*(.15+.37*speed)*lift,(.54*Math.sin(TAU*t)+.16*lift)*speed];
}

const planted=new Set(['idle','run','attack','landing','jumpsquat','shield','crouch','grab','hitstun']);
export function bodyMotion(f,p,phase,sy,sxz,dt,time){
  const r=f.rig,st=f.state,h=r.legR.position.y;
  const speed=clamp(Math.abs(f.vx)/f.c.run,0,1);
  const running=st==='run'&&!f.victory;
  const wave=Math.cos(phase), heavy=clamp(f.c.weight,.65,1.65);
  if(r.rearLegs){
    const stride=running?speed:0;
    // Opposite fore and hind paws form a diagonal pair.
    for(const [i,paw] of [r.legR,r.legL,...r.rearLegs].entries()){
      const sign=i===0||i===3?1:-1;
      paw.rotation.set(running?sign*wave*.63*stride:p.lRx*(sign===1?.75:-.5),0,0);
      paw.position.y=h+Math.max(0,sign*Math.sin(phase))*.12*stride;
    }
    if(running){r.hips.rotation.x=.13+wave*.09;r.hips.rotation.z=.07*wave;}
    return running?-.03*stride:null;
  }
  if(!r.ankleR){
    if(running && (f.id==='hip-hop'||f.id==='skiff')){
      const rocker=f.id==='skiff';
      const load=f.anim.accel*f.facing;
      r.hips.rotation.set((rocker?.19*wave:.018*wave)*speed-.11*load,0,(rocker?.02:.075)*load);
      r.armR.rotation.x=-.62-load*.20;r.armL.rotation.x=-.62-load*.20;
      return rocker?.056*(1-Math.cos(2*phase))*speed:0;
    }
    return null;
  }
  if(r.spine){
    // Pelvis leads, chest winds in the other direction on a stride. A strike
    // uses the windup and follow-through already authored for its active frame.
    const twist=running?wave*speed*(.25+.06/heavy):p.hy*.63;
    r.hips.rotation.y=running?-wave*.14*speed:p.hy*.40;
    r.hips.rotation.x=p.hx*.42;
    r.spine.rotation.set(p.hx*.68+(running?.10*f.anim.accel*f.facing:0),
      twist, running?-.095*wave*speed:p.lean*.20);
    if(running){
      r.armL.rotation.x-=wave*.37*speed;r.armR.rotation.x+=wave*.37*speed;
      r.head.rotation.x-=.05*Math.cos(2*phase)*speed;
    }
  }
  const bracedSpecial = st === 'special' && f.id === 'gammoth';
  const hasContact=f.grounded&&!f.victory&&(planted.has(st)||bracedSpecial)&&!f.buffs.hammer;
  // Fixed-step gameplay supplies the stride. Render interpolation only affects
  // presentation and never feeds back into velocity or active hitboxes.
  const blend=f.anim.contactBlend=mix(f.anim.contactBlend,hasContact?1:0,1-Math.exp(-dt*38));
  if(!hasContact){
    for(const [leg,knee,foot] of [[r.legR,r.kneeR,r.ankleR],[r.legL,r.kneeL,r.ankleL]]){
      leg.rotation.y=0;
      foot.rotation.x=clamp(-.55*leg.rotation.x-.39*knee.rotation.x+
        (st==='air'?clamp(f.vy/f.c.jump,-1,1)*.36:0),-.85,.67);
    }
    return null;
  }
  const cycle=cycleLength(f),reach=h*(.22+.17*speed);
  const duty=Math.min(.49,2*reach/cycle);
  const q=((phase/TAU)%1+1)%1;
  const brace=clamp(p.crouch,0,1);
  const drop=running?h*(.19+.055*Math.cos(phase*2)*speed+.08*Math.abs(f.anim.accel))
    :h*(.11+.39*brace+(st==='attack'?.09:0)+(st==='idle'?.025*Math.sin(time*3+f.slot):0));

  const ground=-drop*sy,ankle=h+r.kneeR.position.y+r.ankleR.position.y;
  // Follow the visible turn through front view. Gameplay facing can switch on
  // its input frame without either foot snapping through a half-turn.
  const headingAngle = f.game.showcase ? BASE_YAW : Math.PI/2;
  const gaitYaw=clamp(f.anim.yaw/BASE_YAW,-1,1)*headingAngle;
  const heading=Math.sin(gaitYaw),travel=Math.sign(f.vx)||f.facing;
  for(const [index,leg,knee,foot] of [[0,r.legR,r.kneeR,r.ankleR],[1,r.legL,r.kneeL,r.ankleL]]){
    const side=index===0?1:-1;
    // Keep the supporting feet readable from the game's three-quarter camera.
    // The near foot opens outwards instead of projecting over the far ankle.
    const stagger=side * -heading*(.32+.12*brace);
    let ahead=h*stagger-(p.shift/sxz),lift=0,pitch=0;
    if (running) {
      const move = clamp(speed / 0.27, 0, 1);
      [ahead,lift,pitch]=step((q+index*.5)%1,duty,reach,h,speed);
      ahead=mix(h*stagger,ahead*travel*heading,smooth(move))-p.shift/sxz;
      lift*=move;pitch*=move;
    }
    if(st==='attack' && index===1){
      const hit=f.move.hb[0],t=f.stateT,lead=Math.max(1,hit.f0-3);
      const drive=smooth(clamp((t-lead)/Math.max(1,hit.f0-lead),0,1))
        *(1-smooth(clamp((t-hit.f1)/Math.max(1,f.move.t-hit.f1),0,1)));
      lift=h*.095*drive;pitch=.34*drive;
    }
    // Keep authored kicks free while the opposite leg carries the strike.
    const kick=st==='attack' && (f.moveKey==='dtilt'||f.activeLimb==='foot') && index===0;
    solveLeg(leg,knee,foot,ahead,h-drop-ankle-lift,pitch,
      gaitYaw-r.face.rotation.y,kick?0:blend);
  }
  return ground*blend;
}
