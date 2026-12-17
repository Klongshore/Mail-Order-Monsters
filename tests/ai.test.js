import test from 'node:test';
import assert from 'node:assert/strict';
import { LEAGUES, ARENAS, WEAPONS } from '../src/data.js';
import { rivalEntry } from '../src/rules.js';
import { createBattle, step } from '../src/sim.js';
import { createMind, think, preferredRange, wantsToFire } from '../src/ai.js';

const DT = 1 / 60;

function entry(creature, weapons) {
  return { uid: creature, creature, name: creature, weapons, upgrades: {}, level: 1 };
}

function playOut(b, minds, maxSeconds = 120) {
  let n = 0;
  while (!b.over && n < maxSeconds / DT) {
    step(b, DT, [think(b, 0, minds[0], DT), think(b, 1, minds[1], DT)]);
    n++;
  }
  return b;
}

test('computerPilot_thinksEachFrame_givesWellFormedControls', () => {
  const b = createBattle({ arenaId: 'workbench', a: entry('tinhopper', ['snapjaws', null]), b: entry('gearhog', ['dashspring', 'snapjaws']) });
  const mind = createMind('brawler', 0.5, 3);
  for (let i = 0; i < 300; i++) {
    const inp = think(b, 1, mind, DT);
    assert.ok(Number.isFinite(inp.mx) && Number.isFinite(inp.my));
    assert.ok(Math.hypot(inp.mx, inp.my) <= 1.0001);
    assert.equal(typeof inp.fire0, 'boolean');
    step(b, DT, [{ mx: 0, my: 0 }, inp]);
  }
});

test('anyLeague_computerPilotsFight_matchFinishesWithin90Seconds', () => {
  for (const lg of LEAGUES) {
    const [first, , , champ] = lg.rivals;
    const b = createBattle({ arenaId: lg.arena, a: rivalEntry(first), b: rivalEntry(champ), seed: 5 });
    playOut(b, [createMind(first.style, lg.skill, 1), createMind(champ.style, lg.skill, 2)]);
    assert.equal(b.over, true, lg.id);
    assert.ok(b.time <= 90.1, lg.id);
  }
});

test('computerBrawler_facesStandingFoe_landsHits', () => {
  const b = createBattle({ arenaId: 'workbench', a: entry('tinhopper', ['snapjaws', null]), b: entry('gearhog', ['snapjaws', 'dashspring']), seed: 9 });
  const mind = createMind('brawler', 1, 4);
  for (let i = 0; i < 60 * 20 && !b.over; i++) step(b, DT, [{ mx: 0, my: 0 }, think(b, 1, mind, DT)]);
  assert.ok(b.fighters[0].hp < b.fighters[0].stats.maxHp);
});

test('tinChampion_facesStandingTarget_wins', () => {
  const champ = LEAGUES[0].rivals[3];
  const b = createBattle({ arenaId: 'workbench', a: entry('tinhopper', ['snapjaws', null]), b: rivalEntry(champ), seed: 2 });
  const mind = createMind(champ.style, LEAGUES[0].skill, 8);
  for (let i = 0; i < 60 * 90 && !b.over; i++) step(b, DT, [{ mx: 0, my: 0 }, think(b, 1, mind, DT)]);
  assert.equal(b.winner, 1);
});

test('pilotStyles_chooseRange_kitersStayBackAndBrawlersCloseIn', () => {
  const kiter = { weapons: [WEAPONS.pelletpopper, WEAPONS.snapjaws] };
  const brawler = { weapons: [WEAPONS.snapjaws, WEAPONS.dashspring] };
  assert.ok(preferredRange(kiter, 'kiter') > 150);
  assert.equal(preferredRange(brawler, 'brawler'), 0);
});

test('computerWithJaws_foeCloseOrFarOrBehind_bitesOnlyWhenCloseAndFacing', () => {
  const b = createBattle({ arenaId: 'workbench', a: entry('tinhopper', ['snapjaws', null]), b: entry('tinhopper', ['snapjaws', null]) });
  const [f0, f1] = b.fighters;
  f0.x = 400; f0.y = 300; f0.facing = 0;
  f1.x = 400 + f0.stats.radius * 2 + 8; f1.y = 300;
  assert.equal(wantsToFire(b, f0, f1, WEAPONS.snapjaws, 'brawler'), true);
  f0.facing = Math.PI;
  assert.equal(wantsToFire(b, f0, f1, WEAPONS.snapjaws, 'brawler'), false);
  f0.facing = 0;
  f1.x = 700;
  assert.equal(wantsToFire(b, f0, f1, WEAPONS.snapjaws, 'brawler'), false);
});

test('computerWithPatchKit_hitPointsDrop_patchesOnlyWhenBadlyDented', () => {
  const b = createBattle({ arenaId: 'workbench', a: entry('brassback', ['patchkit', null]), b: entry('tinhopper', ['snapjaws', null]) });
  const [f0, f1] = b.fighters;
  assert.equal(wantsToFire(b, f0, f1, WEAPONS.patchkit, 'brawler'), false);
  f0.hp = f0.stats.maxHp * 0.3;
  assert.equal(wantsToFire(b, f0, f1, WEAPONS.patchkit, 'brawler'), true);
});

test('computerBesidePit_foeAcrossPit_steersAwayFromPit', () => {
  const pit = ARENAS.gearyard.pits[0];
  const b = createBattle({ arenaId: 'gearyard', a: entry('tinhopper', ['snapjaws', null]), b: entry('tinhopper', ['snapjaws', null]) });
  const [f0, f1] = b.fighters;
  f1.x = pit.x + pit.r + f1.stats.radius + 5; f1.y = pit.y;
  f0.x = pit.x + pit.r + 260; f0.y = pit.y;
  const mind = createMind('brawler', 1, 1);
  mind.strafe = 1;
  const inp = think(b, 1, mind, DT);
  assert.ok(inp.mx > 0, 'pushes away from the pit even though the foe is the other way');
});

test('skilledPilot_thinks_decidesMoreOften', () => {
  const b = createBattle({ arenaId: 'workbench', a: entry('tinhopper', ['snapjaws', null]), b: entry('tinhopper', ['snapjaws', null]) });
  const slow = createMind('brawler', 0, 1);
  const fast = createMind('brawler', 1, 1);
  think(b, 1, slow, DT);
  think(b, 1, fast, DT);
  assert.ok(fast.think < slow.think);
});
