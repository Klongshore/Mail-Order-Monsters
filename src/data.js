// Cogwild game data: creature kits, weapon blueprints, upgrades, leagues and arenas.
// Everything here is plain data so it can be read by the game and by the tests.

export const ARENA_W = 960;
export const ARENA_H = 600;
export const MATCH_SECONDS = 90;
export const START_COGS = 250;
export const MAX_STABLE = 4;
export const MAX_LEVEL = 5;
export const MAX_UPGRADE = 3;
export const BASE_TENSION = 100;
export const BASE_REGEN = 18; // tension per second

// Creature kits ("chassis"). speed is pixels per second at full stride.
export const CREATURES = {
  tinhopper: {
    id: 'tinhopper', name: 'Tinhopper', kind: 'clockwork hare',
    cost: 120, hp: 150, speed: 200, armor: 0, radius: 14,
    color: '#c9d3dc', accent: '#ff8a5c',
    trait: 'Nimble: dashes cost half tension.',
    blurb: 'A quick tin hare. Fragile, but very hard to pin down.'
  },
  clawcrank: {
    id: 'clawcrank', name: 'Clawcrank', kind: 'clockwork crab',
    cost: 150, hp: 210, speed: 145, armor: 2, radius: 18,
    color: '#d9704a', accent: '#ffd36b',
    trait: 'Pincers: close-up weapons hit 25% harder.',
    blurb: 'A copper crab with heavy claws. Loves a scrap at close range.'
  },
  brassback: {
    id: 'brassback', name: 'Brassback', kind: 'clockwork beetle',
    cost: 160, hp: 280, speed: 112, armor: 4, radius: 20,
    color: '#c99a2e', accent: '#7fd1c7',
    trait: 'Shell: takes no knockback from steam or rams.',
    blurb: 'A thick-shelled beetle. Slow, steady and very hard to dent.'
  },
  gearhog: {
    id: 'gearhog', name: 'Gearhog', kind: 'clockwork boar',
    cost: 180, hp: 235, speed: 155, armor: 2, radius: 18,
    color: '#8c6d5a', accent: '#f2e8cf',
    trait: 'Tusks: ramming deals double damage.',
    blurb: 'A stubborn iron boar. Point it at trouble and let go.'
  },
  sprocketowl: {
    id: 'sprocketowl', name: 'Sprocketowl', kind: 'clockwork owl',
    cost: 200, hp: 170, speed: 175, armor: 1, radius: 15,
    color: '#6f8fae', accent: '#ffe066',
    trait: 'Hover: flies over pits, oil and tacks.',
    blurb: 'A whirring tin owl that never touches the floor.'
  },
  boilerbull: {
    id: 'boilerbull', name: 'Boilerbull', kind: 'steam bull',
    cost: 260, hp: 340, speed: 104, armor: 5, radius: 23,
    color: '#4d5a66', accent: '#ff6b5c',
    trait: 'Firebox: winds back tension 40% faster.',
    blurb: 'A huge steam-driven bull with a chimney on its back.'
  }
};

export const CREATURE_ORDER = ['tinhopper', 'clawcrank', 'brassback', 'gearhog', 'sprocketowl', 'boilerbull'];

