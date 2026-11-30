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
  blockjack:['pick',{aLz:.24}],bristle:['duelist',{eR:-.26}],voidwalker:['shadow',{hd:.17,aRx:.21}],
  gogo:['driver',{eL:-.45}],malgore:['bruiser',{aRx:-.48,wrist:.24}],bolt:['sprinter',{aRz:-.29}],
  pipper:['bruiser',{aRx:-.39,eR:-.35}],webline:['shadow',{crouch:.56,aLz:.49,kR:.31}],
  fizz:['bruiser',{hx:.21,kL:.25}],rattle:['archer',{eL:.29}],ironclad:['bruiser',{eR:.26,aLx:.24}],
  venomaw:['shadow',{hx:.24,aLz:.39}],gammoth:['bruiser',{kL:.37,crouch:.27}],
  rumi:['duelist',{wrist:-.20,aLz:.15,shoulderYaw:-.33}],mira:['dancer',{shoulderYaw:-.42,aRx:-.34}],
  zoey:['sprinter',{wrist:.29,aLz:.32}],jinu:['spell',{aRz:-.24,eL:-.21}],
  abby:['bruiser',{aRx:-.36,aLz:.19}],mystery:['shadow',{aLx:-.23,hd:.13}],
  romance:['dancer',{aLx:-.35,wrist:.27}],'baby-saja':['sprinter',{eR:-.34,hy:.25}],
  'gwi-ma':['spell',{aRz:-.42,aLz:.27}],cinderback:['bruiser',{aLx:-.26,eR:-.22}],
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
