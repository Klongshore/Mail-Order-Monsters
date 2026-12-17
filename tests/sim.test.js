import test from 'node:test';
import assert from 'node:assert/strict';
import { ARENAS, WEAPONS, ARENA_W } from '../src/data.js';
import { createBattle, step, fire, hurt, aimAngle, SPAWNS, angleDiff, distToSegment, ventActive, pendulumEnds } from '../src/sim.js';

const DT = 1 / 60;
const IDLE = { mx: 0, my: 0, fire0: false, fire1: false };

function entry(creature, weapons = ['snapjaws', null], extra = {}) {
  return Object.assign({ uid: creature, creature, name: creature, weapons, upgrades: {}, level: 1 }, extra);
}

function battle(a, b, arenaId = 'workbench', seed = 1) {
  return createBattle({ arenaId, a, b, seed });
}

// Put the two fighters face to face, a small gap apart, away from the posts.
function faceOff(b, gap = 6) {
  const [f0, f1] = b.fighters;
  f0.x = 480; f0.y = 520; f0.facing = 0;
  f1.x = 480 + f0.stats.radius + f1.stats.radius + gap; f1.y = 520; f1.facing = Math.PI;
  b.pickups = [];
  b.nextPickup = 999;
}

function run(b, seconds, inputs = [IDLE, IDLE]) {
  const n = Math.round(seconds / DT);
  for (let i = 0; i < n && !b.over; i++) step(b, DT, inputs);
}

test('newBattle_started_fightersAtSpawnWithFullHitPointsAndTension', () => {
  const b = battle(entry('tinhopper'), entry('brassback'));
  b.fighters.forEach((f, i) => {
    assert.equal(f.x, SPAWNS[i].x);
    assert.equal(f.y, SPAWNS[i].y);
    assert.equal(f.hp, f.stats.maxHp);
    assert.equal(f.tension, f.stats.maxTension);
  });
  assert.equal(b.over, false);
});

test('fighter_movesRight_travelsAndFacesRight', () => {
  const b = battle(entry('tinhopper'), entry('brassback'));
  const f = b.fighters[0];
  f.facing = Math.PI;
  const x0 = f.x;
  run(b, 0.5, [{ mx: 1, my: 0 }, IDLE]);
  assert.ok(f.x > x0 + 50);
  assert.equal(f.facing, 0);
});

test('standingFighter_aimGiven_turnsWithoutMoving', () => {
  const b = battle(entry('tinhopper'), entry('brassback'));
  const f = b.fighters[0];
  step(b, DT, [{ mx: 0, my: 0, aim: 1.2 }, IDLE]);
  assert.equal(f.facing, 1.2);
});

test('fighterAtEdge_keepsMoving_staysInsideArena', () => {
  const b = battle(entry('tinhopper'), entry('brassback'));
  run(b, 4, [{ mx: -1, my: -1 }, IDLE]);
  const f = b.fighters[0];
  assert.ok(f.x >= f.stats.radius && f.y >= f.stats.radius);
});

test('fighterInsidePost_stepped_isPushedOut', () => {
  const b = battle(entry('tinhopper'), entry('brassback'));
  const post = ARENAS.workbench.posts[0];
  const f = b.fighters[0];
  f.x = post.x; f.y = post.y + 1;
  step(b, DT, [IDLE, IDLE]);
  assert.ok(Math.hypot(f.x - post.x, f.y - post.y) >= post.r + f.stats.radius - 0.01);
});

test('jawsFitted_bitesFoeInFrontOrBehind_hitsOnlyInFront', () => {
  const b = battle(entry('tinhopper'), entry('tinhopper'));
  faceOff(b);
  const [f0, f1] = b.fighters;
  assert.ok(fire(b, f0, 0));
  assert.equal(f1.hp, f1.stats.maxHp - WEAPONS.snapjaws.damage);
  const b2 = battle(entry('tinhopper'), entry('tinhopper'));
  faceOff(b2);
  b2.fighters[0].facing = Math.PI;
  b2.fighters[0].x -= 0; // touching distance is more than zero, so arc matters
  b2.fighters[1].x += 4;
  fire(b2, b2.fighters[0], 0);
  assert.equal(b2.fighters[1].hp, b2.fighters[1].stats.maxHp);
});

