// Offsets from the rig's existing guard, in radians. The lead hand, weight
// distribution and free hand tell different stories even in silhouette.
const stances = {
  pick: {aRx:-.51,wrist:.31,eL:-.27,lLx:.13,hy:-.23},
  duelist: {aRx:-.76,aLx:.27,aRz:-.26,eL:-.25,hy:-.25,lRx:-.16},
  bruiser: {aRz:-.32,aLz:.32,eL:-.32,eR:-.22,hx:.13,kR:.17},
  shadow: {aLx:-.49,aRz:-.35,aLz:.23,lRx:-.28,kL:.32,hy:-.33},
  sprinter: {aRx:-.60,aLx:.62,eL:-.34,lRx:-.28,kR:.22,hx:.19},
  spell: {aLx:-.69,aLz:.46,eR:-.41,aRz:-.22,hd:-.10,hy:.18},
  dancer: {aRx:-.43,aLx:.09,aLz:.47,wrist:-.23,lRx:-.21,hy:-.34},
  driver: {aRx:-.52,aLx:-.49,aLz:-.15,aRz:.10,hx:.10},
  archer: {aLx:-.72,aRx:-.38,eR:-.52,shoulderYaw:.43,hy:-.33},
};
const fighters = {
  blockjack:['pick',{aLz:.24,shoulderYaw:-.52,aRz:-.20}],bristle:['duelist',{eR:-.26}],voidwalker:['shadow',{hd:.17,aRx:.21}],
  gogo:['driver',{eL:-.45}],malgore:['bruiser',{aRx:-.17,wrist:-.26,shoulderYaw:-.68,aRz:-.15}],bolt:['sprinter',{aRz:-.29}],
  pipper:['bruiser',{aRx:-.39,eR:-.35}],webline:['shadow',{crouch:.56,aLz:.49,kR:.31}],
  fizz:['bruiser',{hx:.21,kL:.25}],rattle:['archer',{eL:.29}],ironclad:['bruiser',{eR:.26,aLx:.24}],
  venomaw:['shadow',{hx:.24,aLz:.39}],gammoth:['bruiser',{kL:.37,crouch:.27}],
  rumi:['duelist',{wrist:-.20,aLz:.15,shoulderYaw:-.33}],mira:['dancer',{shoulderYaw:-.42,aRx:-.34}],
  zoey:['sprinter',{wrist:.29,aLz:.32}],jinu:['spell',{aRz:-.24,eL:-.21}],
  abby:['bruiser',{aRx:-.36,aLz:.19}],mystery:['shadow',{aLx:-.23,hd:.13}],
  romance:['dancer',{aLx:-.35,wrist:.27}],'baby-saja':['sprinter',{eR:-.34,hy:.25}],
  'gwi-ma':['spell',{aRz:-.42,aLz:.27}],cinderback:['bruiser',{aLx:-.26,eR:-.22,shoulderYaw:-.40}],
  skiff:['driver',{wrist:.30,aRx:-.27}],'hip-hop':['driver',{hd:-.11}],rivet:['pick',{eL:-.35,hd:.15}],
  brimshell:['bruiser',{hx:.18,aRz:-.20}],nebulo:['spell',{aLz:.35,eL:.27}],
};
function offset(pose, adjustments) {
  for (const key in adjustments) pose[key] += adjustments[key];
}
export function signatureGuard(pose, id, beat) {
  const fighter = fighters[id];
  if (!fighter) return;
  offset(pose, stances[fighter[0]]);
  offset(pose, fighter[1]);
  pose.shoulderYaw += (beat-.5)*.065;
}

// The gameplay move owns contact and recovery. These accents put the exertion
// into the character's free arm, spine and knees during that same interval.
export function signatureStrike(pose, id, move, chamber, extension) {
  const style = fighters[id]?.[0];
  if (!style || !['jab','ftilt','fair','dtilt','utilt'].includes(move)) return;
  switch (style) {
    case 'duelist': case 'pick':
      pose.wrist += .38*chamber-.24*extension;
      pose.aLx += .52*extension; pose.hy -= .28*chamber; break;
    case 'bruiser':
      pose.aLz += .39*chamber; pose.hx += .20*extension;
      pose.kL += .33*chamber; pose.eL -= .33*extension; break;
    case 'sprinter': case 'dancer':
      pose.lLx += .45*extension; pose.kL += .47*extension;
      pose.aLz += .42*extension; pose.hy -= .32*chamber; break;
    case 'shadow':
      pose.hx += .24*chamber; pose.crouch += .34*chamber;
      pose.aLz += .62*extension; pose.lean += .18*extension; break;
    case 'spell':
      pose.aLx -= .70*extension; pose.aLz += .36*extension;
      pose.hd -= .18*chamber; break;
    case 'archer':
      pose.eL += .36*extension; pose.shoulderYaw += .50*chamber;
      pose.aLx -= .70*extension; break;
    case 'driver':
      pose.hx -= .20*chamber; pose.eL -= .55*chamber;
      pose.hx += .18*extension; break;
  }
}

