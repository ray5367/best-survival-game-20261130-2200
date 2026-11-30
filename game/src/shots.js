// The four screenshot scenes behind ?shot=midday|dusk|night|dawn. Each one
// plays the real simulation forward from a fresh world for a fixed number
// of steps, steered by the same rules a player uses — resources granted,
// then crafted through the real craft path — so the frame is what a real
// game looks like, and the same seed always gives the same frame.

import { STEP } from './config.js';
import { SCREEN_PLAY } from './render.js';
import { nodeRadius } from './world.js';

function nearestPineTo(sim, x, y) {
  let best = null;
  let bestD = Infinity;
  for (const node of sim.state.world.nodes) {
    if (node.kind !== 'pine' || node.stage === 0) continue;
    const d = Math.hypot(node.x - x, node.y - y);
    if (d < bestD) {
      bestD = d;
      best = node;
    }
  }
  return best;
}

function stepN(sim, n, input) {
  const idle = { dx: 0, dy: 0, sprint: false, gather: false, spear: false };
  for (let i = 0; i < n; i += 1) sim.step(STEP, input ?? idle);
}

function faceRookAt(sim, x, y) {
  sim.state.rook.x = x;
  sim.state.rook.y = y;
}

/** Craft a placed structure, turning Rook until open ground is found. */
function placeCraft(sim, id) {
  for (let i = 0; i < 8; i += 1) {
    sim.state.rook.facing = (i / 8) * Math.PI * 2;
    if (sim.craft(id)) return true;
  }
  return false;
}

export function stageShot(name, sim) {
  const seed = 7;
  sim.reset(seed);
  const s = sim.state;
  const circle = s.world.circle;

  if (name === 'midday') {
    // Midday of day one: Rook mid-chop at an ember-pine by the stone
    // circle, the pond in view, pockets already holding wood and berries.
    sim.setClock(1, 35);
    sim.grant({ wood: 4, berries: 3, stone: 2 });
    const pine = nearestPineTo(sim, circle.x, circle.y);
    faceRookAt(sim, pine.x - nodeRadius('pine') - 26, pine.y + 8);
    s.rook.facing = Math.atan2(pine.y - s.rook.y, pine.x - s.rook.x);
    s.rook.gatherNode = pine;
    s.rook.gatherProgress = 0.55;
    stepN(sim, 6, { dx: 0, dy: 0, sprint: false, gather: true, spear: false });
    return { screen: SCREEN_PLAY, info: { scene: 'midday', day: 1, wood: s.inv.wood, berries: s.inv.berries } };
  }

  if (name === 'dusk') {
    // Dusk: the campfire is lit, the shelter stands behind it, and the
    // craft menu is open on the spear while the sky bruises purple.
    sim.grant({ wood: 10, stone: 8, fibre: 6, resin: 2, berries: 4 });
    faceRookAt(sim, circle.x + 150, circle.y + 90);
    placeCraft(sim, 'campfire');
    placeCraft(sim, 'shelter');
    sim.craft('torch');
    sim.setClock(1, 82);
    stepN(sim, 30);
    return { screen: SCREEN_PLAY, info: { scene: 'dusk', craftOpen: true, craftSelected: 2 } };
  }

  if (name === 'night') {
    // Night: three ash-wolves circle at the edge of the lantern light
    // while the campfire burns and Rook holds the spear, warmth falling.
    sim.grant({ wood: 8, stone: 6, fibre: 4, berries: 2, resin: 1 });
    faceRookAt(sim, circle.x + 150, circle.y + 90);
    placeCraft(sim, 'campfire');
    sim.craft('spear');
    sim.craft('torch');
    sim.setClock(1, 112);
    s.rook.warmth = 55;
    // Step out from the fire's warmth so the cold bites: Rook holds the
    // lantern light alone, the fire burning behind, wolves at its edge.
    s.rook.x = s.campfires[0].x + 280;
    s.rook.y = s.campfires[0].y + 30;
    s.rook.facing = Math.PI;
    const lightR = 185;
    const wolfAngles = [-2.4, -0.5, 1.3];
    for (let i = 0; i < 3; i += 1) {
      const a = wolfAngles[i];
      s.wolves.push({
        x: s.rook.x + Math.cos(a) * (lightR + 46),
        y: s.rook.y + Math.sin(a) * (lightR + 46),
        hp: 2, alpha: false, angle: a, biteTimer: 0, lungeTimer: 0, retreatTimer: 0, state: 'approach',
      });
    }
    stepN(sim, 90);
    return { screen: SCREEN_PLAY, info: { scene: 'night', wolves: s.wolves.length, warmth: Math.round(s.rook.warmth) } };
  }

  // Dawn of day four: the finished camp — shelter, campfire, a pelt
  // drying on the ridge — and Rook eating a cooked meal as the sun rises.
  sim.setClock(4, 2);
  sim.grant({ wood: 12, stone: 8, fibre: 8, pelt: 2, berries: 6, meal: 1 });
  faceRookAt(sim, circle.x + 150, circle.y + 90);
  placeCraft(sim, 'campfire');
  placeCraft(sim, 'shelter');
  sim.craft('cloak');
  if (s.shelter) s.shelter.drying = true;
  s.rook.x = s.campfires[0].x + 70;
  s.rook.y = s.campfires[0].y + 46;
  s.rook.facing = Math.atan2(s.campfires[0].y - s.rook.y, s.campfires[0].x - s.rook.x);
  sim.useSlot(1);
  stepN(sim, 12);
  return { screen: SCREEN_PLAY, info: { scene: 'dawn', day: 4, campfire: s.campfires.length, shelter: !!s.shelter } };
}