test('crabBitesArmoredBeetle_hit_crabBonusAndArmorApply', () => {
  const b = battle(entry('clawcrank'), entry('brassback'));
  faceOff(b);
  const [f0, f1] = b.fighters;
  fire(b, f0, 0);
  const expected = WEAPONS.snapjaws.damage * 1.25 * (1 - 4 * 0.04);
  assert.ok(Math.abs((f1.stats.maxHp - f1.hp) - expected) < 1e-9);
});

test('gadgetFired_firedAgainAtOnce_costsTensionAndMustReload', () => {
  const b = battle(entry('tinhopper', ['pelletpopper', null]), entry('brassback'));
  const f = b.fighters[0];
  assert.ok(fire(b, f, 0));
  assert.equal(f.tension, f.stats.maxTension - WEAPONS.pelletpopper.tension);
  assert.equal(fire(b, f, 0), false);
  assert.equal(b.shots.length, 1);
});

test('noTensionLeft_gadgetFired_doesNotFire', () => {
  const b = battle(entry('tinhopper', ['pelletpopper', null]), entry('brassback'));
  const f = b.fighters[0];
  f.tension = 1;
  assert.equal(fire(b, f, 0), false);
  assert.equal(b.shots.length, 0);
});

test('spentTension_secondPasses_windsBackUp', () => {
  const b = battle(entry('tinhopper'), entry('brassback'));
  const f = b.fighters[0];
  f.tension = 0;
  run(b, 1);
  assert.ok(Math.abs(f.tension - f.stats.regen) < 1);
});

test('pelletFiredAtFoe_flies_hitsFoe', () => {
  const b = battle(entry('tinhopper', ['pelletpopper', null]), entry('brassback'));
  faceOff(b, 200);
  const foe = b.fighters[1];
  fire(b, b.fighters[0], 0);
  run(b, 1);
  assert.equal(b.shots.length, 0);
  assert.ok(foe.hp < foe.stats.maxHp);
});

test('postBetweenFighters_rivetFired_postStopsIt', () => {
  const b = battle(entry('tinhopper', ['rivetlauncher', null]), entry('brassback'));
  const post = ARENAS.workbench.posts[2];
  const [f0, f1] = b.fighters;
  f0.x = post.x - 120; f0.y = post.y; f0.facing = 0;
  f1.x = post.x + 120; f1.y = post.y;
  fire(b, f0, 0);
  run(b, 1.5);
  assert.equal(f1.hp, f1.stats.maxHp);
});

test('foeRoughlyAhead_shotAimed_bendsTowardFoe', () => {
  const b = battle(entry('tinhopper', ['pelletpopper', null]), entry('brassback'));
  faceOff(b, 200);
  const f = b.fighters[0];
  f.facing = 0.3;
  assert.ok(Math.abs(aimAngle(b, f)) < 1e-9);
  f.facing = 1.2;
  assert.equal(aimAngle(b, f), 1.2);
});

test('sparkCoil_foeFarOrNear_firesOnlyInReach', () => {
  const b = battle(entry('clawcrank', ['sparkcoil', null]), entry('brassback'));
  faceOff(b, 300);
  const [f0, f1] = b.fighters;
  assert.equal(fire(b, f0, 0), false);
  assert.equal(f0.tension, f0.stats.maxTension);
  faceOff(b, 60);
  f0.cd[0] = 0;
  f0.facing = Math.PI; // facing away does not matter for a zap
  assert.ok(fire(b, f0, 0));
  assert.ok(f1.hp < f1.stats.maxHp);
});

