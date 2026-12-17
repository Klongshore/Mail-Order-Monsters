// Cogwild: screens, workshop, leagues and the battle loop in the browser.
import {
  CREATURES, CREATURE_ORDER, WEAPONS, WEAPON_ORDER, UPGRADES, UPGRADE_ORDER, LEAGUES, ARENAS, ARENA_ORDER,
  ARENA_W, ARENA_H, MAX_STABLE, MAX_LEVEL, MAX_UPGRADE, LEVEL_XP
} from './data.js';
import {
  SAVE_KEY, newGame, serialize, deserialize, creatureStats, buyCreature, sellCreature, sellValue, buyBlueprint,
  equipWeapon, buyUpgrade, upgradePrice, renameCreature, findEntry, leagueUnlocked, leagueComplete, rivalStatus,
  entryFee, canFight, payEntry, applyResult, rivalEntry, findRival, versusEntry
} from './rules.js';
import { createBattle, step } from './sim.js';
import { createMind, think } from './ai.js';
import { drawBattle, drawPortrait, SIDE_COLORS } from './render.js';
import { Controls } from './input.js';
import * as audio from './audio.js';

const PREFS_KEY = 'cogwild.prefs.v1';
const $ = (sel) => document.querySelector(sel);

function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

// --- Storage ---------------------------------------------------------------
function store() {
  try { return window.localStorage; } catch { return null; }
}
function loadGame() {
  const s = store();
  const text = s && s.getItem(SAVE_KEY);
  return text ? deserialize(text) : null;
}
function saveGame() {
  const s = store();
  if (s && game) { try { s.setItem(SAVE_KEY, serialize(game)); } catch { /* full or blocked */ } }
}
function loadPrefs() {
  try { return JSON.parse((store() && store().getItem(PREFS_KEY)) || '{}') || {}; } catch { return {}; }
}
function savePrefs() {
  const s = store();
  if (s) { try { s.setItem(PREFS_KEY, JSON.stringify(prefs)); } catch { /* ignore */ } }
}

let game = loadGame();
const prefs = Object.assign({ muted: false, difficulty: 1, arena: 'workbench' }, loadPrefs());
audio.setMuted(prefs.muted);

const ui = {
  screen: 'title',
  tab: 'stable',
  selected: null,
  league: 0,
  versus: null
};

const controls = new Controls();
const canvas = $('#arena');
const ctx = canvas.getContext('2d');
controls.attachCanvas(canvas, ARENA_W, ARENA_H);
controls.attachTouchPad($('#touchpad'));

let battle = null; // current fight context
let toastTimer = null;

function toast(msg, bad = false) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.toggle('bad', bad);
  t.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.add('hidden'), 2400);
  if (bad) audio.sfx('deny');
}

function show(screen) {
  ui.screen = screen;
  for (const id of ['title', 'shop', 'versus', 'help', 'battle']) {
    $('#screen-' + id).classList.toggle('hidden', id !== screen);
  }
  controls.inGame = screen === 'battle';
  if (screen !== 'battle') {
    audio.startMusic(false);
  }
  render();
}

function render() {
  if (ui.screen === 'title') renderTitle();
  else if (ui.screen === 'shop') renderShop();
  else if (ui.screen === 'versus') renderVersus();
  else if (ui.screen === 'help') renderHelp();
  paintPortraits(0);
}

// --- Title -----------------------------------------------------------------
function renderTitle() {
  const has = !!game;
  const rec = game ? game.record : null;
  $('#screen-title').innerHTML = `
    <div class="title-wrap">
      <h1 class="logo">COGWILD</h1>
      <p class="tagline">Clockwork creature arena. Buy a beast, bolt on gadgets, wind it up and let it loose.</p>
      <div class="title-parade">
        ${CREATURE_ORDER.map(id => `<canvas class="portrait" width="120" height="120" data-creature="${id}"></canvas>`).join('')}
      </div>
      <div class="menu">
        ${has ? `<button class="btn big" data-act="continue">Back to my workshop</button>` : ''}
        <button class="btn big" data-act="new">${has ? 'Start a new workshop' : 'Open a workshop'}</button>
        <button class="btn big" data-act="quick">Quick match vs the computer</button>
        <button class="btn big" data-act="duo">Two players, one keyboard</button>
        <button class="btn big ghost" data-act="help">How to play</button>
        <button class="btn ghost" data-act="mute">${audio.isMuted() ? 'Sound: off' : 'Sound: on'} (M)</button>
      </div>
      ${rec ? `<p class="record">Your record: ${rec.wins} wins, ${rec.losses} losses, ${rec.earned} cogs earned${rec.champion ? ' · Gold Gala champion' : ''}</p>` : ''}
      <p class="footer-note">Your workshop saves itself in this browser.</p>
    </div>`;
}

