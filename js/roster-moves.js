// Special moves share the fighter engine's hit checks, recovery and projectile pools.
const specials = {
  rumi: {
    neutral: { kind: 'projectile', start: 12, end: 30, shots: [{ kind: 'spiritBlade', speed: 19, dmg: 9, size: 0.46, y: 0.6 }] },
    up: { start: 6, end: 34, rise: 20.5, steer: 0.78, r: 1.06, dmg: 9, reach: 0.48 },
    victory: 'cheer',
  },
  mira: {
    neutral: { kind: 'strike', start: 11, end: 32, r: 0.98, dmg: 12, reach: 1.35, y: 0.48 },
    up: { start: 8, end: 32, rise: 19, steer: 0.74, r: 1.28, dmg: 8, reach: 0.45, spin: true },
    victory: 'spin',
  },
  zoey: {
    neutral: { kind: 'projectile', start: 7, end: 25, shots: [
      { kind: 'spiritBlade', speed: 22, rise: -2.6, dmg: 3, size: 0.27, y: 0.45 },
      { kind: 'spiritBlade', speed: 24, rise: 0, dmg: 3, size: 0.27, y: 0.53 },
      { kind: 'spiritBlade', speed: 21, rise: 3.4, dmg: 3, size: 0.27, y: 0.61 },
    ] },
    up: { start: 4, end: 28, rise: 19, steer: 0.98, r: 0.80, dmg: 5, reach: 0.25, spin: true },
    victory: 'dance',
  },
  jinu: {
    neutral: { kind: 'dash', start: 7, end: 29, r: 0.8, dmg: 10, reach: 0.63, y: 0.54, speed: 16 },
    up: { start: 5, end: 34, rise: 20, steer: 1.05, r: 1.02, dmg: 7, reach: 0.32 },
    victory: 'wave',
  },
  abby: {
    neutral: { kind: 'dash', start: 15, end: 42, r: 1.05, dmg: 15, reach: 0.75, y: 0.51, speed: 11.5 },
    up: { start: 9, end: 38, rise: 18.5, steer: 0.65, r: 1.07, dmg: 11, reach: 0.58 },
    victory: 'flex',
  },
  mystery: {
    neutral: { kind: 'burst', start: 9, end: 31, r: 1.58, dmg: 10, y: 0.52 },
    up: { start: 6, end: 33, rise: 20.5, steer: 0.9, r: 1.16, dmg: 7, reach: 0, spin: true },
    victory: 'wave',
  },
  romance: {
    neutral: { kind: 'projectile', start: 12, end: 32, shots: [{ kind: 'heart', speed: 12, rise: 0.85, dmg: 9, size: 0.48, y: 0.6 }] },
    up: { start: 7, end: 35, rise: 19.3, steer: 0.8, r: 1.29, dmg: 8, reach: 0.18, spin: true },
    victory: 'wave',
  },
  'baby-saja': {
    neutral: { kind: 'burst', start: 6, end: 22, r: 1.23, dmg: 7, y: 0.22 },
    up: { start: 5, end: 34, rise: 22, steer: 0.72, r: 0.92, dmg: 6, reach: 0 },
    victory: 'dance',
  },
  'gwi-ma': {
    neutral: { kind: 'projectile', start: 18, end: 44, shots: [{ kind: 'soulFire', speed: 14, rise: -0.6, dmg: 13, size: 0.64, y: 0.74 }] },
    up: { start: 10, end: 42, rise: 19.5, steer: 0.63, r: 1.4, dmg: 12, reach: 0 },
    victory: 'flex',
  },
  cinderback: {
    neutral: { kind: 'strike', start: 12, end: 35, active: 7, r: 1.06, dmg: 13, reach: 1.41, y: 0.54, sfx: 'swing' },
    up: { start: 7, end: 36, rise: 21.0, steer: 0.75, r: 1.12, dmg: 9, reach: 0.34 },
    victory: 'wave',
  },
  skiff: {
    neutral: { kind: 'burst', start: 8, end: 30, active: 6, r: 1.39, dmg: 9, y: 0.25, sfx: 'heavy' },
    up: { start: 5, end: 34, rise: 22.2, steer: 0.89, r: 0.91, dmg: 6, reach: 0.13, sfx: 'spring' },
    victory: 'cheer',
  },
  'hip-hop': {
    neutral: { kind: 'dash', start: 6, end: 29, active: 12, r: 0.84, dmg: 9, reach: 0.58, y: 0.37, speed: 18.5, sfx: 'rush' },
    up: { start: 5, end: 35, rise: 19.2, steer: 1.04, r: 0.9, dmg: 6, reach: 0.18,
      jet: { speed: 14.4, frames: 9 }, sfx: 'rev' },
    victory: 'spin',
  },
  rivet: {
    neutral: { kind: 'projectile', start: 11, end: 32, armAim: -1.05, sfx: 'blaster',
      shots: [{ kind: 'pursuitDrone', speed: 22, dmg: 8, size: 0.38, y: 0.56 }] },
    up: { start: 6, end: 36, rise: 17.8, steer: 0.94, r: 0.9, dmg: 7, reach: 0.12,
      jet: { speed: 15.2, frames: 10 }, sfx: 'fire' },
    victory: 'dance',
  },
};

