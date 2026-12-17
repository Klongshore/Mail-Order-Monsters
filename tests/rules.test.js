import test from 'node:test';
import assert from 'node:assert/strict';
import { CREATURES, CREATURE_ORDER, WEAPONS, LEAGUES, ARENAS, UPGRADES, START_COGS, MAX_STABLE, MAX_LEVEL, LEVEL_XP } from '../src/data.js';
import {
  newGame, buyCreature, sellCreature, sellValue, buyBlueprint, equipWeapon, buyUpgrade, upgradePrice, creatureStats,
  applyArmor, leagueUnlocked, rivalStatus, entryFee, canFight, payEntry, applyResult, addXp, serialize, deserialize,
  cleanName, renameCreature, rivalEntry, versusEntry, findRival, purse
} from '../src/rules.js';

function rich(cogs = 5000) {
  const s = newGame();
  s.cogs = cogs;
  return s;
}

function beatLeague(s, li) {
  for (const r of LEAGUES[li].rivals) s.beaten[r.id] = true;
}

test('newWorkshop_opened_hasStartingCogsSnapJawsAndEmptyStable', () => {
  const s = newGame();
  assert.equal(s.cogs, START_COGS);
  assert.deepEqual(s.blueprints, ['snapjaws']);
  assert.equal(s.stable.length, 0);
  assert.equal(s.active, null);
});

test('startingCogs_spent_coverCheapestKitAndBlueprint', () => {
  const cheapestKit = Math.min(...CREATURE_ORDER.map(id => CREATURES[id].cost));
  const cheapestBp = Math.min(...Object.values(WEAPONS).filter(w => w.cost > 0).map(w => w.cost));
  assert.ok(cheapestKit + cheapestBp <= START_COGS);
});

test('enoughCogs_kitOrdered_costTakenJawsFittedAndMadeFighter', () => {
  const s = newGame();
  const r = buyCreature(s, 'tinhopper', 'Zip');
  assert.ok(r.ok);
  assert.equal(s.cogs, START_COGS - CREATURES.tinhopper.cost);
  assert.equal(r.entry.name, 'Zip');
  assert.deepEqual(r.entry.weapons, ['snapjaws', null]);
  assert.equal(s.active, r.entry.uid);
});

test('kitOrderedWithoutName_arrives_getsNickname', () => {
  const s = newGame();
  const r = buyCreature(s, 'tinhopper');
  assert.ok(r.entry.name.length > 0);
});

test('tooFewCogs_kitOrdered_isRefused', () => {
  const s = newGame();
  s.cogs = 10;
  const r = buyCreature(s, 'boilerbull');
  assert.equal(r.ok, false);
  assert.equal(s.cogs, 10);
  assert.equal(s.stable.length, 0);
});

test('fullStable_kitOrdered_isRefused', () => {
  const s = rich();
  for (let i = 0; i < MAX_STABLE; i++) assert.ok(buyCreature(s, 'tinhopper').ok);
  const r = buyCreature(s, 'tinhopper');
  assert.equal(r.ok, false);
  assert.equal(s.stable.length, MAX_STABLE);
});

test('unknownKit_ordered_isRefused', () => {
  assert.equal(buyCreature(rich(), 'dragon').ok, false);
});

test('upgradedFighter_sold_paysHalfAndPicksNewFighter', () => {
  const s = rich(1000);
  const a = buyCreature(s, 'gearhog').entry;
  const b = buyCreature(s, 'tinhopper').entry;
  buyUpgrade(s, a.uid, 'plating');
  const expected = Math.floor((CREATURES.gearhog.cost + UPGRADES.plating.cost[0]) / 2);
  assert.equal(sellValue(a), expected);
  const before = s.cogs;
  const r = sellCreature(s, a.uid);
  assert.equal(r.value, expected);
  assert.equal(s.cogs, before + expected);
  assert.equal(s.active, b.uid);
});

test('ownedBlueprint_boughtAgain_isRefused', () => {
  const s = rich(500);
  assert.ok(buyBlueprint(s, 'pelletpopper').ok);
  assert.equal(s.cogs, 500 - WEAPONS.pelletpopper.cost);
  assert.equal(buyBlueprint(s, 'pelletpopper').ok, false);
  assert.equal(s.cogs, 500 - WEAPONS.pelletpopper.cost);
});