// --- Workshop ----------------------------------------------------------------
function activeEntry() {
  return game ? findEntry(game, game.active) : null;
}

function renderShop() {
  if (!game) { show('title'); return; }
  if (ui.selected == null || !findEntry(game, ui.selected)) ui.selected = game.active;
  const tabs = [['stable', 'My stable'], ['depot', 'Parts depot'], ['leagues', 'Leagues']];
  let body = '';
  if (ui.tab === 'stable') body = stableHtml();
  else if (ui.tab === 'depot') body = depotHtml();
  else body = leaguesHtml();
  $('#screen-shop').innerHTML = `
    <div class="topbar">
      <h2>Workshop</h2>
      <div class="tabs">${tabs.map(([id, label]) => `<button class="tab ${ui.tab === id ? 'on' : ''}" data-act="tab" data-tab="${id}">${label}</button>`).join('')}</div>
      <span class="cogs">⚙ ${game.cogs} cogs</span>
      <button class="btn small ghost" data-act="mute">${audio.isMuted() ? 'Sound off' : 'Sound on'}</button>
      <button class="btn small ghost" data-act="title">Title</button>
    </div>
    ${body}`;
}

function statRow(label, value, max, shown) {
  const pct = Math.max(4, Math.min(100, value / max * 100));
  return `<div class="stat"><span>${label}</span><div class="meter"><i style="width:${pct}%"></i></div><b>${shown ?? value}</b></div>`;
}

function weaponOptions(selected, allowNone) {
  const owned = WEAPON_ORDER.filter(id => game.blueprints.includes(id));
  return (allowNone ? `<option value="" ${!selected ? 'selected' : ''}>(empty)</option>` : '') +
    owned.map(id => `<option value="${id}" ${selected === id ? 'selected' : ''}>${esc(WEAPONS[id].name)}</option>`).join('');
}

function stableHtml() {
  if (!game.stable.length) {
    return `<div class="panel"><h3>Your stable is empty</h3>
      <p>You have ${game.cogs} cogs. Order your first creature kit from the parts depot. Every kit comes with Snap Jaws fitted.</p>
      <button class="btn" data-act="tab" data-tab="depot">Go to the parts depot</button></div>`;
  }
  const sel = findEntry(game, ui.selected) || game.stable[0];
  const def = CREATURES[sel.creature];
  const st = creatureStats(sel);
  const xpNeed = sel.level < MAX_LEVEL ? LEVEL_XP[sel.level - 1] : 0;
  const list = game.stable.map(e => `
    <button class="stable-item ${e.uid === sel.uid ? 'sel' : ''}" data-act="select" data-uid="${e.uid}">
      <canvas class="portrait" width="80" height="80" data-creature="${e.creature}"></canvas>
      <span><b>${esc(e.name)}</b> ${e.uid === game.active ? '<span class="star" title="Your fighter">★</span>' : ''}
      <small>${def && CREATURES[e.creature].name} · level ${e.level}</small>
      <small>${e.wins} wins, ${e.losses} losses</small></span>
    </button>`).join('');
  const upg = UPGRADE_ORDER.map(id => {
    const lvl = sel.upgrades[id] || 0;
    const price = upgradePrice(sel, id);
    return `<div class="upg"><b>${UPGRADES[id].name}</b>
      <span class="pips">${'●'.repeat(lvl)}${'○'.repeat(MAX_UPGRADE - lvl)}</span>
      <div>${UPGRADES[id].blurb}</div>
      ${price == null ? '<div><i>Fully fitted</i></div>' : `<button class="btn small" data-act="upgrade" data-up="${id}" ${game.cogs < price ? 'disabled' : ''}>Fit for ${price}</button>`}
    </div>`;
  }).join('');
  return `
    <div class="stable-layout">
      <div class="panel stable-list">
        <h3>Stable (${game.stable.length}/${MAX_STABLE})</h3>
        ${list}
      </div>
      <div class="panel">
        <div class="detail">
          <div class="left">
            <canvas class="portrait big" width="200" height="200" data-creature="${sel.creature}"></canvas>
            <input type="text" id="rename" maxlength="16" value="${esc(sel.name)}" aria-label="Name">
            <button class="btn small" data-act="rename">Rename</button>
          </div>
          <div class="right">
            <h3>${esc(sel.name)} the ${esc(def.kind)}</h3>
            <div class="trait">${esc(def.trait)}</div>
            ${statRow('Hit points', st.maxHp, 450)}
            ${statRow('Speed', st.speed, 260)}
            ${statRow('Armor', st.armor, 12)}
            ${statRow('Tension', st.maxTension, 150)}
            <div class="stat"><span>Level ${sel.level}</span><div class="meter xp"><i style="width:${sel.level >= MAX_LEVEL ? 100 : Math.max(3, sel.xp / xpNeed * 100)}%"></i></div><b>${sel.level >= MAX_LEVEL ? 'max' : sel.xp + '/' + xpNeed}</b></div>
            <div class="slots">
              <label>Gadget 1 (primary)<select data-act="equip" data-slot="0">${weaponOptions(sel.weapons[0], true)}</select></label>
              <label>Gadget 2 (secondary)<select data-act="equip" data-slot="1">${weaponOptions(sel.weapons[1], true)}</select></label>
            </div>
            <div class="upgrades">${upg}</div>
            <div class="actions">
              ${sel.uid === game.active ? '<span class="badge won">Your fighter</span>' : `<button class="btn" data-act="activate">Make this my fighter</button>`}
              <button class="btn" data-act="tab" data-tab="leagues">Find a fight</button>
              <button class="btn small danger" data-act="sell">Sell for ${sellValue(sel)}</button>
            </div>
          </div>
        </div>
      </div>
    </div>`;
}

