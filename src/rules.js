// Cogwild rules: stats, shop, progression and saving. No DOM here, so tests can run in Node.
import {
  CREATURES, WEAPONS, UPGRADES, UPGRADE_ORDER, LEAGUES, LEVEL_XP,
  START_COGS, MAX_STABLE, MAX_LEVEL, MAX_UPGRADE, BASE_TENSION, BASE_REGEN, NICKNAMES
} from './data.js';

export const SAVE_KEY = 'cogwild.save.v1';
export const SAVE_VERSION = 1;

export function newGame() {
  return {
    version: SAVE_VERSION,
    cogs: START_COGS,
    stable: [],
    blueprints: ['snapjaws'],
    beaten: {},
    active: null,
    nextUid: 1,
    record: { wins: 0, losses: 0, earned: 0, champion: false }
  };
}

export function clampUpgrades(upgrades = {}) {
  const out = {};
  for (const id of UPGRADE_ORDER) {
    const v = Math.floor(Number(upgrades[id]) || 0);
    out[id] = Math.max(0, Math.min(MAX_UPGRADE, v));
  }
  return out;
}

// The numbers a creature fights with, from its kit, upgrades and level.
export function creatureStats(entry) {
  const base = CREATURES[entry.creature];
  if (!base) throw new Error('Unknown creature ' + entry.creature);
  const up = clampUpgrades(entry.upgrades);
  const level = Math.max(1, Math.min(MAX_LEVEL, entry.level || 1));
  const levelBonus = 1 + (level - 1) * 0.05;
  const maxTension = BASE_TENSION + up.mainspring * 15;
  let regen = BASE_REGEN * (1 + up.mainspring * 0.12);
  if (base.id === 'boilerbull') regen *= 1.4;
  return {
    maxHp: Math.round(base.hp * (1 + up.frame * 0.12) * levelBonus),
    speed: Math.round(base.speed * (1 + up.gearbox * 0.08)),
    armor: base.armor + up.plating * 2,
    radius: base.radius,
    maxTension,
    regen,
    damageMult: levelBonus,
    meleeMult: base.id === 'clawcrank' ? 1.25 : 1,
    ramMult: base.id === 'gearhog' ? 2 : 1,
    dashDiscount: base.id === 'tinhopper' ? 0.5 : 1,
    hover: base.id === 'sprocketowl',
    steady: base.id === 'brassback'
  };
}

// Armor knocks off 4% per point, but a hit always keeps at least 40% of its bite.
export function applyArmor(damage, armor) {
  const factor = Math.max(0.4, 1 - armor * 0.04);
  return damage * factor;
}

export function upgradePrice(entry, upgradeId) {
  const def = UPGRADES[upgradeId];
  if (!def) return null;
  const lvl = clampUpgrades(entry.upgrades)[upgradeId];
  if (lvl >= MAX_UPGRADE) return null;
  return def.cost[lvl];
}

export function sellValue(entry) {
  const base = CREATURES[entry.creature].cost;
  const up = clampUpgrades(entry.upgrades);
  let spent = 0;
  for (const id of UPGRADE_ORDER) {
    for (let i = 0; i < up[id]; i++) spent += UPGRADES[id].cost[i];
  }
  return Math.floor((base + spent) / 2);
}

export function pickNickname(state, rng = Math.random) {
  const used = new Set(state.stable.map(s => s.name));
  const free = NICKNAMES.filter(n => !used.has(n));
  const pool = free.length ? free : NICKNAMES;
  return pool[Math.floor(rng() * pool.length) % pool.length];
}

export function buyCreature(state, creatureId, name) {
  const def = CREATURES[creatureId];
  if (!def) return { ok: false, error: 'No such kit.' };
  if (state.stable.length >= MAX_STABLE) return { ok: false, error: 'Your stable is full. Sell a creature first.' };
  if (state.cogs < def.cost) return { ok: false, error: 'Not enough cogs.' };
  state.cogs -= def.cost;
  const entry = {
    uid: state.nextUid++,
    creature: creatureId,
    name: cleanName(name) || pickNickname(state),
    weapons: ['snapjaws', null],
    upgrades: clampUpgrades({}),
    level: 1,
    xp: 0,
    wins: 0,
    losses: 0
  };
  state.stable.push(entry);
  if (state.active == null) state.active = entry.uid;
  return { ok: true, entry };
}