test('missingBlueprint_gadgetFitted_isRefusedUntilBought', () => {
  const s = rich();
  const e = buyCreature(s, 'clawcrank').entry;
  assert.equal(equipWeapon(s, e.uid, 1, 'sparkcoil').ok, false);
  buyBlueprint(s, 'sparkcoil');
  assert.ok(equipWeapon(s, e.uid, 1, 'sparkcoil').ok);
  assert.deepEqual(e.weapons, ['snapjaws', 'sparkcoil']);
});

test('gadgetInOneSlot_fittedToOther_slotsSwap', () => {
  const s = rich();
  const e = buyCreature(s, 'clawcrank').entry;
  buyBlueprint(s, 'buzzsaw');
  equipWeapon(s, e.uid, 1, 'buzzsaw');
  equipWeapon(s, e.uid, 0, 'buzzsaw');
  assert.deepEqual(e.weapons, ['buzzsaw', 'snapjaws']);
});

test('bothSlotsEmptied_saved_snapJawsStaysFitted', () => {
  const s = rich();
  const e = buyCreature(s, 'clawcrank').entry;
  equipWeapon(s, e.uid, 0, null);
  assert.deepEqual(e.weapons, ['snapjaws', null]);
});

test('upgradeBoughtRepeatedly_pricesRise_stopsAtLevelThree', () => {
  const s = rich();
  const e = buyCreature(s, 'brassback').entry;
  const prices = [];
  for (let i = 0; i < 3; i++) {
    prices.push(upgradePrice(e, 'plating'));
    assert.ok(buyUpgrade(s, e.uid, 'plating').ok);
  }
  assert.deepEqual(prices, UPGRADES.plating.cost);
  assert.equal(upgradePrice(e, 'plating'), null);
  assert.equal(buyUpgrade(s, e.uid, 'plating').ok, false);
});

test('fittedUpgrades_statsWorkedOut_numbersRise', () => {
  const base = { creature: 'gearhog', upgrades: {}, level: 1 };
  const up = { creature: 'gearhog', upgrades: { plating: 2, frame: 1, gearbox: 3, mainspring: 1 }, level: 1 };
  const a = creatureStats(base);
  const b = creatureStats(up);
  assert.equal(b.armor, a.armor + 4);
  assert.equal(b.maxHp, Math.round(CREATURES.gearhog.hp * 1.12));
  assert.equal(b.speed, Math.round(CREATURES.gearhog.speed * 1.24));
  assert.equal(b.maxTension, a.maxTension + 15);
  assert.ok(b.regen > a.regen);
});

test('higherLevel_statsWorkedOut_fivePercentMorePerLevel', () => {
  const s1 = creatureStats({ creature: 'tinhopper', level: 1 });
  const s3 = creatureStats({ creature: 'tinhopper', level: 3 });
  assert.equal(s3.maxHp, Math.round(CREATURES.tinhopper.hp * 1.1));
  assert.ok(Math.abs(s3.damageMult - 1.1) < 1e-9);
  assert.equal(s1.damageMult, 1);
});

test('eachCreature_statsWorkedOut_hasOwnTrait', () => {
  assert.equal(creatureStats({ creature: 'clawcrank' }).meleeMult, 1.25);
  assert.equal(creatureStats({ creature: 'gearhog' }).ramMult, 2);
  assert.equal(creatureStats({ creature: 'tinhopper' }).dashDiscount, 0.5);
  assert.equal(creatureStats({ creature: 'sprocketowl' }).hover, true);
  assert.equal(creatureStats({ creature: 'brassback' }).steady, true);
  assert.ok(creatureStats({ creature: 'boilerbull' }).regen > creatureStats({ creature: 'brassback' }).regen);
});

test('armoredTarget_hit_damageReducedButNotBelowFortyPercent', () => {
  assert.equal(applyArmor(100, 0), 100);
  assert.equal(applyArmor(100, 5), 80);
  assert.equal(applyArmor(100, 40), 40);
});

test('newWorkshop_leaguesChecked_onlyTinOpenUntilWon', () => {
  const s = newGame();
  assert.equal(leagueUnlocked(s, 0), true);
  assert.equal(leagueUnlocked(s, 1), false);
  beatLeague(s, 0);
  assert.equal(leagueUnlocked(s, 1), true);
  assert.equal(leagueUnlocked(s, 2), false);
});