function depotHtml() {
  const kits = CREATURE_ORDER.map(id => {
    const c = CREATURES[id];
    return `<div class="card">
      <canvas class="portrait" width="120" height="120" data-creature="${id}"></canvas>
      <div class="row"><h4>${c.name}</h4><span class="price">${c.cost} ⚙</span></div>
      <div class="kind">${c.kind}</div>
      <p>${c.blurb}</p>
      <div class="trait">${c.trait}</div>
      <p>HP ${c.hp} · Speed ${c.speed} · Armor ${c.armor}</p>
      <button class="btn small" data-act="buykit" data-id="${id}" ${game.cogs < c.cost || game.stable.length >= MAX_STABLE ? 'disabled' : ''}>Order kit</button>
    </div>`;
  }).join('');
  const bps = WEAPON_ORDER.filter(id => WEAPONS[id].cost > 0).map(id => {
    const w = WEAPONS[id];
    const owned = game.blueprints.includes(id);
    const line = w.type === 'heal' ? `Mends ${w.heal} · reload ${w.cooldown}s` :
      `Damage ${w.damage} · reload ${w.cooldown}s · tension ${w.tension}`;
    return `<div class="card">
      <div class="row"><h4>${w.name}</h4><span class="price">${owned ? 'Owned' : w.cost + ' ⚙'}</span></div>
      <p>${w.blurb}</p>
      <p>${line}</p>
      ${owned ? '<span class="badge won">In your workshop</span>' : `<button class="btn small" data-act="buybp" data-id="${id}" ${game.cogs < w.cost ? 'disabled' : ''}>Buy blueprint</button>`}
    </div>`;
  }).join('');
  return `
    <div class="panel"><h3>Brassbell's Parts Depot: creature kits</h3>
      <p class="kind">Stable space: ${game.stable.length}/${MAX_STABLE}. A kit arrives wound up and ready, with Snap Jaws fitted.</p>
      <div class="grid">${kits}</div></div>
    <div class="panel"><h3>Gadget blueprints</h3>
      <p class="kind">Buy a blueprint once and you can fit that gadget to any creature in your stable.</p>
      <div class="grid">${bps}</div></div>`;
}

function leaguesHtml() {
  const act = activeEntry();
  const tabs = LEAGUES.map((lg, i) => {
    const open = leagueUnlocked(game, i);
    const done = leagueComplete(game, i);
    return `<button class="tab ${ui.league === i ? 'on' : ''}" data-act="league" data-i="${i}">${open ? '' : '🔒 '}${lg.name}${done ? ' ✓' : ''}</button>`;
  }).join('');
  const lg = LEAGUES[ui.league];
  const open = leagueUnlocked(game, ui.league);
  const rivals = lg.rivals.map((r, i) => {
    const status = rivalStatus(game, ui.league, i);
    const fee = entryFee(game, r.id);
    const weapons = r.weapons.filter(Boolean).map(w => WEAPONS[w].name).join(', ');
    let btn = '';
    if (status === 'open') btn = `<button class="btn" data-act="fight" data-rival="${r.id}" ${!act ? 'disabled' : ''}>Fight${fee ? ` (entry ${fee})` : ''}</button>`;
    else if (status === 'beaten') btn = `<button class="btn small" data-act="fight" data-rival="${r.id}" ${!act ? 'disabled' : ''}>Rematch</button>`;
    else btn = '<span class="badge">Locked</span>';
    return `<div class="card rival ${status === 'locked' ? 'locked' : ''}">
      <canvas class="portrait" width="80" height="80" data-creature="${r.creature}"></canvas>
      <div>
        <h4>${esc(r.name)} ${r.champion ? '<span class="badge champ">Champion</span>' : ''} ${status === 'beaten' ? '<span class="badge won">Beaten</span>' : ''}</h4>
        <div class="kind">${esc(r.owner)}'s ${CREATURES[r.creature].name}, level ${r.level}</div>
        <p>Gadgets: ${esc(weapons)} · Purse: ${status === 'beaten' ? Math.floor(r.purse / 2) + ' (rematch)' : r.purse} cogs</p>
      </div>
      <div>${btn}</div>
    </div>`;
  }).join('');
  const fighter = act ? `<div class="fighter-pick"><canvas class="portrait" width="80" height="80" data-creature="${act.creature}" style="width:56px;height:56px"></canvas>
      <span>Your fighter: <b>${esc(act.name)}</b> (${CREATURES[act.creature].name}, level ${act.level})</span>
      ${game.stable.length > 1 ? `<select data-act="pickfighter">${game.stable.map(e => `<option value="${e.uid}" ${e.uid === act.uid ? 'selected' : ''}>${esc(e.name)}</option>`).join('')}</select>` : ''}</div>` :
    `<p>You need a creature first. <button class="btn small" data-act="tab" data-tab="depot">Visit the parts depot</button></p>`;
  return `
    <div class="panel">${fighter}</div>
    <div class="panel">
      <div class="league-tabs">${tabs}</div>
      <h3>${lg.name} at ${ARENAS[lg.arena].name}</h3>
      <p class="kind">${open ? `Entry fee ${lg.entry} cogs for a first try. Beat each rival in order. Rematches are free and pay half.` : `Beat every rival in the ${LEAGUES[ui.league - 1].name} to open this league.`}</p>
      <div class="grid" style="grid-template-columns:1fr">${rivals}</div>
    </div>`;
}

