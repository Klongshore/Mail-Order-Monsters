// Cogwild sound: every noise is made on the fly with Web Audio, so there are no sound files.
let ctx = null;
let master = null;
let muted = false;
let musicTimer = null;
let musicStep = 0;

export function isMuted() {
  return muted;
}

export function setMuted(m) {
  muted = !!m;
  if (master) master.gain.value = muted ? 0 : 0.5;
}

export function unlock() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.5;
    master.connect(ctx.destination);
  }
  if (ctx.state === 'suspended') ctx.resume();
}

function tone(freq, dur, type = 'square', vol = 0.2, slideTo = null, delay = 0) {
  if (!ctx || muted) return;
  const t = ctx.currentTime + delay;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t + dur);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g);
  g.connect(master);
  o.start(t);
  o.stop(t + dur + 0.02);
}

function noise(dur, vol = 0.2, filterFreq = 1200, type = 'bandpass', delay = 0) {
  if (!ctx || muted) return;
  const t = ctx.currentTime + delay;
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.frequency.value = filterFreq;
  const g = ctx.createGain();
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  src.connect(f);
  f.connect(g);
  g.connect(master);
  src.start(t);
}

const SOUNDS = {
  click: () => tone(880, 0.05, 'square', 0.08),
  buy: () => { tone(660, 0.08, 'square', 0.12); tone(990, 0.12, 'square', 0.12, null, 0.08); },
  deny: () => tone(160, 0.18, 'sawtooth', 0.12),
  bite: () => { noise(0.06, 0.25, 2500); tone(300, 0.06, 'square', 0.1, 150); },
  saw: () => { tone(900, 0.18, 'sawtooth', 0.08, 1400); noise(0.15, 0.12, 4000); },
  pop: () => tone(700, 0.06, 'square', 0.08, 400),
  thunk: () => { tone(160, 0.2, 'triangle', 0.3, 60); noise(0.1, 0.2, 600); },
  zap: () => { noise(0.18, 0.25, 5000, 'highpass'); tone(1800, 0.12, 'sawtooth', 0.06, 600); },
  zaphit: () => tone(220, 0.1, 'square', 0.1, 110),
  fizzle: () => noise(0.08, 0.08, 6000, 'highpass'),
  steam: () => noise(0.4, 0.25, 900, 'lowpass'),
  drop: () => { tone(1400, 0.04, 'square', 0.06); tone(1700, 0.04, 'square', 0.06, null, 0.04); },
  tacks: () => { noise(0.12, 0.3, 3500); tone(500, 0.15, 'square', 0.1, 120); },
  spring: () => tone(200, 0.25, 'triangle', 0.25, 900),
  ram: () => { noise(0.15, 0.35, 400, 'lowpass'); tone(120, 0.2, 'square', 0.2, 50); },
  hit: () => { noise(0.08, 0.25, 1500); tone(240, 0.08, 'square', 0.1, 120); },
  clonk: () => tone(180, 0.12, 'triangle', 0.25, 90),
  clang: () => { tone(520, 0.4, 'triangle', 0.2, 500); tone(780, 0.3, 'sine', 0.12); },
  tink: () => tone(2200, 0.05, 'sine', 0.08),
  fall: () => tone(600, 0.8, 'triangle', 0.25, 60),
  respawn: () => { tone(400, 0.08, 'square', 0.08); tone(800, 0.1, 'square', 0.08, null, 0.08); },
  heal: () => { tone(523, 0.1, 'sine', 0.15); tone(784, 0.15, 'sine', 0.15, null, 0.1); },
  pickup: () => { tone(988, 0.07, 'square', 0.1); tone(1318, 0.12, 'square', 0.1, null, 0.07); },
  empty: () => tone(120, 0.06, 'square', 0.06),
  count: () => tone(440, 0.12, 'square', 0.12),
  go: () => { tone(660, 0.1, 'square', 0.15); tone(880, 0.25, 'square', 0.15, null, 0.1); },
  win: () => [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.22, 'square', 0.13, null, i * 0.13)),
  lose: () => [392, 330, 262, 196].forEach((f, i) => tone(f, 0.28, 'triangle', 0.16, null, i * 0.16)),
  levelup: () => [523, 784, 1046, 1568].forEach((f, i) => tone(f, 0.15, 'square', 0.1, null, i * 0.09))
};

export function sfx(name) {
  const s = SOUNDS[name];
  if (s) {
    try { s(); } catch { /* sound is optional */ }
  }
}

// A small ticking tune for the workshop and fights.
const BASS = [110, 0, 165, 0, 147, 0, 131, 0, 110, 0, 165, 0, 196, 0, 147, 0];
const LEAD = [440, 0, 0, 523, 0, 587, 0, 0, 659, 0, 587, 0, 523, 0, 494, 0];

export function startMusic(fight = false) {
  stopMusic();
  musicStep = 0;
  const beat = fight ? 0.15 : 0.22;
  musicTimer = setInterval(() => {
    if (!ctx || muted) { musicStep++; return; }
    const i = musicStep % 16;
    if (BASS[i]) tone(BASS[i], beat * 1.6, 'triangle', 0.07);
    if (fight && LEAD[i]) tone(LEAD[i], beat * 0.9, 'square', 0.025);
    if (i % 2 === 0) noise(0.02, 0.03, 7000, 'highpass');
    musicStep++;
  }, beat * 1000);
}

export function stopMusic() {
  if (musicTimer) clearInterval(musicTimer);
  musicTimer = null;
}
