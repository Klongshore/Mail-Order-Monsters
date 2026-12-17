// Computer pilots for Cogwild. think() looks at the battle and returns an input like a player's.
import { ARENA_W, ARENA_H } from './data.js';
import { angleDiff, weaponCost, ventActive, pendulumEnds, distToSegment } from './sim.js';

export function createMind(style = 'brawler', skill = 0.5, seed = 7) {
  let s = seed >>> 0;
  const rand = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
  return {
    style, skill: Math.max(0, Math.min(1, skill)), rand,
    think: 0, plan: { mx: 0, my: 0, fire0: false, fire1: false, aim: undefined },
    strafe: rand() < 0.5 ? 1 : -1, strafeT: 0, stuckT: 0, lastX: 0, lastY: 0, jitter: 0
  };
}

function hasType(f, type) {
  return f.weapons.some(w => w && w.type === type);
}

// How far away this pilot likes to stay from its foe.
export function preferredRange(f, style) {
  if (style === 'kiter' && hasType(f, 'shot')) return 240;
  if (style === 'trapper' && hasType(f, 'mine')) return 150;
  if (hasType(f, 'zap')) return 95;
  if (hasType(f, 'shot') && !hasType(f, 'melee') && !hasType(f, 'dash')) return 220;
  return 0;
}

// Decide whether a weapon is worth firing right now.
export function wantsToFire(b, f, foe, w, style) {
  if (!w) return false;
  if (f.tension < weaponCost(f, w)) return false;
  const d = Math.hypot(foe.x - f.x, foe.y - f.y);
  const gap = d - f.stats.radius - foe.stats.radius;
  const toFoe = Math.atan2(foe.y - f.y, foe.x - f.x);
  const facingErr = Math.abs(angleDiff(f.facing, toFoe));
  switch (w.type) {
    case 'melee': return gap <= w.reach + 2 && facingErr < w.arc / 2 + 0.2;
    case 'cone': return gap <= w.reach * 0.85 && facingErr < w.arc / 2;
    case 'zap': return gap <= w.reach - 4;
    case 'shot': return d <= w.range && facingErr < 0.35;
    case 'dash': return gap > 30 && gap < 230 && facingErr < 0.18;
    case 'mine': return style === 'trapper' ? d < 260 : d < 120;
    case 'heal': return f.hp < f.stats.maxHp * 0.55;
    default: return false;
  }
}

function avoid(b, f) {
  let ax = 0;
  let ay = 0;
  const a = b.arena;
  const add = (x, y, r, pad, power) => {
    const dx = f.x - x;
    const dy = f.y - y;
    const d = Math.hypot(dx, dy) || 0.001;
    const edge = r + f.stats.radius + pad;
    if (d < edge) {
      const k = power * (1 - d / edge);
      ax += (dx / d) * k;
      ay += (dy / d) * k;
    }
  };
  if (!f.stats.hover) {
    for (const p of a.pits) add(p.x, p.y, p.r, 45, 3);
    for (const m of b.mines) if (m.side !== f.side) add(m.x, m.y, m.r, 30, 2);
  }
  for (const p of a.posts) add(p.x, p.y, p.r, 18, 1.2);
  for (const v of a.vents) {
    const soon = ventActive(b, { every: v.every, offset: v.offset + 0.6 }) || ventActive(b, v);
    if (soon) add(v.x, v.y, v.r, 20, 2);
  }
  const ends = pendulumEnds(b);
  if (ends) {
    const s = distToSegment(f.x, f.y, ends.x1, ends.y1, ends.x2, ends.y2);
    add(s.cx, s.cy, a.pendulum.width, 40, 2.5);
  }
  // Keep off the walls a little.
  const m = 50;
  if (f.x < m) ax += (m - f.x) / m;
  if (f.x > ARENA_W - m) ax -= (f.x - (ARENA_W - m)) / m;
  if (f.y < m) ay += (m - f.y) / m;
  if (f.y > ARENA_H - m) ay -= (f.y - (ARENA_H - m)) / m;
  return { ax, ay };
}

export function think(b, side, mind, dt = 1 / 60) {
  const f = b.fighters[side];
  const foe = b.fighters[1 - side];
  mind.think -= dt;
  mind.strafeT -= dt;
  if (f.hp <= 0 || f.fall > 0) return { mx: 0, my: 0, fire0: false, fire1: false };

  // Stuck check: if hardly moving for a while, change strafe direction.
  const moved = Math.hypot(f.x - mind.lastX, f.y - mind.lastY);
  mind.lastX = f.x; mind.lastY = f.y;
  mind.stuckT = moved < 0.4 ? mind.stuckT + dt : 0;
  if (mind.stuckT > 0.6 || mind.strafeT <= 0) {
    mind.strafe *= -1;
    mind.strafeT = 1.5 + mind.rand() * 2.5;
    mind.stuckT = 0;
  }

  if (mind.think > 0) return mind.plan;
  // Better pilots think more often and aim straighter.
  mind.think = 0.32 - mind.skill * 0.22;
  mind.jitter = (mind.rand() - 0.5) * (1 - mind.skill) * 0.9;

  const dx = foe.x - f.x;
  const dy = foe.y - f.y;
  const d = Math.hypot(dx, dy) || 0.001;
  const toFoe = Math.atan2(dy, dx);
  const want = preferredRange(f, mind.style);

  let mx = 0;
  let my = 0;
  const target = foe.fall > 0 ? null : foe;
  if (target) {
    const ux = dx / d;
    const uy = dy / d;
    // Seek or keep away.
    let radial = 1;
    if (want > 0) radial = d > want + 40 ? 1 : d < want - 40 ? -1 : 0;
    mx += ux * radial;
    my += uy * radial;
    // Circle round the foe.
    const orbit = want > 0 ? 0.9 : 0.25;
    mx += -uy * mind.strafe * orbit;
    my += ux * mind.strafe * orbit;
  }
  // Low on dents: go for an oil can if one is near.
  if (f.hp < f.stats.maxHp * 0.6) {
    const can = b.pickups.find(p => p.kind === 'oilcan' && Math.hypot(p.x - f.x, p.y - f.y) < 300);
    if (can) {
      const pd = Math.hypot(can.x - f.x, can.y - f.y) || 1;
      mx += (can.x - f.x) / pd * 1.5;
      my += (can.y - f.y) / pd * 1.5;
    }
  }
  const { ax, ay } = avoid(b, f);
  mx += ax;
  my += ay;
  const mag = Math.hypot(mx, my);
  if (mag > 1) { mx /= mag; my /= mag; }

  // Choose which weapons to use.
  let fire0 = false;
  let fire1 = false;
  let aim;
  if (target && foe.hp > 0) {
    const eager = 0.35 + mind.skill * 0.65;
    const ready = (slot) => f.cd[slot] <= 0 && wantsToFire(b, f, foe, f.weapons[slot], mind.style) && mind.rand() < eager;
    fire0 = ready(0);
    fire1 = !fire0 && ready(1);
    // Turn to face the foe when a facing weapon is close to useful.
    const facingWeapon = f.weapons.find(w => w && ['shot', 'melee', 'cone', 'dash'].includes(w.type));
    const kiting = want > 0 && d < want + 120;
    if (facingWeapon && (d < 140 || kiting || (facingWeapon.type === 'shot' && d < facingWeapon.range))) {
      aim = toFoe + mind.jitter;
    }
    if (f.weapons.some(w => w && w.type === 'dash') && d < 240 && d > 70 && mind.style !== 'kiter') aim = toFoe + mind.jitter * 0.5;
  }
  mind.plan = { mx, my, fire0, fire1, aim };
  return mind.plan;
}
