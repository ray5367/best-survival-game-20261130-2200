// The survival simulation: Rook, the three needs, gathering, crafting,
// wolves, the day-night cycle, and the win and loss. Everything here runs
// in fixed 1/60 s steps; the renderer only paints what this module holds.

import {
  DAY, DAY_LENGTH, WIN_DAY, ROOK, NEEDS, GATHER_TIME, GATHER_YIELD,
  RECIPES, FIRE, SPEAR, WOLF, WORLD,
} from './config.js';
import { createRandom } from './random.js';
import { createWorld, nearestNode, openGround, inHollow, nodeRadius } from './world.js';

export const EVENT_GATHER = 1;
export const EVENT_HIT = 2;
export const EVENT_OVER = 4;
export const EVENT_WIN = 8;
export const EVENT_DAWN = 16;
export const EVENT_WOLF_DOWN = 32;
export const EVENT_CRAFT = 64;
export const EVENT_EAT = 128;

export function phaseOf(time) {
  if (time < DAY.day) return 'day';
  if (time < DAY.day + DAY.dusk) return 'dusk';
  return 'night';
}

/** 1 in full daylight, ~0.18 in the dead of night, easing through dusk. */
export function lightLevel(time) {
  if (time < DAY.day) return 1;
  if (time < DAY.day + DAY.dusk) {
    const k = (time - DAY.day) / DAY.dusk;
    return 1 - k * 0.82;
  }
  return 0.18;
}

function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

function angleTo(ax, ay, bx, by) {
  return Math.atan2(by - ay, bx - ax);
}

function angleDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return Math.abs(d);
}