export function cleanName(name) {
  if (typeof name !== 'string') return '';
  return name.replace(/[<>&"'`\\]/g, '').replace(/\s+/g, ' ').trim().slice(0, 16);
}

export function findEntry(state, uid) {
  return state.stable.find(s => s.uid === uid) || null;
}

export function sellCreature(state, uid) {
  const entry = findEntry(state, uid);
  if (!entry) return { ok: false, error: 'No such creature.' };
  const value = sellValue(entry);
  state.cogs += value;
  state.stable = state.stable.filter(s => s.uid !== uid);
  if (state.active === uid) state.active = state.stable.length ? state.stable[0].uid : null;
  return { ok: true, value };
}

export function buyBlueprint(state, weaponId) {
  const def = WEAPONS[weaponId];
  if (!def) return { ok: false, error: 'No such blueprint.' };
  if (state.blueprints.includes(weaponId)) return { ok: false, error: 'You already own that blueprint.' };
  if (state.cogs < def.cost) return { ok: false, error: 'Not enough cogs.' };
  state.cogs -= def.cost;
  state.blueprints.push(weaponId);
  return { ok: true };
}

export function equipWeapon(state, uid, slot, weaponId) {
  const entry = findEntry(state, uid);
  if (!entry) return { ok: false, error: 'No such creature.' };
  if (slot !== 0 && slot !== 1) return { ok: false, error: 'Bad slot.' };
  if (weaponId !== null) {
    if (!WEAPONS[weaponId]) return { ok: false, error: 'No such weapon.' };
    if (!state.blueprints.includes(weaponId)) return { ok: false, error: 'You need that blueprint first.' };
  }
  const other = entry.weapons[1 - slot];
  if (weaponId !== null && other === weaponId) {
    // Swap rather than fit the same weapon twice.
    entry.weapons[1 - slot] = entry.weapons[slot];
  }
  entry.weapons[slot] = weaponId;
  if (!entry.weapons[0] && !entry.weapons[1]) entry.weapons[0] = 'snapjaws';
  return { ok: true };
}

export function buyUpgrade(state, uid, upgradeId) {
  const entry = findEntry(state, uid);
  if (!entry) return { ok: false, error: 'No such creature.' };
  const price = upgradePrice(entry, upgradeId);
  if (price == null) return { ok: false, error: 'Already at the top level.' };
  if (state.cogs < price) return { ok: false, error: 'Not enough cogs.' };
  state.cogs -= price;
  entry.upgrades = clampUpgrades(entry.upgrades);
  entry.upgrades[upgradeId] += 1;
  return { ok: true, price };
}

export function renameCreature(state, uid, name) {
  const entry = findEntry(state, uid);
  const clean = cleanName(name);
  if (!entry || !clean) return { ok: false };
  entry.name = clean;
  return { ok: true };
}

// --- Leagues ---------------------------------------------------------------

export function leagueComplete(state, leagueIndex) {
  const lg = LEAGUES[leagueIndex];
  return !!lg && lg.rivals.every(r => state.beaten[r.id]);
}

export function leagueUnlocked(state, leagueIndex) {
  if (leagueIndex === 0) return true;
  return leagueIndex > 0 && leagueIndex < LEAGUES.length && leagueComplete(state, leagueIndex - 1);
}

export function rivalStatus(state, leagueIndex, rivalIndex) {
  const lg = LEAGUES[leagueIndex];
  const rival = lg && lg.rivals[rivalIndex];
  if (!rival) return 'none';
  if (state.beaten[rival.id]) return 'beaten';
  if (!leagueUnlocked(state, leagueIndex)) return 'locked';
  for (let i = 0; i < rivalIndex; i++) if (!state.beaten[lg.rivals[i].id]) return 'locked';
  return 'open';
}

export function findRival(rivalId) {
  for (let li = 0; li < LEAGUES.length; li++) {
    const ri = LEAGUES[li].rivals.findIndex(r => r.id === rivalId);
    if (ri >= 0) return { league: LEAGUES[li], leagueIndex: li, rival: LEAGUES[li].rivals[ri], rivalIndex: ri };
  }
  return null;
}

// Entry fee: full on first try, nothing for a rematch of a rival you already beat.
export function entryFee(state, rivalId) {
  const found = findRival(rivalId);
  if (!found) return 0;
  return state.beaten[rivalId] ? 0 : found.league.entry;
}

export function canFight(state, uid, rivalId) {
  const found = findRival(rivalId);
  if (!found) return { ok: false, error: 'No such rival.' };
  if (!findEntry(state, uid)) return { ok: false, error: 'Pick a creature first.' };
  const status = rivalStatus(state, found.leagueIndex, found.rivalIndex);
  if (status === 'locked' || status === 'none') return { ok: false, error: 'That rival is not ready for you yet.' };
  if (state.cogs < entryFee(state, rivalId)) return { ok: false, error: 'Not enough cogs for the entry fee.' };
  return { ok: true };
}

export function payEntry(state, rivalId) {
  const fee = entryFee(state, rivalId);
  state.cogs -= fee;
  return fee;
}

export function battleXp(won, rivalLevel) {
  return (won ? 60 : 25) + (rivalLevel || 1) * 8;
}

export function purse(state, rivalId, won) {
  const found = findRival(rivalId);
  if (!found) return 0;
  if (!won) return 10;
  return state.beaten[rivalId] ? Math.floor(found.rival.purse / 2) : found.rival.purse;
}

export function addXp(entry, xp) {
  entry.xp = (entry.xp || 0) + xp;
  let levelsGained = 0;
  while (entry.level < MAX_LEVEL && entry.xp >= LEVEL_XP[entry.level - 1]) {
    entry.xp -= LEVEL_XP[entry.level - 1];
    entry.level += 1;
    levelsGained += 1;
  }
  if (entry.level >= MAX_LEVEL) entry.xp = 0;
  return levelsGained;
}

// Apply a finished league fight to the save. Returns what to tell the player.
// forfeit: the player left the arena, so it is a loss with no purse and no experience.
export function applyResult(state, uid, rivalId, won, pickedCogs = 0, forfeit = false) {
  const entry = findEntry(state, uid);
  const found = findRival(rivalId);
  if (!entry || !found) return null;
  if (forfeit) won = false;
  const firstWin = won && !state.beaten[rivalId];
  const prize = forfeit ? 0 : purse(state, rivalId, won);
  const extra = forfeit ? 0 : Math.max(0, Math.floor(pickedCogs));
  const xp = forfeit ? 0 : battleXp(won, found.rival.level);
  const levels = addXp(entry, xp);
  state.cogs += prize + extra;
  state.record.earned += prize + extra;
  if (won) {
    entry.wins += 1;
    state.record.wins += 1;
    state.beaten[rivalId] = true;
    if (found.rival.champion && found.leagueIndex === LEAGUES.length - 1) state.record.champion = true;
  } else {
    entry.losses += 1;
    state.record.losses += 1;
  }
  const leagueDone = firstWin && leagueComplete(state, found.leagueIndex);
  return { won, prize, extra, xp, levels, firstWin, leagueDone, leagueIndex: found.leagueIndex };
}

// Turn a fixed rival build into a stable-style entry the battle code understands.
export function rivalEntry(rival) {
  return {
    uid: 'rival-' + rival.id,
    creature: rival.creature,
    name: rival.name,
    weapons: [rival.weapons[0] || null, rival.weapons[1] || null],
    upgrades: clampUpgrades(rival.upgrades),
    level: rival.level || 1,
    xp: 0, wins: 0, losses: 0
  };
}

// --- Saving ----------------------------------------------------------------

export function serialize(state) {
  return JSON.stringify(state);
}

// Read a save back, dropping anything that does not make sense.
export function deserialize(text) {
  let raw;
  try { raw = JSON.parse(text); } catch { return null; }
  if (!raw || typeof raw !== 'object' || raw.version !== SAVE_VERSION) return null;
  const state = newGame();
  state.cogs = Math.max(0, Math.floor(Number(raw.cogs) || 0));
  state.blueprints = Array.from(new Set(['snapjaws', ...(Array.isArray(raw.blueprints) ? raw.blueprints : [])]))
    .filter(id => WEAPONS[id]);
  state.beaten = {};
  if (raw.beaten && typeof raw.beaten === 'object') {
    for (const k of Object.keys(raw.beaten)) if (findRival(k) && raw.beaten[k]) state.beaten[k] = true;
  }
  let maxUid = 0;
  const stable = Array.isArray(raw.stable) ? raw.stable : [];
  for (const s of stable.slice(0, MAX_STABLE)) {
    if (!s || !CREATURES[s.creature]) continue;
    const uid = Math.floor(Number(s.uid));
    if (!(uid > 0) || state.stable.some(e => e.uid === uid)) continue;
    const weapons = Array.isArray(s.weapons) ? s.weapons.slice(0, 2) : [];
    while (weapons.length < 2) weapons.push(null);
    const fixed = weapons.map(w => (w && WEAPONS[w] && state.blueprints.includes(w)) ? w : null);
    if (!fixed[0] && !fixed[1]) fixed[0] = 'snapjaws';
    state.stable.push({
      uid,
      creature: s.creature,
      name: cleanName(s.name) || 'Bolt',
      weapons: fixed,
      upgrades: clampUpgrades(s.upgrades),
      level: Math.max(1, Math.min(MAX_LEVEL, Math.floor(Number(s.level) || 1))),
      xp: Math.max(0, Math.floor(Number(s.xp) || 0)),
      wins: Math.max(0, Math.floor(Number(s.wins) || 0)),
      losses: Math.max(0, Math.floor(Number(s.losses) || 0))
    });
    maxUid = Math.max(maxUid, uid);
  }
  state.nextUid = Math.max(maxUid + 1, Math.floor(Number(raw.nextUid) || 1));
  state.active = state.stable.some(s => s.uid === raw.active) ? raw.active : (state.stable[0] ? state.stable[0].uid : null);
  const r = raw.record || {};
  state.record = {
    wins: Math.max(0, Math.floor(Number(r.wins) || 0)),
    losses: Math.max(0, Math.floor(Number(r.losses) || 0)),
    earned: Math.max(0, Math.floor(Number(r.earned) || 0)),
    champion: !!r.champion
  };
  return state;
}

// Free-pick build for versus and quick matches.
export function versusEntry(creatureId, weaponA, weaponB, name) {
  return {
    uid: 'vs-' + creatureId,
    creature: creatureId,
    name: name || CREATURES[creatureId].name,
    weapons: [weaponA || null, weaponB || null],
    upgrades: clampUpgrades({ plating: 1, frame: 1, gearbox: 1, mainspring: 1 }),
    level: 3, xp: 0, wins: 0, losses: 0
  };
}
