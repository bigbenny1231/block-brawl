// Attack presentation profiles. The move definitions still own all combat timing and hitboxes.
const STYLES = {
  brawler: { wind: 0.53, drive: 1, follow: 0.21, stride: 1, plant: 1, ribbon: 0.11, trail: 'slash', sound: 'swing' },
  speed:   { wind: 0.43, drive: 0.82, follow: 0.10, stride: 1.18, plant: 0.67, ribbon: 0.08, trail: 'trail', sound: 'swingQuick' },
  power:   { wind: 0.63, drive: 1.24, follow: 0.29, stride: 0.82, plant: 1.33, ribbon: 0.17, trail: 'slash', sound: 'swingPower' },
  blade:   { wind: 0.57, drive: 1.09, follow: 0.25, stride: 1.07, plant: 0.91, ribbon: 0.16, trail: 'slash', sound: 'swingBlade' },
  caster:  { wind: 0.51, drive: 0.89, follow: 0.14, stride: 0.94, plant: 0.76, ribbon: 0.08, trail: 'trail', sound: 'swingArc' },
  reach:   { wind: 0.52, drive: 1.17, follow: 0.23, stride: 1.01, plant: 0.96, ribbon: 0.095, trail: 'trail', sound: 'swingQuick' },
};

const FIGHTER_STYLE = {
  blockjack: 'brawler', bristle: 'brawler', voidwalker: 'caster', gogo: 'speed', malgore: 'power',
  bolt: 'speed', pipper: 'brawler', webline: 'reach', fizz: 'caster', rattle: 'reach', ironclad: 'power',
  venomaw: 'reach', gammoth: 'power', rumi: 'blade', mira: 'blade', zoey: 'blade',
  jinu: 'speed', abby: 'power', mystery: 'caster', romance: 'caster', 'baby-saja': 'speed', 'gwi-ma': 'caster',
  cinderback: 'blade', skiff: 'brawler', 'hip-hop': 'speed', rivet: 'caster', brimshell: 'power', nebulo: 'blade',
};

export function motionFor(fighter) {
  return STYLES[FIGHTER_STYLE[fighter.id]] || STYLES[fighter.weight >= 1.25 ? 'power' : fighter.run >= 10 ? 'speed' : 'brawler'];
}

// Root motion is applied to the visual rig. The simulation still owns position and reach.
const STRIKES = {
  jab:   { load: 0.06, drive: 0.13, dip: 0.09, rise: 0.02, roll: 0.08, foot: 0.15, limb: 'hand' },
  ftilt: { load: 0.19, drive: 0.30, dip: 0.22, rise: 0.06, roll: 0.23, foot: 0.53, limb: 'hand' },
  utilt: { load: 0.07, drive: 0.09, dip: 0.31, rise: 0.16, roll: -0.12, foot: 0.34, limb: 'hand' },
  dtilt: { load: 0.14, drive: 0.24, dip: 0.33, rise: -0.11, roll: 0.13, foot: 0.50, limb: 'foot' },
  nair:  { load: 0.00, drive: 0.00, dip: 0.02, rise: 0.05, roll: 0.19, foot: 0.16, limb: 'hand' },
  fair:  { load: 0.12, drive: 0.24, dip: 0.12, rise: 0.04, roll: 0.20, foot: 0.47, limb: 'hand' },
  bair:  { load: -0.09, drive: -0.23, dip: 0.08, rise: 0.08, roll: -0.19, foot: 0.37, limb: 'foot' },
  uair:  { load: 0.03, drive: 0.02, dip: 0.16, rise: 0.14, roll: -0.13, foot: 0.28, limb: 'hand' },
  dair:  { load: 0.03, drive: 0.06, dip: -0.14, rise: -0.25, roll: 0.19, foot: 0, limb: 'foot' },
  cast:  { load: 0.11, drive: 0.09, dip: 0.11, rise: 0.03, roll: 0.12, foot: 0.21, limb: 'hand' },
};

export function strikeShape(key) { return STRIKES[key] || STRIKES.cast; }

export function applyStrikeBody(pose, shape, load, drive, follow, recover, style) {
  const travel = (drive + follow * style.follow) * recover;
  const release = drive * recover;
  pose.shift = style.plant * (-shape.load * load + shape.drive * travel);
  pose.lift = shape.rise * release;
  pose.lean = shape.roll * style.drive * (-load * 0.55 + travel);
  pose.crouch += shape.dip * load * style.plant * 0.64;
  pose.lLx -= shape.foot * (load * 0.22 + release * 0.32);
  pose.lRx += shape.foot * (load * 0.30 + release * 0.21);
  pose.stretch = 0.11 * release * style.drive - 0.10 * load * style.plant;
}
