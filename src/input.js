// Cogwild controls: keyboard, mouse, touch pad and gamepads, turned into {mx, my, fire0, fire1, aim}.

// Key layouts. In a one-player fight every key below works for player one.
export const KEYMAP = {
  p1: { up: ['KeyW'], down: ['KeyS'], left: ['KeyA'], right: ['KeyD'], fire0: ['KeyF', 'KeyC'], fire1: ['KeyG', 'KeyV'] },
  p2: { up: ['ArrowUp'], down: ['ArrowDown'], left: ['ArrowLeft'], right: ['ArrowRight'], fire0: ['Enter', 'Period', 'Numpad0'], fire1: ['ShiftRight', 'Slash', 'NumpadDecimal'] },
  solo: {
    up: ['KeyW', 'ArrowUp'], down: ['KeyS', 'ArrowDown'], left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'],
    fire0: ['Space', 'KeyJ', 'KeyF', 'Enter', 'Numpad0'], fire1: ['KeyK', 'KeyG', 'ShiftLeft', 'ShiftRight']
  }
};

// Pure helper so tests can check the mapping without a browser.
export function keysToInput(down, map) {
  const any = (codes) => codes.some(c => down.has(c));
  let mx = (any(map.right) ? 1 : 0) - (any(map.left) ? 1 : 0);
  let my = (any(map.down) ? 1 : 0) - (any(map.up) ? 1 : 0);
  if (mx && my) { mx *= Math.SQRT1_2; my *= Math.SQRT1_2; }
  return { mx, my, fire0: any(map.fire0), fire1: any(map.fire1) };
}

export function mergeInputs(...list) {
  const out = { mx: 0, my: 0, fire0: false, fire1: false };
  for (const i of list) {
    if (!i) continue;
    out.mx += i.mx || 0;
    out.my += i.my || 0;
    out.fire0 = out.fire0 || !!i.fire0;
    out.fire1 = out.fire1 || !!i.fire1;
    if (typeof i.aim === 'number') out.aim = i.aim;
  }
  const m = Math.hypot(out.mx, out.my);
  if (m > 1) { out.mx /= m; out.my /= m; }
  return out;
}

const DEAD = 0.25;

export function padToInput(pad) {
  if (!pad) return null;
  const ax = pad.axes || [];
  let mx = Math.abs(ax[0] || 0) > DEAD ? ax[0] : 0;
  let my = Math.abs(ax[1] || 0) > DEAD ? ax[1] : 0;
  const btn = (i) => !!(pad.buttons[i] && pad.buttons[i].pressed);
  if (btn(14)) mx = -1;
  if (btn(15)) mx = 1;
  if (btn(12)) my = -1;
  if (btn(13)) my = 1;
  const out = { mx, my, fire0: btn(0) || btn(7), fire1: btn(1) || btn(2) || btn(6), start: btn(9) };
  const rx = ax[2] || 0;
  const ry = ax[3] || 0;
  if (Math.hypot(rx, ry) > 0.45) out.aim = Math.atan2(ry, rx);
  return out;
}