// Weapon blueprints. Buy once, fit to any creature. Each creature has two slots.
// type: melee | shot | zap | cone | mine | dash | heal
// range is the distance the computer players use when deciding to fire.
export const WEAPONS = {
  snapjaws: {
    id: 'snapjaws', name: 'Snap Jaws', type: 'melee', cost: 0,
    damage: 10, cooldown: 0.6, tension: 7, reach: 22, arc: 1.4, range: 40,
    blurb: 'A spring-loaded bite. Every kit comes with one.'
  },
  pelletpopper: {
    id: 'pelletpopper', name: 'Pellet Popper', type: 'shot', cost: 90,
    damage: 7, cooldown: 0.32, tension: 6, speed: 420, size: 4, life: 1.2, range: 320,
    blurb: 'Fires little brass pellets in a quick stream.'
  },
  buzzsaw: {
    id: 'buzzsaw', name: 'Buzz Saw', type: 'melee', cost: 160,
    damage: 17, cooldown: 0.75, tension: 12, reach: 30, arc: 2.2, range: 50,
    blurb: 'A whirling blade on an arm. Wide and nasty up close.'
  },
  steampuff: {
    id: 'steampuff', name: 'Steam Puff', type: 'cone', cost: 120,
    damage: 6, cooldown: 1.1, tension: 16, reach: 120, arc: 1.0, knock: 520, stun: 0.5, range: 110,
    blurb: 'A blast of steam that shoves and dazes whatever it hits.'
  },
  sparkcoil: {
    id: 'sparkcoil', name: 'Spark Coil', type: 'zap', cost: 140,
    damage: 15, cooldown: 0.9, tension: 15, reach: 125, range: 115,
    blurb: 'Arcs a crackle of lightning to the nearest foe in reach.'
  },
  tackdropper: {
    id: 'tackdropper', name: 'Tack Dropper', type: 'mine', cost: 130,
    damage: 22, cooldown: 1.2, tension: 14, max: 3, arm: 0.7, size: 9, range: 160,
    blurb: 'Scatters a pile of sharp tacks behind you. Up to three at once.'
  },
  dashspring: {
    id: 'dashspring', name: 'Dash Spring', type: 'dash', cost: 100,
    damage: 12, cooldown: 1.4, tension: 20, power: 620, time: 0.28, range: 200,
    blurb: 'A coiled spring that launches you forward. Hurts on contact.'
  },
  rivetlauncher: {
    id: 'rivetlauncher', name: 'Rivet Launcher', type: 'shot', cost: 220,
    damage: 21, cooldown: 1.15, tension: 18, speed: 330, size: 7, life: 1.8, knock: 220, range: 380,
    blurb: 'Lobs a heavy red-hot rivet. Slow to reload, hits like a hammer.'
  },
  patchkit: {
    id: 'patchkit', name: 'Patch Kit', type: 'heal', cost: 150,
    heal: 45, cooldown: 7, tension: 35, range: 0,
    blurb: 'Solders up dents while you keep moving.'
  }
};

export const WEAPON_ORDER = ['snapjaws', 'pelletpopper', 'dashspring', 'steampuff', 'tackdropper', 'sparkcoil', 'patchkit', 'buzzsaw', 'rivetlauncher'];

// Per-creature upgrades, levels 0..MAX_UPGRADE. cost[n] is the price of going from n to n+1.
export const UPGRADES = {
  plating: { id: 'plating', name: 'Plating', cost: [60, 110, 180], blurb: '+2 armor per level.' },
  frame: { id: 'frame', name: 'Sturdy Frame', cost: [50, 95, 160], blurb: '+12% hit points per level.' },
  gearbox: { id: 'gearbox', name: 'Gearbox', cost: [55, 100, 170], blurb: '+8% speed per level.' },
  mainspring: { id: 'mainspring', name: 'Mainspring', cost: [45, 90, 150], blurb: '+15 max tension and faster winding per level.' }
};

export const UPGRADE_ORDER = ['plating', 'frame', 'gearbox', 'mainspring'];

// XP needed to reach level n+1 from level n (index n-1).
export const LEVEL_XP = [100, 220, 380, 600];