// --- Versus setup ----------------------------------------------------------
function defaultPick(i) {
  return i === 0
    ? { creature: 'gearhog', w0: 'snapjaws', w1: 'dashspring' }
    : { creature: 'sprocketowl', w0: 'pelletpopper', w1: 'snapjaws' };
}

function renderVersus() {
  const v = ui.versus;
  const pick = (i) => {
    const p = v.picks[i];
    const c = CREATURES[p.creature];
    const who = v.mode === 'duo' ? `Player ${i + 1}` : (i === 0 ? 'You' : 'Computer');
    const keys = v.mode === 'duo'
      ? (i === 0 ? 'Move <kbd>W A S D</kbd> · gadget 1 <kbd>F</kbd> · gadget 2 <kbd>G</kbd>' : 'Move <kbd>arrows</kbd> · gadget 1 <kbd>Enter</kbd> or <kbd>.</kbd> · gadget 2 <kbd>Right Shift</kbd> or <kbd>/</kbd>')
      : (i === 0 ? 'Move <kbd>WASD</kbd>/<kbd>arrows</kbd> · <kbd>Space</kbd>/<kbd>J</kbd> gadget 1 · <kbd>K</kbd>/<kbd>Shift</kbd> gadget 2 · mouse aims and clicks' : '');
    const all = WEAPON_ORDER.map(id => `<option value="ID" SEL>NAME</option>`.replace('ID', id).replace('NAME', WEAPONS[id].name));
    const opts = (sel) => `<option value="">(empty)</option>` + all.map((o, k) => o.replace('SEL', WEAPON_ORDER[k] === sel ? 'selected' : '')).join('');
    return `<div class="panel picker p${i + 1}" style="border-color:${SIDE_COLORS[i]}">
      <h3 style="color:${SIDE_COLORS[i]}">${who}</h3>
      <canvas class="portrait big" width="200" height="200" data-creature="${p.creature}" data-side="${i}"></canvas>
      <div class="cycler">
        <button class="btn small" data-act="vscycle" data-i="${i}" data-d="-1" aria-label="Previous creature">◀</button>
        <b>${c.name}</b>
        <button class="btn small" data-act="vscycle" data-i="${i}" data-d="1" aria-label="Next creature">▶</button>
      </div>
      <div class="trait">${esc(c.trait)}</div>
      <label>Gadget 1 <select data-act="vsweapon" data-i="${i}" data-slot="0">${opts(p.w0)}</select></label>
      <label>Gadget 2 <select data-act="vsweapon" data-i="${i}" data-slot="1">${opts(p.w1)}</select></label>
      <div class="keys">${keys}</div>
    </div>`;
  };
  const diff = ['Easy', 'Fair', 'Tough'];
  $('#screen-versus').innerHTML = `
    <div class="topbar">
      <h2>${v.mode === 'duo' ? 'Two players' : 'Quick match'}</h2>
      <span class="kind">Both creatures fight at level 3 with one of each upgrade.</span>
      <button class="btn small ghost" data-act="title" style="margin-left:auto">Title</button>
    </div>
    <div class="vs-layout">${pick(0)}${pick(1)}</div>
    <div class="panel" style="display:flex;gap:12px;align-items:center;flex-wrap:wrap;justify-content:center">
      <label>Arena <select data-act="vsarena">${ARENA_ORDER.map(id => `<option value="${id}" ${v.arena === id ? 'selected' : ''}>${ARENAS[id].name}</option>`).join('')}</select></label>
      ${v.mode === 'quick' ? `<label>Computer <select data-act="vsdiff">${diff.map((d, k) => `<option value="${k}" ${prefs.difficulty === k ? 'selected' : ''}>${d}</option>`).join('')}</select></label>` : ''}
      <button class="btn big" data-act="vsstart">Wind up and fight!</button>
    </div>`;
}