test('steamPuff_hitsHareOrBeetle_shovesAndDazesOnlyHare', () => {
  const b = battle(entry('boilerbull', ['steampuff', null]), entry('tinhopper'));
  faceOff(b, 30);
  const foe = b.fighters[1];
  fire(b, b.fighters[0], 0);
  assert.ok(foe.vx > 200);
  assert.ok(foe.stun > 0);
  const b2 = battle(entry('boilerbull', ['steampuff', null]), entry('brassback'));
  faceOff(b2, 30);
  fire(b2, b2.fighters[0], 0);
  assert.equal(b2.fighters[1].vx, 0);
  assert.equal(b2.fighters[1].stun, 0);
});

test('dazedFighter_triesToMoveAndFire_cannot', () => {
  const b = battle(entry('tinhopper', ['pelletpopper', null]), entry('brassback'));
  const f = b.fighters[0];
  f.stun = 1;
  assert.equal(fire(b, f, 0), false);
  const x0 = f.x;
  step(b, DT, [{ mx: 1, my: 0 }, IDLE]);
  assert.ok(Math.abs(f.x - x0) < 0.5);
});

test('tacksDropped_foeStepsOnBeforeAndAfterArming_snapOnlyWhenArmed', () => {
  const b = battle(entry('brassback', ['tackdropper', null]), entry('tinhopper'));
  const [f0, f1] = b.fighters;
  b.pickups = []; b.nextPickup = 999;
  fire(b, f0, 0);
  assert.equal(b.mines.length, 1);
  const m = b.mines[0];
  f1.x = m.x; f1.y = m.y;
  step(b, DT);
  assert.equal(f1.hp, f1.stats.maxHp, 'not armed yet');
  f1.x = 700; f1.y = 100;
  run(b, 1);
  f1.x = m.x; f1.y = m.y;
  step(b, DT);
  assert.equal(b.mines.length, 0);
  assert.ok(f1.hp < f1.stats.maxHp);
});

test('armedTacks_owlFliesOver_noHarm', () => {
  const b = battle(entry('brassback', ['tackdropper', null]), entry('sprocketowl'));
  const [f0, f1] = b.fighters;
  fire(b, f0, 0);
  run(b, 1);
  const m = b.mines[0];
  f1.x = m.x; f1.y = m.y;
  step(b, DT);
  assert.equal(b.mines.length, 1);
  assert.equal(f1.hp, f1.stats.maxHp);
});

test('tacksDroppedFiveTimes_counted_onlyThreeRemain', () => {
  const b = battle(entry('brassback', ['tackdropper', null]), entry('sprocketowl'));
  const f = b.fighters[0];
  for (let i = 0; i < 5; i++) {
    f.cd[0] = 0; f.tension = 100;
    f.x = 200 + i * 60;
    fire(b, f, 0);
  }
  assert.equal(b.mines.length, WEAPONS.tackdropper.max);
});

test('dashSpring_crabOrBoarRams_boarHitsTwiceAsHard', () => {
  const hurtBy = (creature) => {
    const b = battle(entry(creature, ['dashspring', null]), entry('tinhopper'));
    faceOff(b, 80);
    fire(b, b.fighters[0], 0);
    run(b, 0.4);
    return b.fighters[1].stats.maxHp - b.fighters[1].hp;
  };
  const crab = hurtBy('clawcrank');
  const boar = hurtBy('gearhog');
  assert.ok(Math.abs(crab - WEAPONS.dashspring.damage) < 1e-9);
  assert.ok(Math.abs(boar - WEAPONS.dashspring.damage * 2) < 1e-9);
});

test('hare_dashes_paysHalfTension', () => {
  const b = battle(entry('tinhopper', ['dashspring', null]), entry('brassback'));
  const f = b.fighters[0];
  fire(b, f, 0);
  assert.equal(f.tension, f.stats.maxTension - WEAPONS.dashspring.tension / 2);
});

