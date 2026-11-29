// Attack presentation profiles. The move definitions still own all combat timing and hitboxes.
const STYLES = {
  brawler: { wind: 0.50, drive: 1, follow: 0.16, stride: 1, trail: 'slash', sound: 'swing' },
  speed:   { wind: 0.43, drive: 0.83, follow: 0.08, stride: 1.18, trail: 'trail', sound: 'swingQuick' },
  power:   { wind: 0.58, drive: 1.25, follow: 0.24, stride: 0.82, trail: 'slash', sound: 'swingPower' },
  blade:   { wind: 0.53, drive: 1.10, follow: 0.20, stride: 1.07, trail: 'slash', sound: 'swingBlade' },
  caster:  { wind: 0.49, drive: 0.88, follow: 0.15, stride: 0.94, trail: 'trail', sound: 'swingArc' },
  reach:   { wind: 0.50, drive: 1.16, follow: 0.21, stride: 1.01, trail: 'trail', sound: 'swingQuick' },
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