// --- Help ------------------------------------------------------------------
function renderHelp() {
  $('#screen-help').innerHTML = `
    <div class="topbar"><h2>How to play</h2><button class="btn small ghost" data-act="title" style="margin-left:auto">Title</button></div>
    <div class="panel help">
      <h3>The idea</h3>
      <p>You run a workshop of clockwork creatures. Order creature kits from Brassbell's Parts Depot, buy gadget blueprints, fit upgrades, and send your fighter into the arena. Win purses to buy better parts, and work your way up from the Tin League to the Gold Gala.</p>
      <h3>In the arena</h3>
      <ul>
        <li>Each creature has two gadget slots. Gadgets use <b>tension</b> (the gold bar), which winds back up on its own.</li>
        <li>Wreck the other creature, or have more of your hit points left when the 90-second clock runs out.</li>
        <li>Watch for hazards: gear pits drop you and dent you, oil is slippery, steam vents puff every few seconds, and the clocktower has a big swinging arm.</li>
        <li>Pick-ups roll in now and then: an oil can mends dents, a winding key fills tension, and a bag of cogs adds to your purse.</li>
        <li>Aiming is gentle: if your foe is roughly in front of you, shots curve toward it.</li>
      </ul>
      <h3>One player</h3>
      <ul>
        <li>Move: <kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> or arrow keys</li>
        <li>Gadget 1: <kbd>Space</kbd>, <kbd>J</kbd>, <kbd>F</kbd> or left mouse button</li>
        <li>Gadget 2: <kbd>K</kbd>, <kbd>G</kbd>, <kbd>Shift</kbd> or right mouse button</li>
        <li>Moving the mouse over the arena aims at the pointer.</li>
        <li>On a touch screen, use the stick and the 1 and 2 buttons.</li>
        <li>Gamepad: left stick or d-pad to move, A for gadget 1, B or X for gadget 2, right stick aims, Start pauses.</li>
      </ul>
      <h3>Two players on one keyboard</h3>
      <ul>
        <li>Player 1: <kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> to move, <kbd>F</kbd> gadget 1, <kbd>G</kbd> gadget 2</li>
        <li>Player 2: arrow keys to move, <kbd>Enter</kbd> or <kbd>.</kbd> gadget 1, <kbd>Right Shift</kbd> or <kbd>/</kbd> gadget 2</li>
        <li>Two gamepads work too: the first is player 1.</li>
      </ul>
      <h3>Anywhere</h3>
      <ul>
        <li><kbd>P</kbd> or <kbd>Esc</kbd> pauses, <kbd>M</kbd> turns sound on or off.</li>
      </ul>
      <h3>The creatures</h3>
      <div class="grid">${CREATURE_ORDER.map(id => `<div class="card"><canvas class="portrait" width="120" height="120" data-creature="${id}"></canvas><h4>${CREATURES[id].name}</h4><div class="trait">${CREATURES[id].trait}</div></div>`).join('')}</div>
    </div>`;
}

// --- Portraits ---------------------------------------------------------------
function paintPortraits(time) {
  if (ui.screen === 'battle') return;
  document.querySelectorAll('canvas.portrait').forEach((c, i) => {
    const side = c.dataset.side;
    drawPortrait(c, c.dataset.creature, time + i * 0.7, side != null ? SIDE_COLORS[Number(side)] : null);
  });
}

// --- Actions -----------------------------------------------------------------
function persist() {
  saveGame();
  render();
}

