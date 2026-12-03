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

// Offset the mass and gaze separately. Grounded characters keep their feet
// supported while the pelvis transfers weight and the upper body follows.
const performance = {
  pick:     [.14,.14,.19,.58,.32],
  duelist:  [.09,.23,.23,.34,.59],
  bruiser:  [.22,.07,.13,.57,.31],
  shadow:   [.25,.18,.26,.55,.49],
  sprinter: [.13,.27,.25,.27,.65],
  spell:    [.08,.17,.31,.24,.40],
  dancer:   [.09,.29,.34,.32,.51],
  driver:   [.05,.09,.12,.66,.28],
  archer:   [.12,.16,.18,.50,.38],
};

export function fighterPerformance(f, pose, time) {
  if (f.victory || f.buffs.hammer || f.game.reducedMotion) return;
  const [weight,reach,head,brace,rebound] = performance[fighters[f.id]?.[0]] ?? performance.duelist;
  if (f.state === 'idle') {
    const shift = Math.sin(time * (1.47 + rebound) + f.slot * 2) * .5;
    const inhale = Math.sin(time * (2.55 + rebound) - .45) * .5 + .5;
    pose.hx += inhale * weight * .25;
    pose.crouch += inhale * weight * .23;
    pose.hy += shift * reach;
    pose.lean += shift * weight;
    pose.aRx -= shift * reach * .36;
    pose.aLx += shift * reach * .31;
    pose.hd += -inhale * head * .26;
  } else if (f.state === 'air') {
    const ascent = Math.max(0, Math.min(1, f.vy / f.c.jump));
    const descent = Math.max(0, Math.min(1, -f.vy / f.c.fall));
    const apex = (1 - ascent) * (1 - descent);
    pose.hx += .27 * (brace * descent - rebound * ascent);
    pose.aLx += .65 * reach * ascent - .70 * brace * descent;
    pose.aRx -= .40 * rebound * ascent + .24 * head * apex;
    pose.crouch += apex * weight;
    pose.lLx -= .63 * rebound * ascent;
    pose.kR += .43 * brace * descent;
    pose.hy -= .29 * head * descent;
  } else if (f.state === 'landing') {
    const load = Math.max(0, 1 - f.stateT / Math.max(3, f.lag));
    pose.hx += load * brace * .31;
    pose.crouch += load * weight * .73;
    pose.hd -= load * head * .40;
    pose.lean += load * reach * .16;
  }
}

const showcase = {
  blockjack: {hy:-.20,hx:.04,aLz:.25,aLx:-.33}, bristle:{hy:-.08,aLx:-.19,lean:.12},
  voidwalker: {hy:.24,crouch:.11,aLz:.24,hd:.16}, gogo:{aRz:-.30,aLz:.27,hx:.13},
  malgore: {hy:-.17,hx:.14,aLx:-.36,crouch:.13}, bolt:{aRx:.18,aLx:-.38,aRz:-.26,aLz:.22,hx:.09,lean:.11},
  pipper: {aRx:-.14,aLx:.11,aRz:-.25,aLz:.23,eR:-.68,eL:-.56,hy:.16,lean:.075},
  webline: {hy:.19,aLx:-.55,aLz:.31,crouch:.46}, fizz:{hx:.09,hd:-.11},
  rattle: {hy:-.27,aLx:-.53,hd:.09}, ironclad:{aRx:.08,aLx:-.31,aRz:-.30,aLz:.27,hy:-.17},
  venomaw: {hy:-.21,crouch:.28,aRx:-.16,aLx:-.49,hd:.11},
  gammoth: {aRx:.15,aLx:-.26,aRz:-.15,aLz:.23,eR:-.57,eL:-.79,hx:.075,hy:-.24,hd:.04,crouch:.21,lean:.09},
  rumi: {aLx:-.26,hy:-.18,hd:-.10,lean:.08}, mira:{aLx:-.29,aLz:.24,hy:.22,lean:.09},
  zoey: {aLx:-.47,aLz:.25,hy:-.29,hd:-.12}, jinu:{aRx:.15,aLx:-.31,hy:.17,hd:.05},
  abby: {hy:-.19,aLz:.24,aLx:-.33,hx:.06}, mystery:{hy:.19,aLz:.22,aLx:-.35,hd:.18},
  romance: {hy:-.25,aLx:-.39,hd:-.075,lean:.075}, 'baby-saja':{hy:.17,aLx:-.42,hd:-.08},
  'gwi-ma': {hy:-.15,hx:.15,hd:.17,crouch:.21,aLx:-.48}, cinderback:{aLx:-.31,hy:-.25,hd:.13},
  skiff: {hx:.10,hy:.09}, 'hip-hop':{hx:.09,hy:-.065}, rivet:{aRx:.12,aLx:-.42,aRz:-.17,aLz:.22,eR:-.48,eL:-.62,hx:.025,hy:-.22},
  brimshell: {hx:.13,hy:-.26,hd:.12,aLx:-.33}, nebulo:{hy:-.22,hd:-.11,aLx:-.47},
};

export function showcaseStance(f, pose) {
  Object.assign(pose, showcase[f.id]);
}