test('patchKit_usedWhenFullOrDented_mendsButNotPastFull', () => {
  const b = battle(entry('brassback', ['patchkit', null]), entry('tinhopper'));
  const f = b.fighters[0];
  assert.equal(fire(b, f, 0), false, 'nothing to mend');
  f.hp = f.stats.maxHp - 10;
  f.cd[0] = 0;
  assert.ok(fire(b, f, 0));
  assert.equal(f.hp, f.stats.maxHp);
  f.hp = 50; f.cd[0] = 0; f.tension = 100;
  fire(b, f, 0);
  assert.equal(f.hp, 50 + WEAPONS.patchkit.heal);
});

test('fighterOverPit_falls_dentedAndReturnsShielded', () => {
  const b = battle(entry('tinhopper'), entry('brassback'), 'gearyard');
  const f = b.fighters[0];
  const pit = ARENAS.gearyard.pits[0];
  f.x = pit.x; f.y = pit.y;
  step(b, DT);
  assert.ok(f.fall > 0);
  assert.equal(f.hp, f.stats.maxHp - 25);
  run(b, 1.1);
  assert.equal(f.fall, 0);
  assert.equal(f.x, SPAWNS[0].x);
  assert.ok(f.shield > 0);
  // Shielded, so a hit does nothing.
  assert.equal(hurt(b, f, 50, null), 0);
});

test('owlOverPit_stepped_doesNotFall', () => {
  const b = battle(entry('sprocketowl'), entry('brassback'), 'gearyard');
  const f = b.fighters[0];
  const pit = ARENAS.gearyard.pits[0];
  f.x = pit.x; f.y = pit.y;
  step(b, DT);
  assert.equal(f.fall, 0);
  assert.equal(f.hp, f.stats.maxHp);
});

test('fighterOnVent_ventPuffs_hitOncePerPuff', () => {
  const b = battle(entry('tinhopper'), entry('brassback'), 'oilworks');
  const v = ARENAS.oilworks.vents[0];
  const f = b.fighters[0];
  b.time = v.every - v.offset - DT / 2; // just before the puff starts
  const pin = () => { f.x = v.x; f.y = v.y; f.vx = 0; f.vy = 0; };
  pin(); step(b, DT);
  assert.ok(ventActive(b, v));
  const after1 = f.hp;
  assert.ok(after1 < f.stats.maxHp);
  pin(); step(b, DT);
  pin(); step(b, DT);
  assert.equal(f.hp, after1);
});

test('fighterOnOil_startsMoving_gripIsLow', () => {
  const grip = (arenaId, x, y) => {
    const b = battle(entry('tinhopper'), entry('brassback'), arenaId);
    const f = b.fighters[0];
    f.x = x; f.y = y;
    step(b, DT, [{ mx: 1, my: 0 }, IDLE]);
    return f.vx;
  };
  const o = ARENAS.oilworks.oil[0];
  assert.ok(grip('oilworks', o.x, o.y) < grip('workbench', 480, 560) / 3);
});

test('fighterUnderClockArm_armSwings_takesDamage', () => {
  const b = battle(entry('tinhopper'), entry('brassback'), 'clocktower');
  step(b, DT);
  const ends = pendulumEnds(b);
  const f = b.fighters[0];
  const mx = (ends.x1 * 0.2 + ends.x2 * 0.8);
  const my = (ends.y1 * 0.2 + ends.y2 * 0.8);
  f.x = mx; f.y = my;
  step(b, DT);
  assert.ok(f.hp < f.stats.maxHp);
  assert.ok(distToSegment(mx, my, ends.x1, ends.y1, ends.x2, ends.y2).d < 1e-6);
});

test('dentedFighter_picksUpOilCan_isMended', () => {
  const b = battle(entry('tinhopper'), entry('brassback'));
  const f = b.fighters[0];
  f.hp = 20;
  b.pickups = [{ kind: 'oilcan', x: f.x, y: f.y, r: 12, t: 0 }];
  step(b, DT);
  assert.equal(f.hp, 65);
  assert.equal(b.pickups.length, 0);
});