function handleAction(el, ev) {
  const act = el.dataset.act;
  audio.unlock();
  if (ev.type === 'click' && el.tagName === 'SELECT') return;
  if (ev.type === 'click' && el.tagName !== 'SELECT') audio.sfx('click');
  switch (act) {
    case 'continue': show('shop'); break;
    case 'new': {
      if (game && !window.confirm('Start over with a fresh workshop? Your current creatures and cogs will be gone.')) return;
      game = newGame();
      ui.tab = 'depot';
      ui.selected = null;
      ui.league = 0;
      saveGame();
      show('shop');
      toast(`Welcome to your workshop. You have ${game.cogs} cogs to spend.`);
      break;
    }
    case 'quick':
    case 'duo':
      ui.versus = { mode: act, picks: [defaultPick(0), defaultPick(1)], arena: prefs.arena || 'workbench' };
      show('versus');
      break;
    case 'help': show('help'); break;
    case 'title': show('title'); break;
    case 'mute': toggleMute(); break;
    case 'tab': ui.tab = el.dataset.tab; render(); break;
    case 'select': ui.selected = Number(el.dataset.uid); render(); break;
    case 'activate': game.active = ui.selected; persist(); break;
    case 'pickfighter': game.active = Number(el.value); persist(); break;
    case 'rename': {
      const r = renameCreature(game, ui.selected, $('#rename').value);
      if (!r.ok) toast('Give it a name with letters or numbers.', true);
      persist();
      break;
    }
    case 'equip': {
      const r = equipWeapon(game, ui.selected, Number(el.dataset.slot), el.value || null);
      if (!r.ok) toast(r.error, true);
      persist();
      break;
    }
    case 'upgrade': {
      const r = buyUpgrade(game, ui.selected, el.dataset.up);
      if (r.ok) audio.sfx('buy'); else toast(r.error, true);
      persist();
      break;
    }
    case 'sell': {
      const e = findEntry(game, ui.selected);
      if (!e || !window.confirm(`Sell ${e.name} for ${sellValue(e)} cogs?`)) return;
      sellCreature(game, ui.selected);
      ui.selected = game.active;
      persist();
      break;
    }
    case 'buykit': {
      const r = buyCreature(game, el.dataset.id);
      if (r.ok) {
        audio.sfx('buy');
        ui.selected = r.entry.uid;
        ui.tab = 'stable';
        toast(`${r.entry.name} the ${CREATURES[r.entry.creature].name} has arrived!`);
      } else toast(r.error, true);
      persist();
      break;
    }
    case 'buybp': {
      const r = buyBlueprint(game, el.dataset.id);
      if (r.ok) { audio.sfx('buy'); toast(`${WEAPONS[el.dataset.id].name} blueprint added. Fit it in your stable.`); } else toast(r.error, true);
      persist();
      break;
    }
    case 'league': ui.league = Number(el.dataset.i); render(); break;
    case 'fight': startLeagueFight(el.dataset.rival); break;
    case 'vscycle': {
      const p = ui.versus.picks[Number(el.dataset.i)];
      const i = CREATURE_ORDER.indexOf(p.creature);
      p.creature = CREATURE_ORDER[(i + Number(el.dataset.d) + CREATURE_ORDER.length) % CREATURE_ORDER.length];
      render();
      break;
    }
    case 'vsweapon': {
      const p = ui.versus.picks[Number(el.dataset.i)];
      p[el.dataset.slot === '0' ? 'w0' : 'w1'] = el.value || null;
      if (!p.w0 && !p.w1) p.w0 = 'snapjaws';
      render();
      break;
    }
    case 'vsarena': ui.versus.arena = el.value; prefs.arena = el.value; savePrefs(); break;
    case 'vsdiff': prefs.difficulty = Number(el.value); savePrefs(); break;
    case 'vsstart': startVersusFight(); break;
    case 'resume': setPaused(false); break;
    case 'quitfight': endFightEarly(); break;
    case 'after': afterFight(el.dataset.next); break;
    default:
  }
}

document.addEventListener('click', (ev) => {
  const el = ev.target.closest('[data-act]');
  if (el && el.tagName !== 'SELECT') handleAction(el, ev);
});
document.addEventListener('change', (ev) => {
  const el = ev.target.closest('select[data-act]');
  if (el) handleAction(el, ev);
});

function toggleMute() {
  audio.unlock();
  audio.setMuted(!audio.isMuted());
  prefs.muted = audio.isMuted();
  savePrefs();
  if (ui.screen !== 'battle') render();
  else toast(prefs.muted ? 'Sound off' : 'Sound on');
}

// --- Fights ------------------------------------------------------------------
function startLeagueFight(rivalId) {
  const act = activeEntry();
  const check = canFight(game, act && act.uid, rivalId);
  if (!check.ok) { toast(check.error, true); return; }
  const found = findRival(rivalId);
  const fee = payEntry(game, rivalId);
  saveGame();
  const lg = found.league;
  const b = createBattle({
    arenaId: lg.arena,
    a: JSON.parse(JSON.stringify(act)),
    b: rivalEntry(found.rival),
    seed: Math.floor(Math.random() * 1e9)
  });
  beginFight({
    kind: 'league', battle: b, rivalId, uid: act.uid, fee,
    humans: [true, false],
    minds: [null, createMind(found.rival.style, lg.skill, Math.floor(Math.random() * 1e6))],
    labels: [`${act.name} (you)`, `${found.rival.name} · ${found.rival.owner}`]
  });
}