function neutralSpecial(ft, f, X, m) {
  const game = ft.game;
  const y = ft.y + ft.h * (m.y ?? m.shots[0].y);
  const dir = ft.facing;
  const x = ft.x + (m.reach ?? 0) * ft.size * dir;
  const [light, accent] = ft.c.fx;
  const active = f >= m.start && f < m.start + (m.active ?? (m.kind === 'dash' ? 9 : 5));
  if (m.kind === 'dash' && active) {
    ft.vx = dir * (ft.grounded ? m.speed : m.speed * 0.7);
    if (f % 2 === 0) game.fx.trail(ft.x - dir * 0.28, y, accent, 0.7);
  } else if (!ft.grounded) {
    X.drift(0.63);
  }
  if (f === m.start) {
    game.sfx(m.sfx ?? (m.kind === 'projectile' ? 'throw' : m.kind === 'burst' ? 'boom' : 'heavy'));
    game.fx.burst(x, y, 0.2, light, 13, 4.5, 0.34, 0.27);
    if (m.kind === 'projectile') {
      for (const shot of m.shots) game.spawnProjectile(ft, shot.kind, shot);
    } else {
      const spread = m.kind === 'burst';
      game.fx.ring(x, y, 0.2, m.r * ft.size * 2, 0.32, accent, spread && m.y < 0.3);
    }
  }
  if (m.kind !== 'projectile' && active) {
    const radial = m.kind === 'burst';
    X.H({ r: m.r * ft.size, dmg: m.dmg, kb: 5 + m.dmg * 0.19, g: 0.95, a: radial ? 65 : 43, radial }, x, y, radial ? 0 : dir);
  }
  if (f >= m.end) ft.setState(ft.grounded ? 'idle' : 'air');
}

function recoverySpecial(ft, f, X, m) {
  const game = ft.game;
  if (f < m.start) {
    ft.vx *= 0.7;
    if (!ft.grounded) { ft.noGrav = true; ft.vy = 0; }
  }
  if (f === m.start) {
    X.launchUp(m.rise);
    game.sfx(m.sfx ?? 'spin');
    game.fx.ring(ft.x, ft.y + 0.3, 0.1, 2.5 * ft.size, 0.35, ft.c.fx[1], true);
    game.fx.burst(ft.x, ft.y + 0.35, 0.2, ft.c.fx[0], 18, 5, 0.4, 0.28, { up: 2 });
  }
  if (f > m.start) X.drift(m.steer);
  if (m.jet && f >= m.start && f < m.start + m.jet.frames) {
    ft.vy = Math.max(m.jet.speed, ft.vy);
    if (f % 2 === 0) game.fx.burst(ft.x, ft.y + 0.1, 0.15, ft.c.fx[1], 5, 7, 0.3, 0.25, { dir: [0, -1] });
  }
  if (f >= m.start && f < m.start + 10) {
    const x = ft.x + ft.facing * m.reach * ft.size, y = ft.y + ft.h * 0.59;
    X.H({ r: m.r * ft.size, dmg: m.dmg, kb: 7.1, g: 0.96, a: 83 }, x, y, 0);
    if (f % 2 === 0) game.fx.trail(ft.x, ft.y + 0.18, ft.c.fx[1], 0.68);
  }
  if (f >= m.end) ft.toHelpless();
}

