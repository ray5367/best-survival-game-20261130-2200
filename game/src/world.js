// The valley itself: where the pond, the ruined stone circle, the cold
// hollows and every gatherable node sit. Generation is seeded, so the same
// seed always builds the same valley. Nodes carry a growth stage (2 full,
// 1 half, 0 spent) and regrow one stage each dawn.

import { WORLD } from './config.js';

export const KIND_PINE = 'pine';
export const KIND_BOULDER = 'boulder';
export const KIND_BRAMBLE = 'bramble';

const NODE_RADIUS = { pine: 22, boulder: 26, bramble: 20 };

export function nodeRadius(kind) {
  return NODE_RADIUS[kind];
}

/** Distance between two points. */
function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

function clearOf(x, y, spots, margin) {
  for (const s of spots) {
    if (dist(x, y, s.x, s.y) < s.r + margin) return false;
  }
  return true;
}

/**
 * Build a fresh valley from `rng`. The stone circle sits near the centre,
 * the pond to its west, two cold hollows to the north-east and south-west,
 * and nodes scattered everywhere else with room to walk between them.
 */
export function createWorld(rng) {
  const circle = { x: WORLD.width / 2, y: WORLD.height / 2 - 40, r: 130 };
  const pond = { x: WORLD.width / 2 - 430, y: WORLD.height / 2 + 130, r: 150 };
  const hollows = [
    { x: WORLD.width / 2 + 520, y: WORLD.height / 2 - 330, r: 130 },
    { x: WORLD.width / 2 - 560, y: WORLD.height / 2 - 380, r: 120 },
  ];
  const keepOut = [
    { x: circle.x, y: circle.y, r: circle.r + 40 },
    { x: pond.x, y: pond.y, r: pond.r + 20 },
    ...hollows.map((h) => ({ x: h.x, y: h.y, r: h.r })),
  ];

  const nodes = [];
  let id = 0;
  const scatter = (kind, count) => {
    let placed = 0;
    let tries = 0;
    while (placed < count && tries < count * 40) {
      tries += 1;
      const x = rng.range(90, WORLD.width - 90);
      const y = rng.range(90, WORLD.height - 90);
      if (!clearOf(x, y, keepOut, 30)) continue;
      if (!clearOf(x, y, nodes.map((n) => ({ x: n.x, y: n.y, r: nodeRadius(n.kind) })), 46)) continue;
      nodes.push({ id: id++, kind, x, y, stage: 2, sway: rng.range(0, Math.PI * 2) });
      placed += 1;
    }
  };
  scatter(KIND_PINE, 26);
  scatter(KIND_BOULDER, 16);
  scatter(KIND_BRAMBLE, 18);

  // A few ash tufts and pebbles for texture, placed once and never moving.
  const tufts = [];
  for (let i = 0; i < 160; i += 1) {
    tufts.push({ x: rng.range(20, WORLD.width - 20), y: rng.range(20, WORLD.height - 20), s: rng.range(2, 6) });
  }

  return { circle, pond, hollows, nodes, tufts };
}

/** The nearest node of any kind within `range` of (x, y), or null. */
export function nearestNode(world, x, y, range) {
  let best = null;
  let bestD = range;
  for (const node of world.nodes) {
    if (node.stage === 0) continue;
    const d = dist(x, y, node.x, node.y);
    if (d < bestD) {
      bestD = d;
      best = node;
    }
  }
  return best;
}

/** Is (x, y) open ground — not inside the pond, a node, or the stone circle? */
export function openGround(world, x, y, margin) {
  if (dist(x, y, world.pond.x, world.pond.y) < world.pond.r + margin) return false;
  if (dist(x, y, world.circle.x, world.circle.y) < 46 + margin) return false;
  for (const node of world.nodes) {
    if (dist(x, y, node.x, node.y) < nodeRadius(node.kind) + margin) return false;
  }
  return x > 40 && x < WORLD.width - 40 && y > 40 && y < WORLD.height - 40;
}

/** Inside one of the cold hollows, where the night cold bites harder. */
export function inHollow(world, x, y) {
  for (const h of world.hollows) {
    if (dist(x, y, h.x, h.y) < h.r) return true;
  }
  return false;
}

/** Distance from (x, y) to the pond's edge, for the renderer's shore tint. */
export function pondDistance(world, x, y) {
  return dist(x, y, world.pond.x, world.pond.y) - world.pond.r;
}