function startVersusFight() {
  const v = ui.versus;
  const [p0, p1] = v.picks;
  const a = versusEntry(p0.creature, p0.w0, p0.w1);
  const bEntry = versusEntry(p1.creature, p1.w0, p1.w1);
  const b = createBattle({ arenaId: v.arena, a, b: bEntry, seed: Math.floor(Math.random() * 1e9) });
  const duo = v.mode === 'duo';
  const skill = [0.3, 0.65, 1][prefs.difficulty] ?? 0.65;
  const style = bEntry.weapons.some(w => w && WEAPONS[w].type === 'shot') ? 'kiter' : bEntry.weapons.some(w => w && WEAPONS[w].type === 'mine') ? 'trapper' : 'brawler';
  beginFight({
    kind: duo ? 'duo' : 'quick', battle: b,
    humans: [true, duo],
    minds: [null, duo ? null : createMind(style, skill, Math.floor(Math.random() * 1e6))],
    labels: duo ? ['Player 1', 'Player 2'] : ['You', 'Computer']
  });
}

function beginFight(ctxObj) {
  battle = Object.assign({ countdown: 3, endTimer: 0, paused: false, done: false, shake: 0, last: null, acc: 0 }, ctxObj);
  show('battle');
  const touch = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
  $('#touchpad').classList.toggle('hidden', !(touch && battle.kind !== 'duo'));
  $('#overlay').classList.add('hidden');
  controls.clearPressed();
  audio.startMusic(true);
  audio.sfx('count');
  resizeCanvas();
}

function setPaused(p) {
  if (!battle || battle.done) return;
  battle.paused = p;
  const o = $('#overlay');
  if (p) {
    o.innerHTML = `<div class="box"><h2>Paused</h2>
      <p>${battle.kind === 'league' ? 'Leaving now counts as a loss.' : ''}</p>
      <div class="actions">
        <button class="btn" data-act="resume">Keep fighting</button>
        <button class="btn ghost" data-act="mute">${audio.isMuted() ? 'Sound on' : 'Sound off'}</button>
        <button class="btn danger" data-act="quitfight">Leave the arena</button>
      </div></div>`;
    o.classList.remove('hidden');
  } else {
    o.classList.add('hidden');
    battle.last = null;
  }
}

function endFightEarly() {
  if (!battle) return;
  const b = battle.battle;
  b.over = true;
  b.winner = 1;
  b.reason = 'quit';
  finishFight();
}

function finishFight() {
  if (!battle || battle.done) return;
  battle.done = true;
  battle.paused = false;
  audio.stopMusic();
  const b = battle.battle;
  const o = $('#overlay');
  let html = '';
  if (battle.kind === 'league') {
    const won = b.winner === 0;
    const res = applyResult(game, battle.uid, battle.rivalId, won, b.fighters[0].cogs, b.reason === 'quit');
    saveGame();
    const entry = findEntry(game, battle.uid);
    const found = findRival(battle.rivalId);
    audio.sfx(won ? 'win' : 'lose');
    if (res && res.levels) setTimeout(() => audio.sfx('levelup'), 700);
    const lines = [];
    lines.push(`<div>Purse: <b>${res.prize} cogs</b>${res.extra ? ` plus ${res.extra} picked up` : ''}</div>`);
    if (battle.fee) lines.push(`<div>Entry fee paid: ${battle.fee} cogs</div>`);
    if (res.xp) lines.push(`<div>${esc(entry.name)} gained ${res.xp} experience${res.levels ? ` and reached <b>level ${entry.level}</b>!` : '.'}</div>`);
    if (res.leagueDone) {
      const next = LEAGUES[res.leagueIndex + 1];
      lines.push(next ? `<div><b>You won the ${found.league.name}!</b> The ${next.name} is now open.</div>` : `<div><b>You are the Gold Gala champion!</b> Every rival is beaten. Rematches still pay.</div>`);
    }
    lines.push(`<div>You now have <b>${game.cogs} cogs</b>.</div>`);
    const title = b.reason === 'quit' ? 'You left the arena' : won ? 'Victory!' : b.winner === 'draw' ? 'A draw' : 'Wrecked!';
    const sub = b.reason === 'time' ? 'Time ran out; the creature with more of its hit points left wins.' : '';
    html = `<div class="box"><h2>${title}</h2><p>${sub}</p><div class="lines">${lines.join('')}</div>
      <div class="actions"><button class="btn" data-act="after" data-next="shop">Back to the workshop</button>
      ${rivalStatus(game, found.leagueIndex, found.rivalIndex) !== 'locked' ? `<button class="btn ghost" data-act="after" data-next="again">${won ? 'Rematch' : 'Try again'}</button>` : ''}</div></div>`;
  } else {
    const w = b.winner;
    const names = battle.labels;
    audio.sfx(battle.kind === 'quick' ? (w === 0 ? 'win' : 'lose') : 'win');
    const title = w === 'draw' ? 'A draw!' : `${names[w]} ${names[w] === 'You' ? 'win' : 'wins'}!`;
    html = `<div class="box"><h2>${esc(title)}</h2>
      <p>${b.reason === 'time' ? 'Time ran out; more hit points left wins.' : b.reason === 'quit' ? 'The fight was stopped.' : ''}</p>
      <div class="actions"><button class="btn" data-act="after" data-next="rematch">Rematch</button>
      <button class="btn ghost" data-act="after" data-next="versus">Change creatures</button>
      <button class="btn ghost" data-act="after" data-next="title">Title</button></div></div>`;
  }
  o.innerHTML = html;
  o.classList.remove('hidden');
}

