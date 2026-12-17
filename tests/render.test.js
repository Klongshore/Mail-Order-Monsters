import test from 'node:test';
import assert from 'node:assert/strict';
import { CREATURE_ORDER, ARENA_ORDER, WEAPON_ORDER } from '../src/data.js';
import { versusEntry } from '../src/rules.js';
import { createBattle, step, fire } from '../src/sim.js';
import { drawBattle, drawCreatureShape, drawPortrait } from '../src/render.js';

// A stand-in for a canvas 2D context that accepts every call.
function fakeContext() {
  const calls = { n: 0 };
  const ctx = new Proxy({ calls }, {
    get(t, k) {
      if (k in t) return t[k];
      return () => { calls.n++; return { addColorStop() {} }; };
    },
    set(t, k, v) { t[k] = v; return true; }
  });
  return ctx;
}

test('eachCreature_drawn_drawsWithoutErrors', () => {
  for (const id of CREATURE_ORDER) {
    const ctx = fakeContext();
    drawCreatureShape(ctx, id, 20, { walk: 1, spin: 2, time: 3 });
    assert.ok(ctx.calls.n > 10, id);
  }
});

test('portraitCanvas_painted_drawsCreature', () => {
  const ctx = fakeContext();
  const canvas = { width: 120, height: 120, getContext: () => ctx };
  drawPortrait(canvas, 'gearhog', 1, '#fff');
  assert.ok(ctx.calls.n > 10);
});

test('eachArena_midFightWithEveryGadget_drawsWithoutErrors', () => {
  for (const arenaId of ARENA_ORDER) {
    for (let i = 0; i < WEAPON_ORDER.length; i += 2) {
      const a = versusEntry(CREATURE_ORDER[i % CREATURE_ORDER.length], WEAPON_ORDER[i], WEAPON_ORDER[i + 1] || null);
      const b = versusEntry(CREATURE_ORDER[(i + 3) % CREATURE_ORDER.length], 'snapjaws', null);
      const battle = createBattle({ arenaId, a, b, seed: i + 1 });
      battle.fighters[1].x = battle.fighters[0].x + 60;
      for (let s = 0; s < 120; s++) {
        fire(battle, battle.fighters[0], 0);
        fire(battle, battle.fighters[0], 1);
        step(battle, 1 / 60, [{ mx: 0.5, my: 0.2 }, { mx: -0.5, my: 0 }]);
        if (s % 20 === 0) {
          const ctx = fakeContext();
          drawBattle(ctx, battle, { shake: 3, labels: ['A', 'B'], banner: 'Go', subBanner: 'x' });
          assert.ok(ctx.calls.n > 50);
        }
      }
    }
  }
});
