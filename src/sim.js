// Cogwild battle simulation. Pure logic: give it inputs and a time step, it moves the world.
import { ARENAS, ARENA_W, ARENA_H, WEAPONS, MATCH_SECONDS, PICKUPS } from './data.js';
import { creatureStats, applyArmor } from './rules.js';

export const SPAWNS = [
  { x: 140, y: ARENA_H / 2, facing: 0 },
  { x: ARENA_W - 140, y: ARENA_H / 2, facing: Math.PI }
];

const FALL_TIME = 1.0;
const FALL_DAMAGE = 25;
const RESPAWN_SHIELD = 1.2;
const AIM_ASSIST = 0.45; // radians
const VENT_ACTIVE = 0.6;
const VENT_DAMAGE = 14;
const MAX_PICKUPS = 2;

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function angleDiff(a, b) {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

function makeFighter(entry, side) {
  const stats = creatureStats(entry);
  const spawn = SPAWNS[side];
  return {
    side,
    entry,
    stats,
    weapons: [entry.weapons[0] ? WEAPONS[entry.weapons[0]] : null, entry.weapons[1] ? WEAPONS[entry.weapons[1]] : null],
    x: spawn.x, y: spawn.y, vx: 0, vy: 0,
    facing: spawn.facing,
    hp: stats.maxHp,
    tension: stats.maxTension,
    cd: [0, 0],
    stun: 0,
    shield: 0,
    dash: 0,
    dashHit: false,
    fall: 0,
    hazardCd: 0,
    walk: 0,
    flash: 0,
    cogs: 0,
    dealt: 0,
    lastFire: [-1, -1]
  };
}

export function createBattle({ arenaId = 'workbench', a, b, seed = 1, seconds = MATCH_SECONDS }) {
  const arena = ARENAS[arenaId] || ARENAS.workbench;
  const rng = mulberry32(seed);
  return {
    arena,
    rng,
    time: 0,
    timeLeft: seconds,
    fighters: [makeFighter(a, 0), makeFighter(b, 1)],
    shots: [],
    mines: [],
    pickups: [],
    effects: [],
    events: [],
    nextPickup: 6 + rng() * 4,
    pendulum: 0,
    over: false,
    winner: null, // 0, 1 or 'draw'
    reason: '',
    ventHits: {}
  };
}

function push(b, type, x, y, extra) {
  b.events.push(Object.assign({ type, x, y }, extra || {}));
}

function effect(b, type, x, y, life, extra) {
  b.effects.push(Object.assign({ type, x, y, t: 0, life }, extra || {}));
}

export function alive(f) {
  return f.hp > 0;
}

function canBeHit(f) {
  return f.hp > 0 && f.fall <= 0 && f.shield <= 0;
}

// Deal damage after armor. Returns the amount actually taken.
export function hurt(b, target, amount, attacker, opts = {}) {
  if (!canBeHit(target) || amount <= 0) return 0;
  const taken = opts.pierce ? amount : applyArmor(amount, target.stats.armor);
  target.hp = Math.max(0, target.hp - taken);
  target.flash = 0.15;
  if (attacker) attacker.dealt += taken;
  effect(b, 'num', target.x, target.y - target.stats.radius - 6, 0.8, { value: Math.round(taken), side: target.side });
  push(b, opts.sound || 'hit', target.x, target.y, { amount: taken });
  if (opts.knock && !target.stats.steady) {
    target.vx += Math.cos(opts.knockAngle) * opts.knock;
    target.vy += Math.sin(opts.knockAngle) * opts.knock;
  }
  if (opts.stun && !target.stats.steady) target.stun = Math.max(target.stun, opts.stun);
  return taken;
}

export function aimAngle(b, f) {
  const foe = b.fighters[1 - f.side];
  if (!alive(foe) || foe.fall > 0) return f.facing;
  const toFoe = Math.atan2(foe.y - f.y, foe.x - f.x);
  return Math.abs(angleDiff(f.facing, toFoe)) <= AIM_ASSIST ? toFoe : f.facing;
}

function inArc(f, target, reach, arc) {
  const dx = target.x - f.x;
  const dy = target.y - f.y;
  const dist = Math.hypot(dx, dy);
  if (dist > f.stats.radius + reach + target.stats.radius) return false;
  if (dist < f.stats.radius + target.stats.radius + 2) return true;
  return Math.abs(angleDiff(f.facing, Math.atan2(dy, dx))) <= arc / 2;
}

export function weaponCost(f, w) {
  if (w.type === 'dash') return w.tension * f.stats.dashDiscount;
  return w.tension;
}

// Try to use the weapon in a slot. Returns true if it went off.
export function fire(b, f, slot) {
  const w = f.weapons[slot];
  if (!w || f.cd[slot] > 0 || f.stun > 0 || f.fall > 0 || !alive(f)) return false;
  const cost = weaponCost(f, w);
  if (f.tension < cost) {
    if (f.lastFire[slot] !== -2) push(b, 'empty', f.x, f.y);
    f.lastFire[slot] = -2;
    f.cd[slot] = 0.25;
    return false;
  }
  const foe = b.fighters[1 - f.side];
  const mult = f.stats.damageMult;
  const fx = f.x + Math.cos(f.facing) * f.stats.radius;
  const fy = f.y + Math.sin(f.facing) * f.stats.radius;
  switch (w.type) {
    case 'melee': {
      effect(b, 'swipe', fx, fy, 0.18, { angle: f.facing, reach: w.reach, arc: w.arc, weapon: w.id });
      push(b, w.id === 'buzzsaw' ? 'saw' : 'bite', fx, fy);
      if (canBeHit(foe) && inArc(f, foe, w.reach, w.arc)) {
        const ang = Math.atan2(foe.y - f.y, foe.x - f.x);
        hurt(b, foe, w.damage * mult * f.stats.meleeMult, f, { knock: 140, knockAngle: ang });
      }
      break;
    }
    case 'shot': {
      const ang = aimAngle(b, f);
      b.shots.push({
        side: f.side, weapon: w.id,
        x: f.x + Math.cos(ang) * (f.stats.radius + w.size + 2),
        y: f.y + Math.sin(ang) * (f.stats.radius + w.size + 2),
        vx: Math.cos(ang) * w.speed, vy: Math.sin(ang) * w.speed,
        r: w.size, damage: w.damage * mult, knock: w.knock || 60, life: w.life
      });
      push(b, w.id === 'rivetlauncher' ? 'thunk' : 'pop', fx, fy);
      break;
    }
    case 'zap': {
      const reach = f.stats.radius + w.reach + foe.stats.radius;
      if (!canBeHit(foe) || Math.hypot(foe.x - f.x, foe.y - f.y) > reach) {
        effect(b, 'fizzle', fx, fy, 0.25);
        push(b, 'fizzle', fx, fy);
        f.cd[slot] = 0.2;
        return false;
      }
      effect(b, 'zap', f.x, f.y, 0.22, { tx: foe.x, ty: foe.y, seed: Math.floor(b.rng() * 1000) });
      push(b, 'zap', foe.x, foe.y);
      hurt(b, foe, w.damage * mult, f, { sound: 'zaphit', pierce: false });
      break;
    }
    case 'cone': {
      effect(b, 'puff', fx, fy, 0.45, { angle: f.facing, reach: w.reach, arc: w.arc });
      push(b, 'steam', fx, fy);
      if (canBeHit(foe) && inArc(f, foe, w.reach, w.arc)) {
        const ang = Math.atan2(foe.y - f.y, foe.x - f.x);
        hurt(b, foe, w.damage * mult, f, { knock: w.knock, knockAngle: ang, stun: w.stun });
      }
      break;
    }
    case 'mine': {
      const mine = b.mines.filter(m => m.side === f.side);
      if (mine.length >= w.max) b.mines.splice(b.mines.indexOf(mine[0]), 1);
      b.mines.push({
        side: f.side,
        x: clamp(f.x - Math.cos(f.facing) * (f.stats.radius + 12), 12, ARENA_W - 12),
        y: clamp(f.y - Math.sin(f.facing) * (f.stats.radius + 12), 12, ARENA_H - 12),
        r: w.size, damage: w.damage * mult, arm: w.arm
      });
      push(b, 'drop', f.x, f.y);
      break;
    }
    case 'dash': {
      f.dash = w.time;
      f.dashHit = false;
      f.dashPower = w.power;
      f.dashDamage = w.damage * mult * f.stats.ramMult;
      f.vx = Math.cos(f.facing) * w.power;
      f.vy = Math.sin(f.facing) * w.power;
      effect(b, 'dust', f.x, f.y, 0.4, { angle: f.facing });
      push(b, 'spring', f.x, f.y);
      break;
    }
    case 'heal': {
      if (f.hp >= f.stats.maxHp) { f.cd[slot] = 0.2; return false; }
      f.hp = Math.min(f.stats.maxHp, f.hp + w.heal);
      effect(b, 'heal', f.x, f.y, 0.7);
      effect(b, 'num', f.x, f.y - f.stats.radius - 6, 0.8, { value: '+' + w.heal, heal: true, side: f.side });
      push(b, 'heal', f.x, f.y);
      break;
    }
    default:
      return false;
  }
  f.tension -= cost;
  f.cd[slot] = w.cooldown;
  f.lastFire[slot] = b.time;
  return true;
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function onOil(b, f) {
  if (f.stats.hover) return false;
  return b.arena.oil.some(o => Math.hypot(f.x - o.x, f.y - o.y) < o.r);
}

export function pendulumEnds(b) {
  const p = b.arena.pendulum;
  if (!p) return null;
  const a = b.pendulum;
  return {
    x1: p.x - Math.cos(a) * p.length, y1: p.y - Math.sin(a) * p.length,
    x2: p.x + Math.cos(a) * p.length, y2: p.y + Math.sin(a) * p.length
  };
}

export function distToSegment(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len2 = dx * dx + dy * dy || 1;
  let t = ((px - x1) * dx + (py - y1) * dy) / len2;
  t = clamp(t, 0, 1);
  const cx = x1 + t * dx;
  const cy = y1 + t * dy;
  return { d: Math.hypot(px - cx, py - cy), cx, cy };
}

export function ventActive(b, v) {
  return ((b.time + v.offset) % v.every) < VENT_ACTIVE;
}

function ventBurst(b, v) {
  return Math.floor((b.time + v.offset) / v.every);
}

function spawnPickup(b) {
  const kinds = ['oilcan', 'windkey', 'cogbag', 'oilcan'];
  const kind = kinds[Math.floor(b.rng() * kinds.length)];
  for (let tries = 0; tries < 30; tries++) {
    const x = 80 + b.rng() * (ARENA_W - 160);
    const y = 70 + b.rng() * (ARENA_H - 140);
    if (b.arena.posts.some(p => Math.hypot(x - p.x, y - p.y) < p.r + 24)) continue;
    if (b.arena.pits.some(p => Math.hypot(x - p.x, y - p.y) < p.r + 24)) continue;
    if (b.fighters.some(f => Math.hypot(x - f.x, y - f.y) < 90)) continue;
    b.pickups.push({ kind, x, y, r: 12, t: 0 });
    return true;
  }
  return false;
}

function respawn(f) {
  const s = SPAWNS[f.side];
  f.x = s.x; f.y = s.y; f.vx = 0; f.vy = 0;
  f.shield = RESPAWN_SHIELD;
}

const NO_INPUT = { mx: 0, my: 0, fire0: false, fire1: false };

// Advance the battle by dt seconds. inputs is [p0, p1], each {mx, my, fire0, fire1, aim?}.
export function step(b, dt, inputs = [NO_INPUT, NO_INPUT]) {
  b.events = [];
  if (b.over) return b.events;
  dt = Math.min(dt, 0.05);
  b.time += dt;
  b.timeLeft = Math.max(0, b.timeLeft - dt);
  if (b.arena.pendulum) b.pendulum += b.arena.pendulum.speed * dt;

  for (const f of b.fighters) {
    const inp = inputs[f.side] || NO_INPUT;
    f.cd[0] = Math.max(0, f.cd[0] - dt);
    f.cd[1] = Math.max(0, f.cd[1] - dt);
    f.stun = Math.max(0, f.stun - dt);
    f.shield = Math.max(0, f.shield - dt);
    f.flash = Math.max(0, f.flash - dt);
    f.hazardCd = Math.max(0, f.hazardCd - dt);
    if (!alive(f)) { f.vx *= 0.9; f.vy *= 0.9; continue; }
    if (f.fall > 0) {
      f.fall -= dt;
      if (f.fall <= 0) { f.fall = 0; respawn(f); push(b, 'respawn', f.x, f.y); }
      continue;
    }
    f.tension = Math.min(f.stats.maxTension, f.tension + f.stats.regen * dt);

    let mx = Number(inp.mx) || 0;
    let my = Number(inp.my) || 0;
    const mag = Math.hypot(mx, my);
    if (mag > 1) { mx /= mag; my /= mag; }
    if (f.stun <= 0 && f.dash <= 0) {
      if (typeof inp.aim === 'number') f.facing = inp.aim;
      else if (mag > 0.2) f.facing = Math.atan2(my, mx);
    }

    if (f.dash > 0) {
      f.dash -= dt;
      f.vx = Math.cos(f.facing) * f.dashPower;
      f.vy = Math.sin(f.facing) * f.dashPower;
    } else {
      const control = f.stun > 0 ? 0 : 1;
      const tvx = mx * f.stats.speed * control;
      const tvy = my * f.stats.speed * control;
      const grip = onOil(b, f) ? 1.2 : 9;
      const k = Math.min(1, grip * dt);
      f.vx += (tvx - f.vx) * k;
      f.vy += (tvy - f.vy) * k;
    }

    if (inp.fire0) fire(b, f, 0); else if (f.lastFire[0] === -2) f.lastFire[0] = -1;
    if (inp.fire1) fire(b, f, 1); else if (f.lastFire[1] === -2) f.lastFire[1] = -1;

    f.x += f.vx * dt;
    f.y += f.vy * dt;
    f.walk += Math.hypot(f.vx, f.vy) * dt * 0.08;
  }

  collide(b);
  hazards(b);
  updateShots(b, dt);
  updateMines(b, dt);
  updatePickups(b, dt);

  for (const e of b.effects) e.t += dt;
  b.effects = b.effects.filter(e => e.t < e.life);

  checkEnd(b);
  return b.events;
}

function collide(b) {
  const [f0, f1] = b.fighters;
  for (const f of b.fighters) {
    if (f.fall > 0) continue;
    const r = f.stats.radius;
    if (f.x < r) { f.x = r; f.vx = Math.abs(f.vx) * 0.4; if (f.dash > 0) f.dash = 0; }
    if (f.x > ARENA_W - r) { f.x = ARENA_W - r; f.vx = -Math.abs(f.vx) * 0.4; if (f.dash > 0) f.dash = 0; }
    if (f.y < r) { f.y = r; f.vy = Math.abs(f.vy) * 0.4; if (f.dash > 0) f.dash = 0; }
    if (f.y > ARENA_H - r) { f.y = ARENA_H - r; f.vy = -Math.abs(f.vy) * 0.4; if (f.dash > 0) f.dash = 0; }
    for (const p of b.arena.posts) {
      const dx = f.x - p.x;
      const dy = f.y - p.y;
      const d = Math.hypot(dx, dy) || 0.001;
      const min = r + p.r;
      if (d < min) {
        f.x = p.x + (dx / d) * min;
        f.y = p.y + (dy / d) * min;
        const dot = f.vx * (dx / d) + f.vy * (dy / d);
        if (dot < 0) { f.vx -= dot * (dx / d) * 1.3; f.vy -= dot * (dy / d) * 1.3; }
        if (f.dash > 0) { f.dash = 0; push(b, 'clonk', f.x, f.y); }
      }
    }
  }
  if (f0.fall > 0 || f1.fall > 0 || !alive(f0) || !alive(f1)) return;
  const dx = f1.x - f0.x;
  const dy = f1.y - f0.y;
  const d = Math.hypot(dx, dy) || 0.001;
  const min = f0.stats.radius + f1.stats.radius;
  if (d < min) {
    const nx = dx / d;
    const ny = dy / d;
    const overlap = (min - d) / 2;
    f0.x -= nx * overlap; f0.y -= ny * overlap;
    f1.x += nx * overlap; f1.y += ny * overlap;
    // Dash rams.
    for (const [att, def, sign] of [[f0, f1, 1], [f1, f0, -1]]) {
      if (att.dash > 0 && !att.dashHit) {
        att.dashHit = true;
        att.dash = 0;
        hurt(b, def, att.dashDamage, att, { knock: 380, knockAngle: Math.atan2(ny * sign, nx * sign), sound: 'ram' });
        att.vx *= -0.2; att.vy *= -0.2;
      }
    }
  }
}

function hazards(b) {
  const a = b.arena;
  const ends = pendulumEnds(b);
  for (const f of b.fighters) {
    if (!alive(f) || f.fall > 0) continue;
    if (!f.stats.hover && f.dash <= 0) {
      for (const p of a.pits) {
        if (Math.hypot(f.x - p.x, f.y - p.y) < p.r - f.stats.radius * 0.3) {
          f.fall = FALL_TIME;
          f.fallX = p.x; f.fallY = p.y;
          f.vx = 0; f.vy = 0;
          f.hp = Math.max(0, f.hp - FALL_DAMAGE);
          effect(b, 'num', p.x, p.y - 20, 0.8, { value: FALL_DAMAGE, side: f.side });
          push(b, 'fall', p.x, p.y);
          break;
        }
      }
      if (f.fall > 0) continue;
    }
    a.vents.forEach((v, i) => {
      if (!ventActive(b, v)) return;
      const key = f.side + ':' + i;
      const burst = ventBurst(b, v);
      const d = Math.hypot(f.x - v.x, f.y - v.y);
      if (d < v.r + f.stats.radius && b.ventHits[key] !== burst) {
        b.ventHits[key] = burst;
        hurt(b, f, VENT_DAMAGE, null, { knock: 300, knockAngle: Math.atan2(f.y - v.y, f.x - v.x), sound: 'steam' });
      }
    });
    if (ends && f.hazardCd <= 0) {
      const p = a.pendulum;
      const s = distToSegment(f.x, f.y, ends.x1, ends.y1, ends.x2, ends.y2);
      if (s.d < f.stats.radius + p.width / 2) {
        f.hazardCd = 0.8;
        hurt(b, f, p.damage, null, { knock: 360, knockAngle: Math.atan2(f.y - s.cy, f.x - s.cx), sound: 'clang' });
      }
    }
  }
}

function updateShots(b, dt) {
  const keep = [];
  for (const s of b.shots) {
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    s.life -= dt;
    let gone = s.life <= 0 || s.x < 0 || s.y < 0 || s.x > ARENA_W || s.y > ARENA_H;
    if (!gone && b.arena.posts.some(p => Math.hypot(s.x - p.x, s.y - p.y) < p.r + s.r)) {
      gone = true;
      effect(b, 'spark', s.x, s.y, 0.2);
      push(b, 'tink', s.x, s.y);
    }
    if (!gone) {
      const foe = b.fighters[1 - s.side];
      if (canBeHit(foe) && Math.hypot(s.x - foe.x, s.y - foe.y) < foe.stats.radius + s.r) {
        gone = true;
        hurt(b, foe, s.damage, b.fighters[s.side], { knock: s.knock, knockAngle: Math.atan2(s.vy, s.vx) });
        effect(b, 'spark', s.x, s.y, 0.2);
      }
    }
    if (!gone) keep.push(s);
  }
  b.shots = keep;
}

function updateMines(b, dt) {
  const keep = [];
  for (const m of b.mines) {
    m.arm = Math.max(0, m.arm - dt);
    let gone = false;
    if (m.arm <= 0) {
      const foe = b.fighters[1 - m.side];
      if (canBeHit(foe) && !foe.stats.hover && Math.hypot(m.x - foe.x, m.y - foe.y) < foe.stats.radius + m.r) {
        gone = true;
        hurt(b, foe, m.damage, b.fighters[m.side], { sound: 'tacks', stun: 0.3 });
        effect(b, 'burst', m.x, m.y, 0.35);
      }
    }
    if (!gone) keep.push(m);
  }
  b.mines = keep;
}

function updatePickups(b, dt) {
  b.nextPickup -= dt;
  if (b.nextPickup <= 0) {
    if (b.pickups.length < MAX_PICKUPS) spawnPickup(b);
    b.nextPickup = 9 + b.rng() * 6;
  }
  const keep = [];
  for (const p of b.pickups) {
    p.t += dt;
    const taker = b.fighters.find(f => alive(f) && f.fall <= 0 && Math.hypot(f.x - p.x, f.y - p.y) < f.stats.radius + p.r);
    if (taker) {
      const def = PICKUPS[p.kind];
      if (def.heal) taker.hp = Math.min(taker.stats.maxHp, taker.hp + def.heal);
      if (def.tension) taker.tension = taker.stats.maxTension;
      if (def.cogs) taker.cogs += def.cogs;
      effect(b, 'pickup', p.x, p.y, 0.6, { kind: p.kind });
      push(b, 'pickup', p.x, p.y, { kind: p.kind, side: taker.side });
    } else keep.push(p);
  }
  b.pickups = keep;
}

function checkEnd(b) {
  const [f0, f1] = b.fighters;
  const dead0 = f0.hp <= 0;
  const dead1 = f1.hp <= 0;
  if (dead0 || dead1) {
    b.over = true;
    b.reason = 'wreck';
    b.winner = dead0 && dead1 ? 'draw' : dead0 ? 1 : 0;
  } else if (b.timeLeft <= 0) {
    b.over = true;
    b.reason = 'time';
    const r0 = f0.hp / f0.stats.maxHp;
    const r1 = f1.hp / f1.stats.maxHp;
    b.winner = Math.abs(r0 - r1) < 0.001 ? 'draw' : r0 > r1 ? 0 : 1;
  }
  if (b.over) push(b, 'end', ARENA_W / 2, ARENA_H / 2, { winner: b.winner });
}