function afterFight(next) {
  const kind = battle && battle.kind;
  const rivalId = battle && battle.rivalId;
  battle = null;
  if (next === 'shop') { ui.tab = 'leagues'; show('shop'); }
  else if (next === 'again') { show('shop'); startLeagueFight(rivalId); }
  else if (next === 'rematch') startVersusFight();
  else if (next === 'versus') show('versus');
  else show('title');
  if (kind === 'league' && next === 'shop') render();
}

function resizeCanvas() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const rect = canvas.getBoundingClientRect();
  const w = Math.max(320, Math.round(rect.width * dpr));
  const h = Math.round(w * ARENA_H / ARENA_W);
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
}
window.addEventListener('resize', () => { if (ui.screen === 'battle') resizeCanvas(); });

$('#pause-btn').addEventListener('click', () => { audio.unlock(); setPaused(!(battle && battle.paused)); });

// --- Main loop -----------------------------------------------------------------
const STEP = 1 / 60;
let startPressedBefore = false;

function frame(now) {
  const time = now / 1000;
  // Global keys.
  if (controls.consumePressed('KeyM')) toggleMute();
  const startNow = controls.startPressed();
  const startTap = startNow && !startPressedBefore;
  startPressedBefore = startNow;
  if (ui.screen === 'battle' && battle) {
    if ((controls.consumePressed('KeyP') || controls.consumePressed('Escape') || startTap) && !battle.done) setPaused(!battle.paused);
    runBattle(time);
  } else {
    controls.clearPressed();
    paintPortraits(time);
  }
  requestAnimationFrame(frame);
}

function runBattle(time) {
  const bt = battle;
  const b = bt.battle;
  if (bt.last == null) bt.last = time;
  let dt = Math.min(0.1, time - bt.last);
  bt.last = time;
  if (bt.paused) dt = 0;
  let banner = null;
  let sub = null;
  if (bt.countdown > 0 && dt > 0) {
    const before = Math.ceil(bt.countdown);
    bt.countdown -= dt;
    const after = Math.ceil(bt.countdown);
    if (after !== before) audio.sfx(after > 0 ? 'count' : 'go');
  }
  if (bt.countdown > 0) {
    banner = String(Math.ceil(bt.countdown));
    sub = b.arena.name;
  } else if (bt.countdown > -0.7) {
    banner = 'Wind up!';
    bt.countdown -= dt;
  }
  if (bt.countdown <= 0 && !b.over && dt > 0) {
    bt.acc += dt;
    while (bt.acc >= STEP && !b.over) {
      bt.acc -= STEP;
      const human = controls.read(bt.kind === 'duo' ? 'duo' : 'solo', b.fighters[0]);
      const inputs = [
        bt.humans[0] ? human[0] : think(b, 0, bt.minds[0], STEP),
        bt.humans[1] ? human[1] : think(b, 1, bt.minds[1], STEP)
      ];
      const events = step(b, STEP, inputs);
      for (const e of events) {
        audio.sfx(e.type === 'end' ? 'clang' : e.type);
        if (e.type === 'ram' || e.type === 'fall' || e.type === 'thunk' || e.type === 'clang') bt.shake = 8;
        if (e.type === 'hit' && e.amount > 15) bt.shake = Math.max(bt.shake, 5);
      }
    }
  }
  if (b.over && !bt.done) {
    bt.endTimer += dt;
    const w = b.winner;
    banner = w === 'draw' ? 'Draw!' : (bt.kind === 'duo' ? `Player ${w + 1} wins!` : w === 0 ? 'You win!' : 'Wrecked!');
    if (bt.endTimer > 1.6) finishFight();
  }
  bt.shake = Math.max(0, bt.shake - dt * 30);
  const scale = canvas.width / ARENA_W;
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  drawBattle(ctx, b, { shake: bt.shake, labels: bt.labels, banner: bt.done ? null : banner, subBanner: sub });
}

// Keep focus away from buttons during a fight so Space and Enter go to the game.
window.addEventListener('keydown', (e) => {
  if (ui.screen === 'battle' && document.activeElement && document.activeElement.tagName === 'BUTTON' && battle && !battle.done && !battle.paused) {
    document.activeElement.blur();
  }
  audio.unlock();
}, true);

show('title');
requestAnimationFrame(frame);