// Arenas. Shapes use the logical ARENA_W x ARENA_H field.
// posts: solid round obstacles. pits: fall in, lose hp, come back.
// oil: slippery patches. vents: puff steam every few seconds.
// pendulum: a swinging bar from a pivot.
export const ARENAS = {
  workbench: {
    id: 'workbench', name: 'The Workbench', floor: '#5b4636', line: '#6e5744',
    posts: [{ x: 300, y: 200, r: 26 }, { x: 660, y: 400, r: 26 }, { x: 480, y: 300, r: 20 }],
    pits: [], oil: [], vents: [], pendulum: null
  },
  gearyard: {
    id: 'gearyard', name: 'Gear Pit Yard', floor: '#4a4f55', line: '#585e66',
    posts: [{ x: 480, y: 130, r: 22 }, { x: 480, y: 470, r: 22 }],
    pits: [{ x: 300, y: 300, r: 48 }, { x: 660, y: 300, r: 48 }],
    oil: [], vents: [], pendulum: null
  },
  oilworks: {
    id: 'oilworks', name: 'The Oil Works', floor: '#3a3f3a', line: '#4a514a',
    posts: [{ x: 230, y: 150, r: 22 }, { x: 730, y: 450, r: 22 }],
    pits: [],
    oil: [{ x: 480, y: 300, r: 95 }, { x: 200, y: 460, r: 60 }, { x: 760, y: 140, r: 60 }],
    vents: [{ x: 330, y: 300, r: 40, every: 4, offset: 0 }, { x: 630, y: 300, r: 40, every: 4, offset: 2 }],
    pendulum: null
  },
  clocktower: {
    id: 'clocktower', name: 'Clocktower Floor', floor: '#3b3350', line: '#4a4163',
    posts: [{ x: 170, y: 120, r: 20 }, { x: 790, y: 120, r: 20 }, { x: 170, y: 480, r: 20 }, { x: 790, y: 480, r: 20 }],
    pits: [{ x: 480, y: 90, r: 34 }, { x: 480, y: 510, r: 34 }],
    oil: [{ x: 300, y: 300, r: 50 }, { x: 660, y: 300, r: 50 }],
    vents: [{ x: 480, y: 300, r: 36, every: 5, offset: 1 }],
    pendulum: { x: 480, y: 300, length: 210, width: 12, speed: 0.9, damage: 22 }
  }
};

export const ARENA_ORDER = ['workbench', 'gearyard', 'oilworks', 'clocktower'];