test('fighter_picksUpCogBag_purseGrows', () => {
  const b = battle(entry('tinhopper'), entry('brassback'));
  const f = b.fighters[1];
  b.pickups = [{ kind: 'cogbag', x: f.x, y: f.y, r: 12, t: 0 }];
  step(b, DT);
  assert.equal(f.cogs, 15);
});

test('longFight_pickupsSpawn_neverOnPostOrPit', () => {
  const b = battle(entry('tinhopper'), entry('brassback'), 'gearyard', 3);
  let seen = 0;
  for (let i = 0; i < 60 * 40; i++) {
    step(b, DT);
    for (const p of b.pickups) {
      seen++;
      for (const pit of b.arena.pits) assert.ok(Math.hypot(p.x - pit.x, p.y - pit.y) > pit.r);
      for (const post of b.arena.posts) assert.ok(Math.hypot(p.x - post.x, p.y - post.y) > post.r);
    }
  }
  assert.ok(seen > 0);
});

test('foeHitPointsGone_stepped_fightEndsWithWinner', () => {
  const b = battle(entry('tinhopper'), entry('brassback'));
  b.fighters[1].hp = 0.5;
  faceOff(b);
  fire(b, b.fighters[0], 0);
  step(b, DT);
  assert.equal(b.over, true);
  assert.equal(b.winner, 0);
  assert.equal(b.reason, 'wreck');
});

test('clockRunsOut_unevenHitPoints_healthierFighterWins', () => {
  const b = createBattle({ arenaId: 'workbench', a: entry('tinhopper'), b: entry('boilerbull'), seconds: 1 });
  b.fighters[1].hp = b.fighters[1].stats.maxHp * 0.5;
  b.fighters[0].hp = b.fighters[0].stats.maxHp * 0.6;
  b.nextPickup = 999;
  run(b, 2);
  assert.equal(b.reason, 'time');
  assert.equal(b.winner, 0);
});

test('clockRunsOut_evenHitPoints_isDraw', () => {
  const b = createBattle({ arenaId: 'workbench', a: entry('tinhopper'), b: entry('boilerbull'), seconds: 0.5 });
  b.nextPickup = 999;
  run(b, 1);
  assert.equal(b.winner, 'draw');
});

test('sameSeedAndInputs_playedTwice_sameOutcome', () => {
  const play = () => {
    const b = battle(entry('tinhopper', ['pelletpopper', 'snapjaws']), entry('gearhog', ['dashspring', 'snapjaws']), 'gearyard', 42);
    for (let i = 0; i < 600; i++) step(b, DT, [{ mx: Math.sin(i / 30), my: Math.cos(i / 40), fire0: i % 20 === 0 }, { mx: -1, my: 0.2, fire0: i % 50 === 0 }]);
    return JSON.stringify([b.fighters.map(f => [f.x, f.y, f.hp]), b.pickups]);
  };
  assert.equal(play(), play());
});

test('finishedFight_stepped_nothingMoves', () => {
  const b = battle(entry('tinhopper'), entry('brassback'));
  b.fighters[1].hp = 0;
  step(b, DT);
  const snap = JSON.stringify(b.fighters.map(f => [f.x, f.y]));
  step(b, DT, [{ mx: 1, my: 1 }, IDLE]);
  assert.equal(JSON.stringify(b.fighters.map(f => [f.x, f.y])), snap);
});

test('twoAngles_differenceTaken_wrapsShortWay', () => {
  assert.ok(Math.abs(angleDiff(3, -3) - (2 * Math.PI - 6)) < 1e-9);
  assert.ok(Math.abs(angleDiff(0, 1)) - 1 < 1e-9);
  assert.equal(ARENA_W, 960);
});
