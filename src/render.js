// Cogwild drawing: arenas, clockwork creatures, shots, effects and the battle HUD.
import { ARENA_W, ARENA_H, CREATURES, WEAPONS } from './data.js';
import { pendulumEnds, ventActive } from './sim.js';

export const SIDE_COLORS = ['#ffcf4a', '#57d4ff'];

function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  let r = (n >> 16) & 255;
  let g = (n >> 8) & 255;
  let b = n & 255;
  const f = (c) => Math.max(0, Math.min(255, Math.round(amt < 0 ? c * (1 + amt) : c + (255 - c) * amt)));
  r = f(r); g = f(g); b = f(b);
  return '#' + ((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1);
}

function ellipse(ctx, x, y, rx, ry, rot = 0) {
  ctx.beginPath();
  ctx.ellipse(x, y, Math.max(0.1, rx), Math.max(0.1, ry), rot, 0, Math.PI * 2);
}

function rivets(ctx, pts, r) {
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  for (const [x, y] of pts) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawKey(ctx, x, y, r, spin) {
  // A wind-up key seen from above, spinning on its shaft.
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = '#3b2f22';
  ctx.lineWidth = Math.max(1.5, r * 0.12);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(-r * 0.55, 0);
  ctx.stroke();
  const w = Math.abs(Math.cos(spin)) * r * 0.45 + 1.5;
  ctx.fillStyle = '#e8c15a';
  ctx.strokeStyle = '#6b4f1a';
  ctx.lineWidth = 1.2;
  ellipse(ctx, -r * 0.62, -w * 0.55, r * 0.16, w * 0.5);
  ctx.fill(); ctx.stroke();
  ellipse(ctx, -r * 0.62, w * 0.55, r * 0.16, w * 0.5);
  ctx.fill(); ctx.stroke();
  ctx.restore();
}

function legs(ctx, count, r, spread, len, phase, color) {
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(2, r * 0.14);
  ctx.lineCap = 'round';
  for (let i = 0; i < count; i++) {
    const t = count === 1 ? 0 : i / (count - 1) - 0.5;
    const along = t * spread;
    const swing = Math.sin(phase + i * 2.1) * r * 0.25;
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(along, s * r * 0.5);
      ctx.lineTo(along + swing * s, s * (r * 0.5 + len));
      ctx.stroke();
    }
  }
}