// Leagues and the rivals in them. Rival builds are fixed so each fight is the same every time.
// style: brawler (close in and bite), kiter (keep away and shoot), trapper (circle and drop tacks)
export const LEAGUES = [
  {
    id: 'tin', name: 'Tin League', arena: 'workbench', entry: 0, skill: 0.25,
    rivals: [
      { id: 'tin1', owner: 'Nell Pockett', name: 'Rattles', creature: 'tinhopper', weapons: ['snapjaws', null], upgrades: {}, level: 1, style: 'brawler', purse: 70 },
      { id: 'tin2', owner: 'Old Fennick', name: 'Pinch', creature: 'clawcrank', weapons: ['snapjaws', null], upgrades: {}, level: 1, style: 'brawler', purse: 85 },
      { id: 'tin3', owner: 'Tilly Vane', name: 'Peashooter', creature: 'tinhopper', weapons: ['pelletpopper', 'snapjaws'], upgrades: {}, level: 1, style: 'kiter', purse: 100 },
      { id: 'tin4', owner: 'Gus Ironside', name: 'Old Domey', creature: 'brassback', weapons: ['snapjaws', 'dashspring'], upgrades: { plating: 1 }, level: 2, style: 'brawler', purse: 150, champion: true }
    ]
  },
  {
    id: 'brass', name: 'Brass League', arena: 'gearyard', entry: 40, skill: 0.5,
    rivals: [
      { id: 'brass1', owner: 'Marta Quill', name: 'Hoot', creature: 'sprocketowl', weapons: ['pelletpopper', 'snapjaws'], upgrades: { gearbox: 1 }, level: 2, style: 'kiter', purse: 140 },
      { id: 'brass2', owner: 'Dobbs & Daughter', name: 'Snort', creature: 'gearhog', weapons: ['dashspring', 'snapjaws'], upgrades: { frame: 1 }, level: 2, style: 'brawler', purse: 160 },
      { id: 'brass3', owner: 'Professor Lumen', name: 'Fizzwick', creature: 'clawcrank', weapons: ['sparkcoil', 'snapjaws'], upgrades: { mainspring: 1 }, level: 3, style: 'brawler', purse: 180 },
      { id: 'brass4', owner: 'Baroness Vell', name: 'Gilded Gnasher', creature: 'gearhog', weapons: ['buzzsaw', 'dashspring'], upgrades: { plating: 1, frame: 1 }, level: 3, style: 'brawler', purse: 260, champion: true }
    ]
  },
  {
    id: 'steel', name: 'Steel League', arena: 'oilworks', entry: 80, skill: 0.75,
    rivals: [
      { id: 'steel1', owner: 'Hollis Grime', name: 'Tackle Box', creature: 'brassback', weapons: ['tackdropper', 'snapjaws'], upgrades: { plating: 2, mainspring: 1 }, level: 3, style: 'trapper', purse: 230 },
      { id: 'steel2', owner: 'Wren Sallow', name: 'Kestrel', creature: 'sprocketowl', weapons: ['rivetlauncher', 'pelletpopper'], upgrades: { gearbox: 2, frame: 1 }, level: 4, style: 'kiter', purse: 260 },
      { id: 'steel3', owner: 'The Puffington Works', name: 'Big Kettle', creature: 'boilerbull', weapons: ['steampuff', 'buzzsaw'], upgrades: { plating: 1, frame: 2 }, level: 4, style: 'brawler', purse: 290 },
      { id: 'steel4', owner: 'Magda Thorne', name: 'Needlework', creature: 'clawcrank', weapons: ['sparkcoil', 'tackdropper'], upgrades: { plating: 2, frame: 2, mainspring: 2 }, level: 4, style: 'trapper', purse: 400, champion: true }
    ]
  },
  {
    id: 'gold', name: 'Gold Gala', arena: 'clocktower', entry: 150, skill: 1,
    rivals: [
      { id: 'gold1', owner: 'Sir Percival Cog', name: 'Pocketwatch', creature: 'tinhopper', weapons: ['buzzsaw', 'dashspring'], upgrades: { gearbox: 3, plating: 2, frame: 2 }, level: 5, style: 'brawler', purse: 380 },
      { id: 'gold2', owner: 'Ada Lockhart', name: 'Midnight', creature: 'sprocketowl', weapons: ['rivetlauncher', 'sparkcoil'], upgrades: { gearbox: 2, frame: 3, mainspring: 3 }, level: 5, style: 'kiter', purse: 420 },
      { id: 'gold3', owner: 'Brothers Hammel', name: 'Anvil', creature: 'boilerbull', weapons: ['buzzsaw', 'steampuff'], upgrades: { plating: 3, frame: 3, gearbox: 1 }, level: 5, style: 'brawler', purse: 460 },
      { id: 'gold4', owner: 'The Grand Horologist', name: 'Twelve Bells', creature: 'gearhog', weapons: ['rivetlauncher', 'tackdropper'], upgrades: { plating: 3, frame: 3, gearbox: 3, mainspring: 3 }, level: 5, style: 'kiter', purse: 800, champion: true }
    ]
  }
];

// Pickups that roll onto the floor during a match.
export const PICKUPS = {
  oilcan: { id: 'oilcan', name: 'Oil Can', heal: 45 },
  windkey: { id: 'windkey', name: 'Winding Key', tension: 100 },
  cogbag: { id: 'cogbag', name: 'Bag of Cogs', cogs: 15 }
};

export const NICKNAMES = [
  'Bolt', 'Ticker', 'Sprocket', 'Rivet', 'Nutmeg', 'Clank', 'Whistle', 'Copperpot', 'Pip', 'Gizmo',
  'Thimble', 'Rusty', 'Dynamo', 'Tumbler', 'Widget', 'Ratchet', 'Clockjaw', 'Spindle', 'Fuse', 'Chime'
];