// The outside shoulder leads a sprint, while a heavy fighter pushes off a bent
// support leg. Cadence comes from distance travelled, including slow reversals.
export function carryStride(pose,fighter,phase,speed){
  if(!speed)return;
  const wave=Math.sin(phase)*speed,plant=Math.abs(Math.cos(phase))*speed;
  const style=fighters[fighter.id]?.[0];
  switch(style){
    case 'sprinter':
      pose.aLx+=.20*wave;pose.aRx-=.20*wave;pose.eR-=.38*speed;
      pose.eL-=.38*speed;pose.hx+=.17*speed;pose.hy+=.19*wave;break;
    case 'bruiser':
      pose.aRz-=.21*speed;pose.aLz+=.21*speed;pose.crouch+=.27*plant;
      pose.lean+=.12*wave;pose.hd-=.09*plant;break;
    case 'shadow': case 'spell':
      pose.aLz+=.34*speed;pose.eR-=.29*speed;pose.aRz-=.18*speed;
      pose.hy+=.21*wave;break;
    case 'duelist': case 'pick': case 'archer':
      pose.aRx*=1-.48*speed;pose.shoulderYaw-=.31*speed;pose.eR-=.23*speed;
      pose.aLx+=.25*wave;break;
    case 'dancer':
      pose.hy+=.26*wave;pose.aLz+=.27*speed;pose.wrist-=.23*speed;break;
  }
}

// Angles for the grip in its neutral carry, while the off hand balances.
// The same wrist and grip return to the authored attack on the input frame.
const carries = {
  blockjack: [.35, -.51, -.22, .38],
  bristle: [-.04, -.62, -.23, .39],
  malgore: [.28, -.59, -.24, .35],
  rumi: [.23, -.57, -.23, .46],
  mira: [.31, -.56, -.25, .34],
  zoey: [.15, -.65, -.23, .15],
  cinderback: [.20, -.63, -.23, .31],
  nebulo: [.12, -.68, -.24, .25],
};
export function carriedWeapon(f, pose) {
  const carry = carries[f.id];
  if (!carry || !['idle', 'run', 'air', 'airdodge', 'landing', 'jumpsquat'].includes(f.state)) return;
  const [shoulder, elbow, away, grip] = carry;
  const stride = f.state === 'run' ? Math.cos(f.stridePhase) * .14 : 0;
  const air = f.state === 'air' ? Math.max(0, f.vy / f.c.jump) * .19 : 0;
  pose.aRx = shoulder + stride - air;
  pose.aRz = away - air * .35;
  pose.eR = elbow - .07 * stride;
  pose.shoulderYaw = -.17;
  pose.wrist = grip - air * .3;
}

export function compactGuard(f, pose) {
  if (!f.rig.spine) return;
  if (f.state === 'idle') {
    // Balance hand stays in front of the ribs, with space at the armpit.
    pose.aLz = Math.max(.17, Math.min(.32, pose.aLz));
    pose.aLx = Math.max(-.78, Math.min(.25, pose.aLx));
    pose.eL = Math.min(pose.eL, -.49);
    return;
  }
  if (f.state !== 'air' && f.state !== 'airdodge') return;
  const fall = Math.max(0, Math.min(1, -f.vy / f.c.fall));
  const spread = .42 + .30 * fall;
  pose.aRz = Math.max(-spread, pose.aRz);
  pose.aLz = Math.min(spread, pose.aLz);
  pose.eR = Math.min(pose.eR, -.43);
  pose.eL = Math.min(pose.eL, -.64);
}

export function showcaseStance(f, pose, breath) {
  if (f.id === 'gammoth') {
    pose.aRx = .18;
    pose.aLx = -0.21;
    pose.aRz = -0.095;
    pose.aLz = .18;
    pose.eR = -0.53 + breath * .052;
    pose.eL = -0.79 - breath * .042;
    pose.hx = .088;
    pose.hy = -0.12;
    pose.crouch = .115;
  } else if (f.id === 'rivet') {
    pose.aRx = .12;
    pose.aLx = -0.49;
    pose.aRz = -0.17;
    pose.aLz = .22;
    pose.eR = -0.48;
    pose.eL = -0.62;
    pose.hx = .025;
    pose.hy = -0.09;
  }
}