test('leagueRivals_beatenInOrder_openOneAtATimeAndStayForRematch', () => {
  const s = newGame();
  assert.equal(rivalStatus(s, 0, 0), 'open');
  assert.equal(rivalStatus(s, 0, 1), 'locked');
  s.beaten.tin1 = true;
  assert.equal(rivalStatus(s, 0, 0), 'beaten');
  assert.equal(rivalStatus(s, 0, 1), 'open');
  assert.equal(rivalStatus(s, 1, 0), 'locked');
});

test('rival_foughtFirstTimeOrRematch_feeOnlyOnFirstTry', () => {
  const s = rich(500);
  beatLeague(s, 0);
  assert.equal(entryFee(s, 'brass1'), LEAGUES[1].entry);
  s.beaten.brass1 = true;
  assert.equal(entryFee(s, 'brass1'), 0);
  assert.equal(payEntry(s, 'brass2'), LEAGUES[1].entry);
  assert.equal(s.cogs, 500 - LEAGUES[1].entry);
});

test('fightRequested_missingCreatureRivalOrFee_isRefused', () => {
  const s = newGame();
  assert.equal(canFight(s, 1, 'tin1').ok, false);
  const e = buyCreature(s, 'tinhopper').entry;
  assert.ok(canFight(s, e.uid, 'tin1').ok);
  assert.equal(canFight(s, e.uid, 'tin2').ok, false);
  beatLeague(s, 0);
  s.cogs = 0;
  assert.equal(canFight(s, e.uid, 'brass1').ok, false);
  assert.equal(canFight(s, e.uid, 'nobody').ok, false);
});

test('newRival_beaten_paysFullPurseAndMarksBeaten', () => {
  const s = newGame();
  const e = buyCreature(s, 'tinhopper').entry;
  const before = s.cogs;
  const res = applyResult(s, e.uid, 'tin1', true, 15);
  assert.equal(res.prize, LEAGUES[0].rivals[0].purse);
  assert.equal(res.extra, 15);
  assert.equal(s.cogs, before + res.prize + 15);
  assert.equal(s.beaten.tin1, true);
  assert.equal(e.wins, 1);
  assert.equal(s.record.wins, 1);
});

test('beatenRival_beatenAgain_paysHalfPurse', () => {
  const s = newGame();
  s.beaten.tin1 = true;
  assert.equal(purse(s, 'tin1', true), Math.floor(LEAGUES[0].rivals[0].purse / 2));
});

test('leagueFight_lost_paysConsolationAndExperience', () => {
  const s = newGame();
  const e = buyCreature(s, 'tinhopper').entry;
  const res = applyResult(s, e.uid, 'tin1', false);
  assert.equal(res.prize, 10);
  assert.ok(res.xp > 0);
  assert.equal(e.losses, 1);
  assert.ok(!s.beaten.tin1);
});

test('leagueFight_leftEarly_paysNothingAndNoExperience', () => {
  const s = newGame();
  const e = buyCreature(s, 'tinhopper').entry;
  const before = s.cogs;
  const res = applyResult(s, e.uid, 'tin1', true, 30, true);
  assert.equal(res.prize, 0);
  assert.equal(res.extra, 0);
  assert.equal(res.xp, 0);
  assert.equal(s.cogs, before);
  assert.equal(e.losses, 1);
});

test('lastRivalOfLeague_beaten_leagueWonAndNextOpens', () => {
  const s = newGame();
  const e = buyCreature(s, 'tinhopper').entry;
  for (const r of LEAGUES[0].rivals.slice(0, 3)) s.beaten[r.id] = true;
  const res = applyResult(s, e.uid, 'tin4', true);
  assert.equal(res.leagueDone, true);
  assert.equal(leagueUnlocked(s, 1), true);
});

test('goldGalaChampion_beaten_playerBecomesChampion', () => {
  const s = newGame();
  const e = buyCreature(s, 'tinhopper').entry;
  for (let i = 0; i < 4; i++) beatLeague(s, i);
  delete s.beaten.gold4;
  applyResult(s, e.uid, 'gold4', true);
  assert.equal(s.record.champion, true);
});