function easeBetween(frame, from, to) {
  const t = Math.max(0, Math.min(1, (frame - from) / Math.max(1, to - from)));
  return t * t * (3 - 2 * t);
}

function specialPose(P, f, up, move) {
  const prepare = easeBetween(f, 0, move.start * 0.58);
  const release = easeBetween(f, Math.max(0, move.start - 3), move.start);
  const hold = 1 - easeBetween(f, move.end - 7, move.end);
  const wind = prepare * (1 - release), action = release * hold;
  if (up) {
    P.crouch = wind * 0.52;
    P.aRx = wind * 0.42 - action * (move.jet ? 0.65 : 2.95);
    P.aLx = wind * 0.34 - action * (move.jet ? 0.65 : 1.38);
    P.lLx = action * (move.jet ? 0.18 : -0.48);
    P.lRx = action * (move.jet ? 0.18 : 0.34);
    if (move.spin) P.spinY = Math.PI * 2 * easeBetween(f, move.start, move.start + 17);
    return;
  }
  const swing = move.kind === 'strike', dash = move.kind === 'dash', burst = move.kind === 'burst';
  P.aRx = wind * (swing ? -2.05 : -0.65) + action * (move.armAim ?? (dash ? 0.32 : -1.55));
  P.aLx = burst ? P.aRx : -0.4 * (wind + action);
  P.aLz = (wind + action) * (burst ? 0.6 : 0.18);
  P.hy = wind * (swing ? 0.58 : 0.27) - action * (swing ? 0.58 : 0.30);
  P.hx = action * (dash ? 0.58 : burst ? 0.35 : 0.18) - wind * 0.12;
  P.crouch = wind * 0.34 + (move.y < 0.3 ? action * 0.30 : 0);
  P.lLx = action * (dash ? -0.72 : -0.26); P.lRx = action * (dash ? 0.56 : 0.22);
  if (swing) P.aRz = -wind * 0.65 + action * 0.75;
}

export function registerRosterMoves(handlers, poses, victory, victoryPoses) {
  for (const [id, moves] of Object.entries(specials)) {
    handlers[id] = (ft, inp, f, up, state, X) => {
      if (up) recoverySpecial(ft, f, X, moves.up);
      else neutralSpecial(ft, f, X, moves.neutral);
    };
    poses[id] = (P, f, up) => specialPose(P, f, up, up ? moves.up : moves.neutral);
    victory[id] = victoryPoses[moves.victory];
  }
}

export function canUseRosterSpecial(fighter, target, stageEdge) {
  const move = specials[fighter.id]?.neutral;
  if (!move) return false;
  const dx = target.x - fighter.x;
  const dy = target.y + target.h * 0.45 - (fighter.y + fighter.h * (move.y ?? move.shots[0].y));
  const distance = Math.abs(dx);
  if (Math.abs(dy) > 1.45) return false;
  if (move.kind === 'projectile') return distance > 2.4 && distance < 10;
  const reach = ((move.reach ?? 0) + move.r) * fighter.size + target.w / 2;
  if (move.kind === 'dash') {
    const travel = move.speed * (move.active ?? 9) / 60;
    return fighter.grounded && distance < reach + travel && Math.abs(fighter.x + Math.sign(dx) * travel) < stageEdge - 0.2;
  }
  return distance < reach;
}