export function createSim(seed) {
  const sim = {
    rng: createRandom(seed),
    world: null,
    day: 1,
    time: 8,
    rook: null,
    inv: null,
    campfires: [],
    shelter: null,
    wolves: [],
    pelts: [],
    stats: null,
    over: false,
    won: false,
    message: '',
    messageTimer: 0,
    nightSpawned: false,
    spearCooldown: 0,
    spearAnim: 0,
    eatFlash: 0,
  };

  function reset(seedValue) {
    sim.rng = createRandom(seedValue);
    sim.world = createWorld(sim.rng);
    sim.day = 1;
    sim.time = 8;
    sim.rook = {
      x: sim.world.circle.x + 170, y: sim.world.circle.y + 60,
      hp: NEEDS.maxHealth, hunger: NEEDS.maxHunger, warmth: NEEDS.maxWarmth,
      stamina: NEEDS.maxStamina, facing: -Math.PI / 2, lanternOn: true,
      hasTorch: false, hasSpear: false, hasCloak: false,
      gatherNode: null, gatherProgress: 0, kx: 0, ky: 0, moving: false,
    };
    sim.inv = { wood: 0, stone: 0, fibre: 0, berries: 0, resin: 0, pelt: 0, meal: 0, bandage: 0 };
    sim.campfires = [];
    sim.shelter = null;
    sim.wolves = [];
    sim.pelts = [];
    sim.stats = { gathered: 0, crafted: 0, wolvesDriven: 0, mealsEaten: 0, nodesGathered: 0 };
    sim.over = false;
    sim.won = false;
    sim.message = '';
    sim.messageTimer = 0;
    sim.nightSpawned = false;
    sim.spearCooldown = 0;
    sim.spearAnim = 0;
    sim.eatFlash = 0;
  }

  function say(text) {
    sim.message = text;
    sim.messageTimer = 2.6;
  }

  function lightRadiusAt(x, y) {
    // The radius of safe light around a point: the lantern/torch, or a fire.
    let r = 0;
    const rook = sim.rook;
    const dRook = Math.hypot(x - rook.x, y - rook.y);
    if (rook.lanternOn && dRook < (rook.hasTorch ? ROOK.torchRadius : ROOK.lanternRadius)) {
      r = Math.max(r, rook.hasTorch ? ROOK.torchRadius : ROOK.lanternRadius);
    }
    for (const fire of sim.campfires) {
      if (!fire.lit) continue;
      if (Math.hypot(x - fire.x, y - fire.y) < FIRE.lightRadius) r = Math.max(r, FIRE.lightRadius);
    }
    return r;
  }

  function inSafeLight(x, y) {
    return lightRadiusAt(x, y) > 0;
  }

  function nearLitFire(x, y, range) {
    for (const fire of sim.campfires) {
      if (fire.lit && Math.hypot(x - fire.x, y - fire.y) < range) return fire;
    }
    return null;
  }

  function canAfford(cost) {
    for (const key of Object.keys(cost)) {
      if ((sim.inv[key] ?? 0) < cost[key]) return false;
    }
    return true;
  }

  function pay(cost) {
    for (const key of Object.keys(cost)) sim.inv[key] -= cost[key];
  }

  function craft(id) {
    const recipe = RECIPES.find((r) => r.id === id);
    if (!recipe) return false;
    if (!canAfford(recipe.cost)) {
      const missing = Object.keys(recipe.cost).find((k) => (sim.inv[k] ?? 0) < recipe.cost[k]);
      say(`Need ${recipe.cost[missing]} ${missing} for ${recipe.name}`);
      return false;
    }
    const rook = sim.rook;
    if (id === 'campfire') {
      const px = rook.x + Math.cos(rook.facing) * 44;
      const py = rook.y + Math.sin(rook.facing) * 44;
      if (!openGround(sim.world, px, py, 26)) {
        say('No open ground there — step away from the trees');
        return false;
      }
      pay(recipe.cost);
      sim.campfires.push({ x: px, y: py, fuel: FIRE.maxFuel, lit: true });
      sim.stats.crafted += 1;
      say('Campfire lit — feed it wood to keep it burning');
      return true;
    }
    if (id === 'shelter') {
      if (sim.shelter) {
        say('Your shelter already stands');
        return false;
      }
      const px = rook.x + Math.cos(rook.facing) * 70;
      const py = rook.y + Math.sin(rook.facing) * 70;
      if (!openGround(sim.world, px, py, 46)) {
        say('No open ground there — step away from the trees');
        return false;
      }
      pay(recipe.cost);
      sim.shelter = { x: px, y: py };
      sim.stats.crafted += 1;
      say('Shelter raised — stand inside it at night');
      return true;
    }
    if (id === 'meal') {
      if (!nearLitFire(rook.x, rook.y, 230)) {
        say('A cooked meal needs a lit campfire nearby');
        return false;
      }
      pay(recipe.cost);
      sim.inv.meal += 1;
      sim.stats.crafted += 1;
      say('Meal cooked — press 2 to eat it');
      return true;
    }
    pay(recipe.cost);
    if (id === 'torch') {
      rook.hasTorch = true;
      say('Torch lit — your light reaches further');
    } else if (id === 'spear') {
      rook.hasSpear = true;
      say('Spear ready — Space to thrust');
    } else if (id === 'bandage') {
      sim.inv.bandage += 1;
      say('Bandage made — press 3 to use it');
    } else if (id === 'cloak') {
      rook.hasCloak = true;
      say('Pelt cloak worn — the night cold bites half as hard');
    }
    sim.stats.crafted += 1;
    return true;
  }

  function useSlot(index) {
    const rook = sim.rook;
    if (index === 0) {
      if (sim.inv.berries <= 0) { say('No berries — gather them from brambles'); return false; }
      sim.inv.berries -= 1;
      rook.hunger = clamp(rook.hunger + NEEDS.berryHunger, 0, NEEDS.maxHunger);
      sim.eatFlash = 0.5;
      return true;
    }
    if (index === 1) {
      if (sim.inv.meal <= 0) { say('No cooked meal — cook one at a campfire'); return false; }
      sim.inv.meal -= 1;
      rook.hunger = clamp(rook.hunger + NEEDS.mealHunger, 0, NEEDS.maxHunger);
      sim.stats.mealsEaten += 1;
      sim.eatFlash = 0.5;
      say('A hot meal — hunger restored');
      return true;
    }
    if (index === 2) {
      if (sim.inv.bandage <= 0) { say('No bandage — craft one from fibre'); return false; }
      sim.inv.bandage -= 1;
      rook.hp = clamp(rook.hp + NEEDS.bandageHealth, 0, NEEDS.maxHealth);
      sim.eatFlash = 0.5;
      say('Bandage bound — health restored');
      return true;
    }
    if (index === 3) {
      rook.lanternOn = !rook.lanternOn;
      say(rook.lanternOn ? 'Lantern lit' : 'Lantern doused — the dark closes in');
      return true;
    }
    return false;
  }

  function feedFire() {
    const fire = nearLitFire(sim.rook.x, sim.rook.y, 120);
    if (!fire) {
      say('Stand by a lit campfire to feed it');
      return false;
    }
    if (sim.inv.wood <= 0) {
      say('No wood to feed the fire');
      return false;
    }
    sim.inv.wood -= 1;
    fire.fuel = clamp(fire.fuel + FIRE.feedWood, 0, FIRE.maxFuel);
    say('The fire takes the wood and burns brighter');
    return true;
  }

  function spawnNightPack() {
    const count = Math.min(2 + Math.floor((sim.day - 1) / 2), 4);
    const alpha = sim.day >= 5;
    for (let i = 0; i < count; i += 1) {
      const angle = sim.rng.range(0, Math.PI * 2);
      const x = clamp(sim.rook.x + Math.cos(angle) * sim.rng.range(700, 900), 60, WORLD.width - 60);
      const y = clamp(sim.rook.y + Math.sin(angle) * sim.rng.range(500, 700), 60, WORLD.height - 60);
      sim.wolves.push({
        x, y, hp: alpha && i === 0 ? WOLF.alphaHp : WOLF.hp, alpha: alpha && i === 0,
        angle: sim.rng.range(0, Math.PI * 2), biteTimer: 0, lungeTimer: 0,
        retreatTimer: 0, state: 'approach',
      });
    }
    say(sim.day >= 5 ? 'The grey alpha hunts with the pack tonight' : 'Ash-wolves prowl beyond the light');
  }

  function dawn() {
    for (const node of sim.world.nodes) {
      if (node.stage < 2) node.stage += 1;
    }
    sim.stats.wolvesDriven += sim.wolves.length;
    sim.wolves = [];
    sim.nightSpawned = false;
  }

  function hurtRook(amount, fromX, fromY) {
    const rook = sim.rook;
    rook.hp = clamp(rook.hp - amount, 0, NEEDS.maxHealth);
    const a = angleTo(fromX, fromY, rook.x, rook.y);
    rook.kx = Math.cos(a) * 320;
    rook.ky = Math.sin(a) * 320;
    if (rook.hp <= 0) sim.over = true;
  }

  function spearThrust() {
    const rook = sim.rook;
    if (!rook.hasSpear || sim.spearCooldown > 0) return 0;
    if (rook.stamina < SPEAR.stamina) {
      say('Too winded to thrust — rest a moment');
      return 0;
    }
    rook.stamina -= SPEAR.stamina;
    sim.spearCooldown = SPEAR.cooldown;
    sim.spearAnim = 0.28;
    let events = 0;
    for (const wolf of sim.wolves) {
      const d = Math.hypot(wolf.x - rook.x, wolf.y - rook.y);
      if (d > SPEAR.range + 18) continue;
      if (angleDiff(angleTo(rook.x, rook.y, wolf.x, wolf.y), rook.facing) > SPEAR.arc / 2) continue;
      wolf.hp -= SPEAR.damage;
      wolf.retreatTimer = 0.7;
      if (wolf.hp <= 0) {
        sim.pelts.push({ x: wolf.x, y: wolf.y });
        events |= EVENT_WOLF_DOWN;
      }
    }
    sim.wolves = sim.wolves.filter((w) => w.hp > 0);
    return events;
  }

  function stepWolves(dt) {
    const rook = sim.rook;
    const lightR = rook.lanternOn ? (rook.hasTorch ? ROOK.torchRadius : ROOK.lanternRadius) : 0;
    for (const wolf of sim.wolves) {
      wolf.biteTimer = Math.max(0, wolf.biteTimer - dt);
      wolf.lungeTimer = Math.max(0, wolf.lungeTimer - dt);
      wolf.retreatTimer = Math.max(0, wolf.retreatTimer - dt);
      const d = Math.hypot(wolf.x - rook.x, wolf.y - rook.y);
      const fireNear = nearLitFire(wolf.x, wolf.y, FIRE.lightRadius + 12);
      let speed = WOLF.lope;
      let tx = rook.x;
      let ty = rook.y;
      if (wolf.retreatTimer > 0) {
        // Driven back: run away from Rook for a moment.
        const a = angleTo(rook.x, rook.y, wolf.x, wolf.y);
        tx = wolf.x + Math.cos(a) * 100;
        ty = wolf.y + Math.sin(a) * 100;
        speed = WOLF.lunge;
      } else if (fireNear || (lightR > 0 && d < lightR + WOLF.circleGap)) {
        // Light holds them: circle just outside it, waiting for a gap.
        wolf.angle += dt * 0.55;
        const edge = Math.max(lightR, FIRE.lightRadius) + WOLF.circleGap;
        tx = rook.x + Math.cos(wolf.angle) * edge;
        ty = rook.y + Math.sin(wolf.angle) * edge;
      } else if (d < WOLF.lungeRange && !inSafeLight(rook.x, rook.y)) {
        // Rook is out in the dark and close: lunge.
        speed = WOLF.lunge;
        wolf.lungeTimer = 0.4;
      }
      const a = angleTo(wolf.x, wolf.y, tx, ty);
      const stepLen = speed * dt;
      let nx = wolf.x + Math.cos(a) * stepLen;
      let ny = wolf.y + Math.sin(a) * stepLen;
      // Wolves will not step into lit fire ground.
      for (const fire of sim.campfires) {
        if (!fire.lit) continue;
        const fd = Math.hypot(nx - fire.x, ny - fire.y);
        if (fd < FIRE.lightRadius - 6) {
          const fa = angleTo(fire.x, fire.y, nx, ny);
          nx = fire.x + Math.cos(fa) * (FIRE.lightRadius - 6);
          ny = fire.y + Math.sin(fa) * (FIRE.lightRadius - 6);
        }
      }
      wolf.x = clamp(nx, 30, WORLD.width - 30);
      wolf.y = clamp(ny, 30, WORLD.height - 30);
      // The bite.
      const nd = Math.hypot(wolf.x - rook.x, wolf.y - rook.y);
      if (nd < 30 && wolf.biteTimer <= 0) {
        wolf.biteTimer = WOLF.biteCooldown;
        wolf.retreatTimer = 0.6;
        hurtRook(wolf.alpha ? WOLF.alphaBite : WOLF.bite, wolf.x, wolf.y);
        sim._lastHit = true;
      }
    }
  }

  function stepNeeds(dt, phase) {
    const rook = sim.rook;
    const night = phase === 'night';
    rook.hunger = clamp(rook.hunger - (night ? NEEDS.hungerNight : NEEDS.hungerDay) * dt, 0, NEEDS.maxHunger);
    if (rook.hunger <= 0) rook.hp = clamp(rook.hp - NEEDS.starveHealth * dt, 0, NEEDS.maxHealth);

    const fire = nearLitFire(rook.x, rook.y, FIRE.lightRadius);
    const inShelter = sim.shelter && Math.hypot(rook.x - sim.shelter.x, rook.y - sim.shelter.y) < FIRE.shelterRadius;
    if (night) {
      let drain = NEEDS.warmthNightDrain;
      if (rook.hasCloak) drain *= 0.5;
      if (fire || inShelter) drain = 0;
      else if (rook.lanternOn) drain = NEEDS.warmthLanternDrain;
      if (inHollow(sim.world, rook.x, rook.y)) drain += NEEDS.warmthHollowDrain;
      rook.warmth = clamp(rook.warmth - drain * dt, 0, NEEDS.maxWarmth);
      if (fire) rook.warmth = clamp(rook.warmth + NEEDS.warmthFireGain * dt, 0, NEEDS.maxWarmth);
      if (inShelter) {
        rook.warmth = clamp(rook.warmth + NEEDS.warmthShelterGain * dt, 0, NEEDS.maxWarmth);
        rook.hp = clamp(rook.hp + NEEDS.shelterHealthGain * dt, 0, NEEDS.maxHealth);
      }
    } else {
      // Daylight thaws Rook out.
      rook.warmth = clamp(rook.warmth + 2.5 * dt, 0, NEEDS.maxWarmth);
    }
    if (rook.warmth <= 0) rook.hp = clamp(rook.hp - NEEDS.freezeHealth * dt, 0, NEEDS.maxHealth);
    if (rook.hp <= 0) sim.over = true;
  }

  function stepGather(dt, input) {
    const rook = sim.rook;
    if (!input.gather || rook.moving) {
      rook.gatherProgress = Math.max(0, rook.gatherProgress - dt * 2);
      rook.gatherNode = null;
      return 0;
    }
    const node = nearestNode(sim.world, rook.x, rook.y, ROOK.gatherRange + nodeRadius('pine'));
    if (!node) {
      rook.gatherProgress = 0;
      rook.gatherNode = null;
      return 0;
    }
    rook.gatherNode = node;
    rook.facing = angleTo(rook.x, rook.y, node.x, node.y);
    rook.gatherProgress += dt / GATHER_TIME[node.kind];
    if (rook.gatherProgress < 1) return 0;
    rook.gatherProgress = 0;
    const mult = node.stage === 2 ? 1 : 0.5;
    const table = GATHER_YIELD[node.kind];
    for (const key of Object.keys(table)) {
      if (key === 'resinChance') continue;
      const amount = Math.max(1, Math.floor(table[key] * mult));
      sim.inv[key] = (sim.inv[key] ?? 0) + amount;
    }
    if (node.kind === 'pine' && sim.rng.chance(GATHER_YIELD.pine.resinChance)) {
      sim.inv.resin += 1;
    }
    node.stage -= 1;
    sim.stats.gathered += 1;
    sim.stats.nodesGathered += 1;
    return EVENT_GATHER;
  }

  function step(dt, input) {
    if (sim.over || sim.won) return 0;
    let events = 0;
    const rook = sim.rook;

    // --- the clock ---
    const wasNight = phaseOf(sim.time) === 'night';
    sim.time += dt;
    if (sim.time >= DAY_LENGTH) {
      sim.time -= DAY_LENGTH;
      sim.day += 1;
      dawn();
      events |= EVENT_DAWN;
      if (sim.day >= WIN_DAY) {
        sim.won = true;
        return events | EVENT_WIN;
      }
      say(`Dawn of day ${sim.day} — the valley regrows`);
    }
    const phase = phaseOf(sim.time);
    if (phase === 'night' && !sim.nightSpawned) {
      sim.nightSpawned = true;
      spawnNightPack();
    }
    if (phase === 'day') sim.nightSpawned = false;

    // --- discrete actions ---
    if (input.craftIndex !== undefined && input.craftIndex >= 0) {
      if (craft(RECIPES[input.craftIndex].id)) events |= EVENT_CRAFT;
    }
    if (input.slot !== undefined && input.slot >= 0) {
      if (useSlot(input.slot)) events |= EVENT_EAT;
    }
    if (input.feed) feedFire();
    if (input.lantern) {
      rook.lanternOn = !rook.lanternOn;
      say(rook.lanternOn ? 'Lantern lit' : 'Lantern doused — the dark closes in');
    }

    // --- movement ---
    const mag = Math.hypot(input.dx, input.dy);
    rook.moving = mag > 0.1;
    if (rook.moving) {
      const nx = input.dx / (mag || 1);
      const ny = input.dy / (mag || 1);
      const sprinting = input.sprint && rook.stamina > 1;
      const speed = sprinting ? ROOK.sprint : ROOK.walk;
      if (sprinting) rook.stamina = clamp(rook.stamina - ROOK.sprintStamina * dt, 0, NEEDS.maxStamina);
      rook.facing = Math.atan2(ny, nx);
      rook.x = clamp(rook.x + nx * speed * dt + rook.kx * dt, 30, WORLD.width - 30);
      rook.y = clamp(rook.y + ny * speed * dt + rook.ky * dt, 30, WORLD.height - 30);
    } else {
      rook.x = clamp(rook.x + rook.kx * dt, 30, WORLD.width - 30);
      rook.y = clamp(rook.y + rook.ky * dt, 30, WORLD.height - 30);
      rook.stamina = clamp(rook.stamina + ROOK.staminaRegen * dt, 0, NEEDS.maxStamina);
    }
    rook.kx *= Math.pow(0.02, dt);
    rook.ky *= Math.pow(0.02, dt);
    // Push out of nodes, the pond and the stone circle's heart.
    for (const node of sim.world.nodes) {
      const d = Math.hypot(rook.x - node.x, rook.y - node.y);
      const min = nodeRadius(node.kind) + ROOK.radius - 4;
      if (d < min && d > 0.01) {
        const a = angleTo(node.x, node.y, rook.x, rook.y);
        rook.x = node.x + Math.cos(a) * min;
        rook.y = node.y + Math.sin(a) * min;
      }
    }
    const pd = Math.hypot(rook.x - sim.world.pond.x, rook.y - sim.world.pond.y);
    if (pd < sim.world.pond.r - 6) {
      const a = angleTo(sim.world.pond.x, sim.world.pond.y, rook.x, rook.y);
      rook.x = sim.world.pond.x + Math.cos(a) * (sim.world.pond.r - 6);
      rook.y = sim.world.pond.y + Math.sin(a) * (sim.world.pond.r - 6);
    }
    const cd = Math.hypot(rook.x - sim.world.circle.x, rook.y - sim.world.circle.y);
    if (cd < 52) {
      const a = angleTo(sim.world.circle.x, sim.world.circle.y, rook.x, rook.y);
      rook.x = sim.world.circle.x + Math.cos(a) * 52;
      rook.y = sim.world.circle.y + Math.sin(a) * 52;
    }

    // --- gathering, spear, needs, fire, wolves ---
    events |= stepGather(dt, input);
    sim.spearCooldown = Math.max(0, sim.spearCooldown - dt);
    sim.spearAnim = Math.max(0, sim.spearAnim - dt);
    sim.eatFlash = Math.max(0, sim.eatFlash - dt);
    if (input.spear) events |= spearThrust();
    stepNeeds(dt, phase);
    for (const fire of sim.campfires) {
      if (!fire.lit) continue;
      fire.fuel -= FIRE.burnPerSecond * dt;
      if (fire.fuel <= 0) {
        fire.fuel = 0;
        fire.lit = false;
        say('A campfire has died to embers — feed it wood');
      }
    }
    if (phase === 'night') stepWolves(dt);
    // Pick up dropped pelts by walking over them.
    for (const pelt of sim.pelts) {
      if (Math.hypot(rook.x - pelt.x, rook.y - pelt.y) < 30) {
        pelt.taken = true;
        sim.inv.pelt += 1;
        say('Wolf pelt taken — two make a cloak');
      }
    }
    sim.pelts = sim.pelts.filter((p) => !p.taken);
    if (sim.messageTimer > 0) {
      sim.messageTimer -= dt;
      if (sim.messageTimer <= 0) sim.message = '';
    }
    if (sim._lastHit) {
      sim._lastHit = false;
      events |= EVENT_HIT;
    }
    if (sim.over) events |= EVENT_OVER;
    return events;
  }

  function objective() {
    const phase = phaseOf(sim.time);
    if (sim.won) return 'The Vale Holds — dawn of day six';
    if (sim.over) return `Rook fell on day ${sim.day}`;
    if (phase === 'day') return `Day ${sim.day} — gather wood, stone and berries before dusk`;
    if (phase === 'dusk') return `Dusk — light a fire, the wolves come at dark`;
    return `Night ${sim.day} — hold the light, keep the fire fed`;
  }

  /** Jump the clock (used by the staged screenshot scenes). */
  function setClock(day, time) {
    sim.day = day;
    sim.time = time;
    sim.nightSpawned = phaseOf(time) === 'night';
  }

  /** Grant resources (used by the staged screenshot scenes). */
  function grant(items) {
    for (const key of Object.keys(items)) sim.inv[key] = (sim.inv[key] ?? 0) + items[key];
  }

  reset(seed);
  return {
    state: sim,
    reset,
    step,
    craft,
    useSlot,
    feedFire,
    say,
    objective,
    setClock,
    grant,
    spawnNightPack,
    lightRadiusAt,
    inSafeLight,
    phaseOf,
  };
}