test('experienceEarned_added_levelsRiseAndStopAtTop', () => {
  const e = { level: 1, xp: 0 };
  assert.equal(addXp(e, LEVEL_XP[0]), 1);
  assert.equal(e.level, 2);
  assert.equal(e.xp, 0);
  addXp(e, 100000);
  assert.equal(e.level, MAX_LEVEL);
  assert.equal(e.xp, 0);
});

test('savedWorkshop_readBack_isUnchanged', () => {
  const s = rich(777);
  const e = buyCreature(s, 'sprocketowl', 'Hooty').entry;
  buyBlueprint(s, 'rivetlauncher');
  equipWeapon(s, e.uid, 1, 'rivetlauncher');
  buyUpgrade(s, e.uid, 'gearbox');
  s.beaten.tin1 = true;
  const back = deserialize(serialize(s));
  assert.deepEqual(back, s);
});

test('brokenSave_readBack_isIgnored', () => {
  assert.equal(deserialize('not json'), null);
  assert.equal(deserialize('{"version":99}'), null);
  assert.equal(deserialize('null'), null);
});

test('tamperedSave_readBack_isCleanedUp', () => {
  const text = JSON.stringify({
    version: 1, cogs: -50, blueprints: ['laser', 'buzzsaw'], beaten: { tin1: true, fake: true },
    stable: [
      { uid: 3, creature: 'dragon', name: 'X' },
      { uid: 4, creature: 'tinhopper', name: '<b>Evil</b>', weapons: ['laser', 'pelletpopper'], upgrades: { plating: 99 }, level: 42 }
    ],
    active: 3, nextUid: 1
  });
  const s = deserialize(text);
  assert.equal(s.cogs, 0);
  assert.deepEqual(s.blueprints, ['snapjaws', 'buzzsaw']);
  assert.deepEqual(s.beaten, { tin1: true });
  assert.equal(s.stable.length, 1);
  const e = s.stable[0];
  assert.equal(e.name, 'bEvil/b');
  assert.deepEqual(e.weapons, ['snapjaws', null]);
  assert.equal(e.upgrades.plating, 3);
  assert.equal(e.level, MAX_LEVEL);
  assert.equal(s.active, 4);
  assert.equal(s.nextUid, 5);
});

test('creatureName_entered_isTrimmedAndStripped', () => {
  assert.equal(cleanName('  <Rusty>  Bolt  '), 'Rusty Bolt');
  assert.equal(cleanName('a'.repeat(40)).length, 16);
  assert.equal(cleanName(42), '');
  const s = newGame();
  const e = buyCreature(s, 'tinhopper', 'Old').entry;
  assert.equal(renameCreature(s, e.uid, '   ').ok, false);
  assert.ok(renameCreature(s, e.uid, 'New').ok);
  assert.equal(e.name, 'New');
});

test('leagueData_checked_rivalsUseRealCreaturesGadgetsAndArenas', () => {
  for (const lg of LEAGUES) {
    assert.ok(ARENAS[lg.arena], lg.arena);
    assert.equal(lg.rivals.length, 4);
    assert.ok(lg.rivals[3].champion);
    for (const r of lg.rivals) {
      assert.ok(CREATURES[r.creature], r.id);
      for (const w of r.weapons) if (w) assert.ok(WEAPONS[w], r.id + ' ' + w);
      assert.ok(findRival(r.id));
      const entry = rivalEntry(r);
      assert.ok(creatureStats(entry).maxHp > 0);
    }
  }
});

test('laterLeague_comparedToEarlier_paysAndCostsMore', () => {
  for (let i = 1; i < LEAGUES.length; i++) {
    assert.ok(LEAGUES[i].entry > LEAGUES[i - 1].entry);
    assert.ok(LEAGUES[i].rivals[0].purse > LEAGUES[i - 1].rivals[0].purse);
  }
});

test('versusPick_built_isLevelThreeWithOneOfEachUpgrade', () => {
  const e = versusEntry('boilerbull', 'buzzsaw', null);
  assert.equal(e.level, 3);
  assert.deepEqual(e.upgrades, { plating: 1, frame: 1, gearbox: 1, mainspring: 1 });
  assert.deepEqual(e.weapons, ['buzzsaw', null]);
});