// Draw one creature at the origin facing +x. state: {walk, spin, hover, steam, flash}
export function drawCreatureShape(ctx, creatureId, r, state = {}) {
  const def = CREATURES[creatureId];
  const base = def.color;
  const dark = shade(base, -0.4);
  const light = shade(base, 0.35);
  const acc = def.accent;
  const phase = state.walk || 0;
  const spin = state.spin || 0;
  ctx.lineJoin = 'round';
  switch (creatureId) {
    case 'tinhopper': {
      const hop = Math.abs(Math.sin(phase * 1.2)) * r * 0.12;
      legs(ctx, 2, r, r * 1.2, r * 0.35, phase * 1.2, dark);
      // Big hind feet.
      ctx.fillStyle = dark;
      ellipse(ctx, -r * 0.7, -r * 0.62, r * 0.42, r * 0.18); ctx.fill();
      ellipse(ctx, -r * 0.7, r * 0.62, r * 0.42, r * 0.18); ctx.fill();
      ctx.fillStyle = base;
      ctx.strokeStyle = dark;
      ctx.lineWidth = 2;
      ellipse(ctx, -r * 0.1, 0, r * 1.05 + hop, r * 0.72); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(-r * 1.1, 0, r * 0.28, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = light;
      ctx.beginPath(); ctx.arc(r * 0.78, 0, r * 0.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      // Long ears lying back.
      ctx.fillStyle = base;
      ellipse(ctx, r * 0.25, -r * 0.35, r * 0.62, r * 0.17, -0.35); ctx.fill(); ctx.stroke();
      ellipse(ctx, r * 0.25, r * 0.35, r * 0.62, r * 0.17, 0.35); ctx.fill(); ctx.stroke();
      ctx.fillStyle = acc;
      ellipse(ctx, r * 0.25, -r * 0.35, r * 0.42, r * 0.07, -0.35); ctx.fill();
      ellipse(ctx, r * 0.25, r * 0.35, r * 0.42, r * 0.07, 0.35); ctx.fill();
      ctx.fillStyle = '#20252b';
      ctx.beginPath(); ctx.arc(r * 0.98, -r * 0.2, r * 0.09, 0, Math.PI * 2); ctx.arc(r * 0.98, r * 0.2, r * 0.09, 0, Math.PI * 2); ctx.fill();
      rivets(ctx, [[-r * 0.4, -r * 0.35], [-r * 0.4, r * 0.35], [0.1 * r, 0]], r * 0.07);
      drawKey(ctx, -r * 0.5, 0, r, spin);
      break;
    }
    case 'clawcrank': {
      legs(ctx, 3, r, r * 0.9, r * 0.55, phase * 1.6, dark);
      // Claws forward.
      ctx.strokeStyle = dark;
      ctx.lineWidth = r * 0.18;
      ctx.beginPath(); ctx.moveTo(r * 0.4, -r * 0.6); ctx.lineTo(r * 1.0, -r * 0.75); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(r * 0.4, r * 0.6); ctx.lineTo(r * 1.0, r * 0.75); ctx.stroke();
      const snap = (Math.sin(phase * 2) + 1) * 0.18;
      for (const s of [-1, 1]) {
        ctx.fillStyle = acc;
        ctx.strokeStyle = dark;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.ellipse(r * 1.2, s * r * 0.8, r * 0.42, r * 0.26, s * (0.3 + snap), 0, Math.PI * 2);
        ctx.fill(); ctx.stroke();
        ctx.fillStyle = shade(acc, -0.2);
        ctx.beginPath();
        ctx.ellipse(r * 1.35, s * r * 0.62, r * 0.3, r * 0.14, s * (-0.4 - snap), 0, Math.PI * 2);
        ctx.fill(); ctx.stroke();
      }
      ctx.fillStyle = base;
      ctx.strokeStyle = dark;
      ctx.lineWidth = 2;
      ellipse(ctx, 0, 0, r * 0.82, r * 1.02); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = light;
      ctx.beginPath(); ctx.arc(-r * 0.2, 0, r * 0.55, -1.2, 1.2); ctx.stroke();
      // Eye stalks.
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.arc(r * 0.75, -r * 0.25, r * 0.16, 0, Math.PI * 2); ctx.arc(r * 0.75, r * 0.25, r * 0.16, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#111';
      ctx.beginPath(); ctx.arc(r * 0.8, -r * 0.25, r * 0.07, 0, Math.PI * 2); ctx.arc(r * 0.8, r * 0.25, r * 0.07, 0, Math.PI * 2); ctx.fill();
      rivets(ctx, [[-r * 0.5, -r * 0.5], [-r * 0.5, r * 0.5], [r * 0.2, -r * 0.7], [r * 0.2, r * 0.7]], r * 0.07);
      drawKey(ctx, -r * 0.55, 0, r, spin);
      break;
    }
    case 'brassback': {
      legs(ctx, 3, r, r * 1.0, r * 0.3, phase * 1.4, dark);
      ctx.fillStyle = dark;
      ctx.beginPath(); ctx.arc(r * 0.95, 0, r * 0.38, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = acc;
      ctx.beginPath(); ctx.arc(r * 1.12, -r * 0.16, r * 0.1, 0, Math.PI * 2); ctx.arc(r * 1.12, r * 0.16, r * 0.1, 0, Math.PI * 2); ctx.fill();
      // Antennae.
      ctx.strokeStyle = dark; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(r * 1.2, -r * 0.15); ctx.quadraticCurveTo(r * 1.6, -r * 0.3, r * 1.6, -r * 0.6); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(r * 1.2, r * 0.15); ctx.quadraticCurveTo(r * 1.6, r * 0.3, r * 1.6, r * 0.6); ctx.stroke();
      ctx.fillStyle = base;
      ctx.strokeStyle = dark;
      ctx.lineWidth = 2.5;
      ellipse(ctx, -r * 0.05, 0, r * 1.05, r * 0.88); ctx.fill(); ctx.stroke();
      ctx.fillStyle = light;
      ellipse(ctx, -r * 0.25, -r * 0.35, r * 0.45, r * 0.2, -0.2); ctx.fill();
      ctx.strokeStyle = dark; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(r * 0.95, 0); ctx.lineTo(-r * 1.05, 0); ctx.stroke();
      rivets(ctx, [[r * 0.45, -r * 0.45], [r * 0.45, r * 0.45], [-r * 0.5, -r * 0.55], [-r * 0.5, r * 0.55], [0, -r * 0.7], [0, r * 0.7]], r * 0.07);
      drawKey(ctx, -r * 0.55, 0, r, spin);
      break;
    }
    case 'gearhog': {
      legs(ctx, 2, r, r * 1.1, r * 0.4, phase * 1.5, dark);
      ctx.fillStyle = base;
      ctx.strokeStyle = dark;
      ctx.lineWidth = 2;
      ellipse(ctx, -r * 0.1, 0, r * 1.15, r * 0.78); ctx.fill(); ctx.stroke();
      // Gear-tooth ridge down the back.
      ctx.fillStyle = dark;
      for (let i = -3; i <= 2; i++) {
        ctx.beginPath();
        ctx.moveTo(i * r * 0.28, -r * 0.12);
        ctx.lineTo(i * r * 0.28 + r * 0.14, 0);
        ctx.lineTo(i * r * 0.28, r * 0.12);
        ctx.fill();
      }
      ctx.fillStyle = light;
      ctx.beginPath(); ctx.arc(r * 0.85, 0, r * 0.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = shade(base, -0.15);
      ellipse(ctx, r * 1.3, 0, r * 0.18, r * 0.28); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#222';
      ctx.beginPath(); ctx.arc(r * 1.33, -r * 0.1, r * 0.05, 0, Math.PI * 2); ctx.arc(r * 1.33, r * 0.1, r * 0.05, 0, Math.PI * 2); ctx.fill();
      // Tusks.
      ctx.fillStyle = acc;
      ctx.strokeStyle = shade(acc, -0.5);
      ctx.lineWidth = 1;
      for (const s of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(r * 1.1, s * r * 0.25);
        ctx.quadraticCurveTo(r * 1.55, s * r * 0.45, r * 1.5, s * r * 0.15);
        ctx.lineTo(r * 1.15, s * r * 0.15);
        ctx.fill(); ctx.stroke();
      }
      ctx.fillStyle = dark;
      ellipse(ctx, r * 0.6, -r * 0.48, r * 0.2, r * 0.12, -0.6); ctx.fill();
      ellipse(ctx, r * 0.6, r * 0.48, r * 0.2, r * 0.12, 0.6); ctx.fill();
      ctx.fillStyle = '#ffde9e';
      ctx.beginPath(); ctx.arc(r * 0.95, -r * 0.22, r * 0.08, 0, Math.PI * 2); ctx.arc(r * 0.95, r * 0.22, r * 0.08, 0, Math.PI * 2); ctx.fill();
      drawKey(ctx, -r * 0.75, 0, r, spin);
      break;
    }
    case 'sprocketowl': {
      const flap = Math.sin(phase * 3 + (state.time || 0) * 14) * 0.35;
      for (const s of [-1, 1]) {
        ctx.save();
        ctx.rotate(s * (0.1 + flap));
        ctx.fillStyle = shade(base, -0.15);
        ctx.strokeStyle = dark;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(r * 0.2, s * r * 0.4);
        ctx.quadraticCurveTo(-r * 0.2, s * r * 1.9, -r * 0.9, s * r * 1.5);
        ctx.lineTo(-r * 0.4, s * r * 0.5);
        ctx.closePath();
        ctx.fill(); ctx.stroke();
        ctx.strokeStyle = light;
        for (let i = 1; i <= 3; i++) {
          ctx.beginPath();
          ctx.moveTo(-r * 0.1 * i, s * r * 0.5);
          ctx.lineTo(-r * 0.25 * i, s * r * (0.8 + i * 0.22));
          ctx.stroke();
        }
        ctx.restore();
      }
      ctx.fillStyle = base;
      ctx.strokeStyle = dark;
      ctx.lineWidth = 2;
      ellipse(ctx, 0, 0, r * 0.95, r * 0.8); ctx.fill(); ctx.stroke();
      ctx.fillStyle = light;
      ctx.beginPath(); ctx.arc(r * 0.45, 0, r * 0.55, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      for (const s of [-1, 1]) {
        ctx.fillStyle = acc;
        ctx.beginPath(); ctx.arc(r * 0.6, s * r * 0.24, r * 0.22, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#1b1b1b';
        ctx.beginPath(); ctx.arc(r * 0.66, s * r * 0.24, r * 0.1, 0, Math.PI * 2); ctx.fill();
      }
      ctx.fillStyle = '#f1a33c';
      ctx.beginPath(); ctx.moveTo(r * 0.85, -r * 0.08); ctx.lineTo(r * 1.15, 0); ctx.lineTo(r * 0.85, r * 0.08); ctx.fill();
      // Little propeller on top instead of a key.
      ctx.save();
      ctx.translate(-r * 0.35, 0);
      ctx.rotate((state.time || 0) * 25);
      ctx.fillStyle = 'rgba(230,230,230,0.75)';
      ellipse(ctx, 0, 0, r * 0.6, r * 0.09); ctx.fill();
      ctx.restore();
      ctx.fillStyle = '#e8c15a';
      ctx.beginPath(); ctx.arc(-r * 0.35, 0, r * 0.1, 0, Math.PI * 2); ctx.fill();
      break;
    }
    case 'boilerbull': {
      legs(ctx, 2, r, r * 1.0, r * 0.35, phase * 1.2, dark);
      ctx.fillStyle = base;
      ctx.strokeStyle = shade(base, -0.55);
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(-r * 1.1, -r * 0.8, r * 1.9, r * 1.6, r * 0.45);
      else ctx.rect(-r * 1.1, -r * 0.8, r * 1.9, r * 1.6);
      ctx.fill(); ctx.stroke();
      ctx.strokeStyle = light; ctx.lineWidth = 1.5;
      for (let i = 0; i < 3; i++) {
        ctx.beginPath(); ctx.moveTo(-r * 0.75 + i * r * 0.45, -r * 0.7); ctx.lineTo(-r * 0.75 + i * r * 0.45, r * 0.7); ctx.stroke();
      }
      ctx.fillStyle = shade(base, 0.15);
      ctx.strokeStyle = shade(base, -0.55);
      ctx.beginPath(); ctx.arc(r * 0.95, 0, r * 0.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      // Horns.
      ctx.fillStyle = '#eee3c8';
      for (const s of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(r * 0.95, s * r * 0.35);
        ctx.quadraticCurveTo(r * 1.15, s * r * 1.05, r * 1.55, s * r * 0.85);
        ctx.quadraticCurveTo(r * 1.2, s * r * 0.75, r * 1.15, s * r * 0.3);
        ctx.fill();
      }
      ctx.fillStyle = acc;
      ctx.beginPath(); ctx.arc(r * 1.18, -r * 0.2, r * 0.09, 0, Math.PI * 2); ctx.arc(r * 1.18, r * 0.2, r * 0.09, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#f2b33d';
      ctx.beginPath(); ctx.arc(r * 1.4, 0, r * 0.12, -1.2, 1.2); ctx.lineWidth = 2; ctx.strokeStyle = '#f2b33d'; ctx.stroke();
      // Chimney.
      ctx.fillStyle = '#2a2f35';
      ctx.beginPath(); ctx.arc(-r * 0.45, 0, r * 0.3, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ff7b3b';
      ctx.beginPath(); ctx.arc(-r * 0.45, 0, r * 0.15, 0, Math.PI * 2); ctx.fill();
      const t = state.time || 0;
      for (let i = 0; i < 3; i++) {
        const k = ((t * 0.9 + i / 3) % 1);
        ctx.fillStyle = `rgba(220,220,220,${0.45 * (1 - k)})`;
        ctx.beginPath(); ctx.arc(-r * 0.45 - k * r * 1.4, (i - 1) * r * 0.15 * k, r * (0.2 + k * 0.4), 0, Math.PI * 2); ctx.fill();
      }
      rivets(ctx, [[-r * 0.95, -r * 0.6], [-r * 0.95, r * 0.6], [r * 0.5, -r * 0.6], [r * 0.5, r * 0.6]], r * 0.07);
      break;
    }
    default:
      ctx.fillStyle = base;
      ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
  }
}

// A portrait for menus, drawn onto a small canvas.
export function drawPortrait(canvas, creatureId, time = 0, sideColor = null) {
  const ctx = canvas.getContext('2d');
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);
  const r = Math.min(w, h) * 0.24;
  ctx.save();
  ctx.translate(w / 2 - r * 0.15, h / 2);
  if (sideColor) {
    ctx.strokeStyle = sideColor;
    ctx.lineWidth = 3;
    ellipse(ctx, r * 0.15, 0, r * 1.7, r * 1.5);
    ctx.stroke();
  }
  ctx.rotate(-Math.PI / 2 + Math.sin(time * 0.8) * 0.15);
  drawCreatureShape(ctx, creatureId, r, { walk: time * 4, spin: time * 3, time });
  ctx.restore();
}

function drawFloor(ctx, arena, time) {
  ctx.fillStyle = arena.floor;
  ctx.fillRect(0, 0, ARENA_W, ARENA_H);
  ctx.strokeStyle = arena.line;
  ctx.lineWidth = 2;
  for (let y = 40; y < ARENA_H; y += 40) {
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(ARENA_W, y); ctx.stroke();
  }
  ctx.lineWidth = 1;
  for (let row = 0; row < ARENA_H / 40; row++) {
    const off = (row % 2) * 120;
    for (let x = off; x < ARENA_W; x += 240) {
      ctx.beginPath(); ctx.moveTo(x, row * 40); ctx.lineTo(x, row * 40 + 40); ctx.stroke();
    }
  }
  // Rails round the edge.
  ctx.strokeStyle = '#2a1f17';
  ctx.lineWidth = 10;
  ctx.strokeRect(5, 5, ARENA_W - 10, ARENA_H - 10);
  ctx.strokeStyle = '#b88a3a';
  ctx.lineWidth = 3;
  ctx.strokeRect(9, 9, ARENA_W - 18, ARENA_H - 18);

  for (const o of arena.oil) {
    const g = ctx.createRadialGradient(o.x - o.r * 0.3, o.y - o.r * 0.3, 2, o.x, o.y, o.r);
    g.addColorStop(0, 'rgba(90,80,130,0.85)');
    g.addColorStop(0.5, 'rgba(20,20,28,0.9)');
    g.addColorStop(1, 'rgba(10,10,14,0.0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(o.x, o.y, o.r, 0, Math.PI * 2); ctx.fill();
  }
  for (const p of arena.pits) {
    ctx.fillStyle = '#0d0b0a';
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
    // Turning gear teeth round the rim.
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(time * 0.6);
    ctx.fillStyle = '#7a6a55';
    for (let i = 0; i < 16; i++) {
      ctx.rotate(Math.PI / 8);
      ctx.fillRect(p.r - 4, -4, 10, 8);
    }
    ctx.restore();
    ctx.strokeStyle = '#9b8566';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.stroke();
  }
}

function drawVents(ctx, b) {
  b.arena.vents.forEach(v => {
    ctx.fillStyle = '#2b2b2b';
    ctx.beginPath(); ctx.arc(v.x, v.y, v.r, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#777';
    ctx.lineWidth = 3;
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath();
      ctx.moveTo(v.x - v.r * 0.75, v.y + i * v.r * 0.3);
      ctx.lineTo(v.x + v.r * 0.75, v.y + i * v.r * 0.3);
      ctx.stroke();
    }
    const phase = ((b.time + v.offset) % v.every);
    if (phase > v.every - 0.8) {
      ctx.fillStyle = 'rgba(255,140,60,' + (0.3 * (1 - (v.every - phase) / 0.8)) + ')';
      ctx.beginPath(); ctx.arc(v.x, v.y, v.r, 0, Math.PI * 2); ctx.fill();
    }
    if (ventActive(b, v)) {
      for (let i = 0; i < 7; i++) {
        const a = i / 7 * Math.PI * 2 + b.time * 3;
        const k = phase / 0.6;
        ctx.fillStyle = `rgba(235,235,235,${0.55 * (1 - k)})`;
        ctx.beginPath();
        ctx.arc(v.x + Math.cos(a) * v.r * k, v.y + Math.sin(a) * v.r * k, v.r * (0.35 + k * 0.5), 0, Math.PI * 2);
        ctx.fill();
      }
    }
  });
}

function drawPosts(ctx, arena) {
  for (const p of arena.posts) {
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath(); ctx.arc(p.x + 4, p.y + 5, p.r, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#8f8a80';
    ctx.strokeStyle = '#3d3a35';
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = i / 6 * Math.PI * 2 + Math.PI / 6;
      ctx.lineTo(p.x + Math.cos(a) * p.r, p.y + Math.sin(a) * p.r);
    }
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#5e5a52';
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r * 0.45, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    ctx.beginPath(); ctx.arc(p.x - p.r * 0.3, p.y - p.r * 0.3, p.r * 0.2, 0, Math.PI * 2); ctx.fill();
  }
}

function drawPendulum(ctx, b) {
  const ends = pendulumEnds(b);
  if (!ends) return;
  const p = b.arena.pendulum;
  ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(0,0,0,0.35)';
  ctx.lineWidth = p.width + 4;
  ctx.beginPath(); ctx.moveTo(ends.x1 + 5, ends.y1 + 6); ctx.lineTo(ends.x2 + 5, ends.y2 + 6); ctx.stroke();
  ctx.strokeStyle = '#c9a54a';
  ctx.lineWidth = p.width;
  ctx.beginPath(); ctx.moveTo(ends.x1, ends.y1); ctx.lineTo(ends.x2, ends.y2); ctx.stroke();
  ctx.strokeStyle = '#6b5420';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(ends.x1, ends.y1); ctx.lineTo(ends.x2, ends.y2); ctx.stroke();
  for (const [x, y] of [[ends.x1, ends.y1], [ends.x2, ends.y2]]) {
    ctx.fillStyle = '#8c2f2f';
    ctx.beginPath(); ctx.arc(x, y, p.width * 0.9, 0, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = '#e8c15a';
  ctx.beginPath(); ctx.arc(p.x, p.y, 16, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#6b5420';
  ctx.beginPath(); ctx.arc(p.x, p.y, 6, 0, Math.PI * 2); ctx.fill();
}

function drawPickup(ctx, p, time) {
  const bob = Math.sin(time * 4 + p.x) * 2;
  ctx.save();
  ctx.translate(p.x, p.y + bob);
  ctx.fillStyle = 'rgba(255,255,200,0.18)';
  ctx.beginPath(); ctx.arc(0, 0, p.r + 6 + Math.sin(time * 6) * 2, 0, Math.PI * 2); ctx.fill();
  if (p.kind === 'oilcan') {
    ctx.fillStyle = '#d24b3c';
    ctx.fillRect(-8, -6, 14, 14);
    ctx.fillStyle = '#f0d36b';
    ctx.fillRect(-8, -2, 14, 4);
    ctx.strokeStyle = '#d24b3c';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(4, -6); ctx.lineTo(11, -12); ctx.stroke();
  } else if (p.kind === 'windkey') {
    drawKey(ctx, 8, 0, 18, time * 4);
    ctx.fillStyle = '#e8c15a';
    ctx.fillRect(-2, -2, 10, 4);
  } else {
    ctx.fillStyle = '#e8c15a';
    ctx.strokeStyle = '#7d5a17';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (let i = 0; i < 16; i++) {
      const a = i / 16 * Math.PI * 2 + time;
      const rr = i % 2 ? 7 : 10;
      ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
    }
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#7d5a17';
    ctx.beginPath(); ctx.arc(0, 0, 3, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

function drawMine(ctx, m, side) {
  ctx.save();
  ctx.translate(m.x, m.y);
  ctx.globalAlpha = m.arm > 0 ? 0.45 : 1;
  ctx.strokeStyle = SIDE_COLORS[side];
  ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.arc(0, 0, m.r + 2, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = '#cfd6dc';
  for (let i = 0; i < 5; i++) {
    const a = i * 1.26;
    const x = Math.cos(a) * m.r * 0.55;
    const y = Math.sin(a) * m.r * 0.55;
    ctx.beginPath();
    ctx.moveTo(x, y - 3.5); ctx.lineTo(x + 3, y + 2); ctx.lineTo(x - 3, y + 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawShot(ctx, s) {
  if (s.weapon === 'rivetlauncher') {
    ctx.fillStyle = 'rgba(255,120,40,0.35)';
    ctx.beginPath(); ctx.arc(s.x - s.vx * 0.02, s.y - s.vy * 0.02, s.r * 1.6, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ff6a2a';
    ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffd27a';
    ctx.beginPath(); ctx.arc(s.x, s.y, s.r * 0.45, 0, Math.PI * 2); ctx.fill();
  } else {
    ctx.fillStyle = '#ffe28a';
    ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = SIDE_COLORS[s.side];
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
}

function drawFighter(ctx, f, time) {
  const r = f.stats.radius;
  if (f.fall > 0) {
    // Shrinking spin down the pit.
    const k = f.fall;
    ctx.save();
    ctx.translate(f.fallX, f.fallY);
    ctx.scale(k, k);
    ctx.rotate(f.facing + (1 - k) * 8);
    drawCreatureShape(ctx, f.entry.creature, r, { walk: f.walk, spin: time * 6, time });
    ctx.restore();
    return;
  }
  const hover = f.stats.hover;
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ellipse(ctx, f.x + (hover ? 10 : 3), f.y + (hover ? 14 : 5), r * 1.1, r * 0.9);
  ctx.fill();
  ctx.strokeStyle = SIDE_COLORS[f.side];
  ctx.lineWidth = 3;
  ctx.globalAlpha = 0.85;
  ellipse(ctx, f.x, f.y, r * 1.35, r * 1.35);
  ctx.stroke();
  ctx.globalAlpha = 1;
  ctx.save();
  ctx.translate(f.x, f.y - (hover ? 4 : 0));
  ctx.rotate(f.facing);
  if (f.hp <= 0) ctx.globalAlpha = 0.6;
  if (f.shield > 0 && Math.floor(time * 12) % 2 === 0) ctx.globalAlpha = 0.4;
  const spinRate = 2 + (f.tension / f.stats.maxTension) * 6;
  drawCreatureShape(ctx, f.entry.creature, r, { walk: f.walk, spin: time * spinRate, time });
  if (f.flash > 0) {
    ctx.globalCompositeOperation = 'source-atop';
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    ctx.fillRect(-r * 2, -r * 2, r * 4, r * 4);
    ctx.globalCompositeOperation = 'source-over';
  }
  ctx.restore();
  ctx.globalAlpha = 1;
  if (f.stun > 0) {
    for (let i = 0; i < 3; i++) {
      const a = time * 6 + i * 2.1;
      ctx.fillStyle = '#ffe066';
      ctx.beginPath(); ctx.arc(f.x + Math.cos(a) * r, f.y - r - 6 + Math.sin(a) * 4, 3, 0, Math.PI * 2); ctx.fill();
    }
  }
  if (f.hp <= 0) {
    for (let i = 0; i < 4; i++) {
      const k = ((time * 0.7 + i / 4) % 1);
      ctx.fillStyle = `rgba(60,60,60,${0.5 * (1 - k)})`;
      ctx.beginPath(); ctx.arc(f.x + Math.sin(i * 3 + time) * 6, f.y - k * 50, 6 + k * 14, 0, Math.PI * 2); ctx.fill();
    }
  }
}

function drawEffect(ctx, e) {
  const k = e.t / e.life;
  switch (e.type) {
    case 'swipe': {
      ctx.strokeStyle = e.weapon === 'buzzsaw' ? `rgba(230,240,255,${1 - k})` : `rgba(255,255,255,${0.8 * (1 - k)})`;
      ctx.lineWidth = e.weapon === 'buzzsaw' ? 6 : 4;
      ctx.beginPath();
      ctx.arc(e.x, e.y, e.reach * (0.6 + k * 0.6), e.angle - e.arc / 2, e.angle + e.arc / 2);
      ctx.stroke();
      break;
    }
    case 'puff': {
      for (let i = 0; i < 9; i++) {
        const a = e.angle + (i / 8 - 0.5) * e.arc;
        const d = e.reach * k * (0.6 + (i % 3) * 0.2);
        ctx.fillStyle = `rgba(240,240,240,${0.6 * (1 - k)})`;
        ctx.beginPath(); ctx.arc(e.x + Math.cos(a) * d, e.y + Math.sin(a) * d, 8 + k * 18, 0, Math.PI * 2); ctx.fill();
      }
      break;
    }
    case 'zap': {
      ctx.strokeStyle = `rgba(140,220,255,${1 - k})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(e.x, e.y);
      const steps = 7;
      for (let i = 1; i < steps; i++) {
        const t = i / steps;
        const j = Math.sin(e.seed + i * 12.9 + e.t * 60) * 12;
        const nx = -(e.ty - e.y);
        const ny = e.tx - e.x;
        const nl = Math.hypot(nx, ny) || 1;
        ctx.lineTo(e.x + (e.tx - e.x) * t + nx / nl * j, e.y + (e.ty - e.y) * t + ny / nl * j);
      }
      ctx.lineTo(e.tx, e.ty);
      ctx.stroke();
      ctx.strokeStyle = `rgba(255,255,255,${1 - k})`;
      ctx.lineWidth = 1;
      ctx.stroke();
      break;
    }
    case 'fizzle':
    case 'spark': {
      ctx.strokeStyle = e.type === 'fizzle' ? `rgba(140,220,255,${1 - k})` : `rgba(255,230,140,${1 - k})`;
      ctx.lineWidth = 2;
      for (let i = 0; i < 6; i++) {
        const a = i * 1.05;
        ctx.beginPath();
        ctx.moveTo(e.x + Math.cos(a) * 3, e.y + Math.sin(a) * 3);
        ctx.lineTo(e.x + Math.cos(a) * (6 + k * 12), e.y + Math.sin(a) * (6 + k * 12));
        ctx.stroke();
      }
      break;
    }
    case 'burst': {
      ctx.strokeStyle = `rgba(230,230,230,${1 - k})`;
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(e.x, e.y, 6 + k * 26, 0, Math.PI * 2); ctx.stroke();
      break;
    }
    case 'dust': {
      for (let i = 0; i < 5; i++) {
        const a = e.angle + Math.PI + (i - 2) * 0.35;
        ctx.fillStyle = `rgba(200,180,150,${0.5 * (1 - k)})`;
        ctx.beginPath(); ctx.arc(e.x + Math.cos(a) * k * 30, e.y + Math.sin(a) * k * 30, 5 + k * 8, 0, Math.PI * 2); ctx.fill();
      }
      break;
    }
    case 'heal': {
      ctx.fillStyle = `rgba(120,255,150,${1 - k})`;
      for (let i = 0; i < 6; i++) {
        const a = i * 1.05 + e.t * 3;
        ctx.fillRect(e.x + Math.cos(a) * 20 - 2, e.y + Math.sin(a) * 20 - 6 - k * 20, 4, 12);
        ctx.fillRect(e.x + Math.cos(a) * 20 - 6, e.y + Math.sin(a) * 20 - 2 - k * 20, 12, 4);
      }
      break;
    }
    case 'pickup': {
      ctx.strokeStyle = `rgba(255,240,150,${1 - k})`;
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(e.x, e.y, 10 + k * 30, 0, Math.PI * 2); ctx.stroke();
      break;
    }
    case 'num': {
      ctx.font = 'bold 18px "Trebuchet MS", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = e.heal ? `rgba(130,255,150,${1 - k})` : `rgba(255,255,255,${1 - k})`;
      ctx.strokeStyle = `rgba(0,0,0,${0.7 * (1 - k)})`;
      ctx.lineWidth = 3;
      ctx.strokeText(String(e.value), e.x, e.y - k * 30);
      ctx.fillText(String(e.value), e.x, e.y - k * 30);
      break;
    }
    default:
  }
}

function bar(ctx, x, y, w, h, frac, color, back = 'rgba(0,0,0,0.5)', alignRight = false) {
  ctx.fillStyle = back;
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = color;
  const fw = Math.max(0, Math.min(1, frac)) * w;
  ctx.fillRect(alignRight ? x + w - fw : x, y, fw, h);
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
}

function drawHud(ctx, b, labels) {
  const pad = 16;
  const w = 300;
  ctx.save();
  ctx.font = 'bold 15px "Trebuchet MS", sans-serif';
  b.fighters.forEach((f, i) => {
    const right = i === 1;
    const x = right ? ARENA_W - pad - w : pad;
    ctx.fillStyle = 'rgba(20,14,10,0.6)';
    ctx.fillRect(x - 6, 6, w + 12, 62);
    ctx.textAlign = right ? 'right' : 'left';
    ctx.fillStyle = SIDE_COLORS[i];
    const name = (labels && labels[i]) ? labels[i] : f.entry.name;
    ctx.fillText(name, right ? x + w : x, 24);
    const hpFrac = f.hp / f.stats.maxHp;
    const hpColor = hpFrac > 0.5 ? '#6fdc6f' : hpFrac > 0.25 ? '#f2c94c' : '#ef5b4c';
    bar(ctx, x, 30, w, 14, hpFrac, hpColor, 'rgba(0,0,0,0.5)', right);
    bar(ctx, x, 48, w * 0.6, 8, f.tension / f.stats.maxTension, '#e8c15a', 'rgba(0,0,0,0.5)', right);
    // Weapon readiness.
    f.weapons.forEach((wp, slot) => {
      if (!wp) return;
      const bx = right ? x + w - w * 0.6 - 4 - (slot + 1) * 52 : x + w * 0.6 + 10 + slot * 52;
      const ready = f.cd[slot] <= 0 && f.tension >= (wp.type === 'dash' ? wp.tension * f.stats.dashDiscount : wp.tension);
      ctx.fillStyle = ready ? 'rgba(232,193,90,0.9)' : 'rgba(120,110,100,0.7)';
      ctx.fillRect(bx, 46, 46, 14);
      ctx.fillStyle = '#1a120c';
      ctx.font = 'bold 10px "Trebuchet MS", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(shortName(wp.id), bx + 23, 57);
      ctx.font = 'bold 15px "Trebuchet MS", sans-serif';
      ctx.textAlign = right ? 'right' : 'left';
    });
  });
  const secs = Math.ceil(b.timeLeft);
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(20,14,10,0.7)';
  ctx.beginPath(); ctx.arc(ARENA_W / 2, 36, 28, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#e8c15a';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(ARENA_W / 2, 36, 28, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (b.timeLeft / 90));
  ctx.stroke();
  ctx.fillStyle = secs <= 10 ? '#ff7b6b' : '#fff';
  ctx.font = 'bold 22px "Trebuchet MS", sans-serif';
  ctx.fillText(String(secs), ARENA_W / 2, 44);
  ctx.restore();
}

function shortName(id) {
  return ({
    snapjaws: 'JAWS', pelletpopper: 'PELLET', buzzsaw: 'SAW', steampuff: 'STEAM', sparkcoil: 'SPARK',
    tackdropper: 'TACKS', dashspring: 'DASH', rivetlauncher: 'RIVET', patchkit: 'PATCH'
  })[id] || (WEAPONS[id] ? WEAPONS[id].name.slice(0, 6).toUpperCase() : '?');
}

export function drawBattle(ctx, b, view = {}) {
  const time = b.time;
  ctx.save();
  if (view.shake) ctx.translate((Math.random() - 0.5) * view.shake, (Math.random() - 0.5) * view.shake);
  drawFloor(ctx, b.arena, time);
  drawVents(ctx, b);
  b.mines.forEach(m => drawMine(ctx, m, m.side));
  b.pickups.forEach(p => drawPickup(ctx, p, time));
  // Fallen creatures under the floor level first.
  b.fighters.filter(f => f.fall > 0).forEach(f => drawFighter(ctx, f, time));
  drawPosts(ctx, b.arena);
  b.fighters.filter(f => f.fall <= 0 && !f.stats.hover).forEach(f => drawFighter(ctx, f, time));
  drawPendulum(ctx, b);
  b.fighters.filter(f => f.fall <= 0 && f.stats.hover).forEach(f => drawFighter(ctx, f, time));
  b.shots.forEach(s => drawShot(ctx, s));
  b.effects.forEach(e => drawEffect(ctx, e));
  ctx.restore();
  drawHud(ctx, b, view.labels);
  if (view.banner) {
    ctx.save();
    ctx.fillStyle = 'rgba(15,10,6,0.55)';
    ctx.fillRect(0, ARENA_H / 2 - 60, ARENA_W, 120);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffe08a';
    ctx.font = 'bold 64px "Trebuchet MS", sans-serif';
    ctx.fillText(view.banner, ARENA_W / 2, ARENA_H / 2 + 20);
    if (view.subBanner) {
      ctx.font = 'bold 20px "Trebuchet MS", sans-serif';
      ctx.fillStyle = '#fff';
      ctx.fillText(view.subBanner, ARENA_W / 2, ARENA_H / 2 + 48);
    }
    ctx.restore();
  }
}
