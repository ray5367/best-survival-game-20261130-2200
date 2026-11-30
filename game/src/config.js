// EMBERHOLD — every tuning number and colour in one place.
// The view is a fixed 1280x720 logical area; the renderer scales it to the
// window. The world is bigger than the view and the camera follows Rook.

export const VIEW = { width: 1280, height: 720 };
export const WORLD = { width: 2400, height: 1500 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** One full day, in seconds: daylight, dusk, then night. */
export const DAY = { day: 75, dusk: 15, night: 60 };
export const DAY_LENGTH = DAY.day + DAY.dusk + DAY.night;
/** Survive to the dawn of this day to win. */
export const WIN_DAY = 6;

export const ROOK = {
  radius: 16,
  walk: 178,
  sprint: 268,
  sprintStamina: 22,
  staminaRegen: 15,
  gatherRange: 64,
  lanternRadius: 115,
  torchRadius: 185,
  fireRadius: 195,
};

export const NEEDS = {
  maxHealth: 100,
  maxHunger: 100,
  maxWarmth: 100,
  maxStamina: 100,
  hungerDay: 0.55,
  hungerNight: 0.85,
  warmthNightDrain: 1.7,
  warmthHollowDrain: 1.3,
  warmthFireGain: 7,
  warmthShelterGain: 4,
  warmthLanternDrain: 0.8,
  starveHealth: 2,
  freezeHealth: 3,
  shelterHealthGain: 1.5,
  berryHunger: 12,
  mealHunger: 45,
  bandageHealth: 30,
};

/** Hold-to-gather channel time, in seconds, per node kind. */
export const GATHER_TIME = { pine: 1.4, boulder: 1.2, bramble: 1.1 };
/** What a full (stage 2) node gives. Stage 1 gives half, rounded down, minimum 1. */
export const GATHER_YIELD = {
  pine: { wood: 2, resin: 1, resinChance: 0.25 },
  boulder: { stone: 2 },
  bramble: { berries: 2, fibre: 1 },
};

export const RECIPES = [
  { id: 'torch', name: 'Torch', cost: { wood: 1, resin: 1 }, hint: 'Widens your safe light' },
  { id: 'campfire', name: 'Campfire', cost: { stone: 3, wood: 2 }, hint: 'Placed on open ground; holds the cold' },
  { id: 'spear', name: 'Spear', cost: { wood: 2, stone: 1 }, hint: 'Your only weapon — Space to thrust' },
  { id: 'shelter', name: 'Shelter', cost: { wood: 6, fibre: 4 }, hint: 'Restores warmth and health at night' },
  { id: 'meal', name: 'Cooked Meal', cost: { berries: 2 }, hint: 'Needs a lit campfire nearby' },
  { id: 'bandage', name: 'Bandage', cost: { fibre: 2 }, hint: 'Restores 30 health' },
  { id: 'cloak', name: 'Pelt Cloak', cost: { pelt: 2, fibre: 2 }, hint: 'Halves the night cold drain' },
];

export const FIRE = {
  maxFuel: 100,
  burnPerSecond: 1.15,
  feedWood: 45,
  lightRadius: 195,
  shelterRadius: 95,
};

export const SPEAR = { range: 78, arc: 1.9, cooldown: 0.45, stamina: 8, damage: 1 };

export const WOLF = {
  hp: 2,
  alphaHp: 4,
  lope: 96,
  lunge: 245,
  bite: 12,
  alphaBite: 18,
  biteCooldown: 1.2,
  circleGap: 34,
  lungeRange: 265,
  despawnAtDawn: true,
};

export const PALETTE = {
  skyDay: '#9db8c4',
  skyDusk: '#6b4a72',
  skyNight: '#131a2e',
  groundDay: '#7d8a6a',
  groundDusk: '#5d5a55',
  groundNight: '#232a33',
  groundCold: '#5f7486',
  pineTrunk: '#3a2c22',
  pineNeedle: '#2e4a33',
  pineEmber: '#e8641f',
  pineEmberHot: '#ffb347',
  boulder: '#8d9299',
  boulderDark: '#6b7076',
  bramble: '#3c4a2e',
  berry: '#c73e4e',
  pond: '#4f7d8c',
  pondDeep: '#2e5566',
  stone: '#9aa0a8',
  stoneDark: '#6e747c',
  fireCore: '#ffd27a',
  fireMid: '#f07f2e',
  fireOuter: '#c23d12',
  rookCloak: '#4a3f35',
  rookHood: '#2e2a26',
  rookSkin: '#d9a986',
  lanternGlow: '#ffbe5c',
  wolf: '#5a5f6b',
  wolfDark: '#3a3e49',
  wolfEye: '#ffb347',
  alphaFur: '#8a8f9c',
  hudPanel: 'rgba(16, 20, 28, 0.72)',
  hudText: '#f2ead8',
  hudMuted: '#b8b09a',
  barHealth: '#d84a3a',
  barHunger: '#e8a33d',
  barWarmth: '#4fa8d8',
  barStamina: '#7fc76a',
  barBack: 'rgba(0, 0, 0, 0.55)',
  title: '#ffd27a',
};

export const FONT = '"Georgia", "Times New Roman", serif';
export const FONT_UI = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best run is kept between visits (this browser only). */
export const BEST_KEY = 'emberhold.best-days';
