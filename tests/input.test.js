import test from 'node:test';
import assert from 'node:assert/strict';
import { KEYMAP, keysToInput, mergeInputs, padToInput } from '../src/input.js';

test('twoPlayerKeyMaps_compared_shareNoKeys', () => {
  const p1 = Object.values(KEYMAP.p1).flat();
  const p2 = Object.values(KEYMAP.p2).flat();
  for (const k of p1) assert.ok(!p2.includes(k), k);
});

test('twoPlayerKeys_wasdAndArrowsHeld_eachMovesOwnPlayer', () => {
  const down = new Set(['KeyD', 'ArrowUp']);
  assert.deepEqual(keysToInput(down, KEYMAP.p1), { mx: 1, my: 0, fire0: false, fire1: false });
  assert.deepEqual(keysToInput(down, KEYMAP.p2), { mx: 0, my: -1, fire0: false, fire1: false });
});

test('twoMoveKeys_heldTogether_diagonalIsNotFaster', () => {
  const i = keysToInput(new Set(['KeyW', 'KeyD']), KEYMAP.solo);
  assert.ok(Math.abs(Math.hypot(i.mx, i.my) - 1) < 1e-9);
});

test('onePlayerFight_eitherKeySetUsed_movesAndFires', () => {
  assert.equal(keysToInput(new Set(['ArrowLeft']), KEYMAP.solo).mx, -1);
  assert.equal(keysToInput(new Set(['Space']), KEYMAP.solo).fire0, true);
  assert.equal(keysToInput(new Set(['KeyK']), KEYMAP.solo).fire1, true);
});

test('playerTwo_pressesEnterAndRightShift_firesBothGadgets', () => {
  const i = keysToInput(new Set(['Enter', 'ShiftRight']), KEYMAP.p2);
  assert.equal(i.fire0, true);
  assert.equal(i.fire1, true);
  assert.equal(keysToInput(new Set(['Enter']), KEYMAP.p1).fire0, false);
});

test('severalInputs_merged_clampSpeedAndKeepAim', () => {
  const m = mergeInputs({ mx: 1, my: 0 }, { mx: 1, my: 1, fire1: true, aim: 2 }, null);
  assert.ok(Math.hypot(m.mx, m.my) <= 1.0001);
  assert.equal(m.fire1, true);
  assert.equal(m.aim, 2);
});

test('gamepad_sticksAndButtonsUsed_deadZoneAndDpadWork', () => {
  const pad = (axes, pressed = []) => ({ axes, buttons: Array.from({ length: 16 }, (_, i) => ({ pressed: pressed.includes(i) })) });
  assert.equal(padToInput(pad([0.1, -0.1, 0, 0])).mx, 0);
  assert.equal(padToInput(pad([0.8, 0, 0, 0])).mx, 0.8);
  assert.equal(padToInput(pad([0, 0, 0, 0], [14])).mx, -1);
  assert.equal(padToInput(pad([0, 0, 0, 0], [0])).fire0, true);
  assert.equal(padToInput(pad([0, 0, 0, 0], [1])).fire1, true);
  assert.ok(Math.abs(padToInput(pad([0, 0, 0, 1])).aim - Math.PI / 2) < 1e-9);
  assert.equal(padToInput(null), null);
});