export class Controls {
  constructor() {
    this.down = new Set();
    this.pressed = new Set();
    this.mouse = { x: 0, y: 0, moved: -1e9, b0: false, b2: false };
    this.touch = { active: false, mx: 0, my: 0, fire0: false, fire1: false };
    this.canvas = null;
    window.addEventListener('keydown', (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code) && this.inGame) e.preventDefault();
      if (!this.down.has(e.code)) this.pressed.add(e.code);
      this.down.add(e.code);
    });
    window.addEventListener('keyup', (e) => this.down.delete(e.code));
    window.addEventListener('blur', () => { this.down.clear(); this.mouse.b0 = this.mouse.b2 = false; });
  }

  attachCanvas(canvas, worldW, worldH) {
    this.canvas = canvas;
    const pos = (e) => {
      const r = canvas.getBoundingClientRect();
      this.mouse.x = (e.clientX - r.left) / r.width * worldW;
      this.mouse.y = (e.clientY - r.top) / r.height * worldH;
    };
    canvas.addEventListener('mousemove', (e) => { pos(e); this.mouse.moved = performance.now(); });
    canvas.addEventListener('mousedown', (e) => {
      pos(e);
      this.mouse.moved = performance.now();
      if (e.button === 0) this.mouse.b0 = true;
      if (e.button === 2) this.mouse.b2 = true;
    });
    window.addEventListener('mouseup', (e) => {
      if (e.button === 0) this.mouse.b0 = false;
      if (e.button === 2) this.mouse.b2 = false;
    });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  attachTouchPad(root) {
    const stick = root.querySelector('.stick');
    const knob = root.querySelector('.knob');
    const b0 = root.querySelector('.tbtn.a');
    const b1 = root.querySelector('.tbtn.b');
    let stickId = null;
    const moveStick = (x, y) => {
      const r = stick.getBoundingClientRect();
      const cx = r.left + r.width / 2;
      const cy = r.top + r.height / 2;
      let dx = (x - cx) / (r.width / 2);
      let dy = (y - cy) / (r.height / 2);
      const m = Math.hypot(dx, dy);
      if (m > 1) { dx /= m; dy /= m; }
      this.touch.mx = Math.abs(dx) > 0.15 ? dx : 0;
      this.touch.my = Math.abs(dy) > 0.15 ? dy : 0;
      knob.style.transform = `translate(${dx * 35}px, ${dy * 35}px)`;
    };
    const endStick = () => {
      stickId = null;
      this.touch.mx = 0; this.touch.my = 0;
      knob.style.transform = '';
    };
    stick.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      stickId = e.pointerId;
      stick.setPointerCapture(e.pointerId);
      this.touch.active = true;
      moveStick(e.clientX, e.clientY);
    });
    stick.addEventListener('pointermove', (e) => { if (e.pointerId === stickId) moveStick(e.clientX, e.clientY); });
    stick.addEventListener('pointerup', endStick);
    stick.addEventListener('pointercancel', endStick);
    const hold = (el, key) => {
      el.addEventListener('pointerdown', (e) => { e.preventDefault(); this.touch[key] = true; this.touch.active = true; el.classList.add('on'); });
      const off = () => { this.touch[key] = false; el.classList.remove('on'); };
      el.addEventListener('pointerup', off);
      el.addEventListener('pointercancel', off);
      el.addEventListener('pointerleave', off);
    };
    hold(b0, 'fire0');
    hold(b1, 'fire1');
  }

  consumePressed(code) {
    const had = this.pressed.has(code);
    this.pressed.delete(code);
    return had;
  }

  clearPressed() {
    this.pressed.clear();
  }

  pads() {
    const list = navigator.getGamepads ? Array.from(navigator.getGamepads()).filter(Boolean) : [];
    return list;
  }

  // mode: 'solo' (one human) or 'duo' (two humans). Returns [p0, p1] for human slots.
  read(mode, fighter0) {
    const pads = this.pads();
    if (mode === 'duo') {
      return [
        mergeInputs(keysToInput(this.down, KEYMAP.p1), padToInput(pads[0])),
        mergeInputs(keysToInput(this.down, KEYMAP.p2), padToInput(pads[1]))
      ];
    }
    const parts = [keysToInput(this.down, KEYMAP.solo), padToInput(pads[0]), this.touch];
    const out = mergeInputs(...parts);
    out.fire0 = out.fire0 || this.mouse.b0;
    out.fire1 = out.fire1 || this.mouse.b2;
    if (fighter0 && performance.now() - this.mouse.moved < 1500 && typeof out.aim !== 'number') {
      out.aim = Math.atan2(this.mouse.y - fighter0.y, this.mouse.x - fighter0.x);
    }
    return [out, null];
  }

  startPressed() {
    return this.pads().some(p => p.buttons[9] && p.buttons[9].pressed);
  }
}
