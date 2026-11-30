// All canvas drawing: the valley, its trees and fires, Rook with the
// lantern, the wolves, the night lighting, the HUD and every screen.
// Nothing here changes the simulation; it only paints what it is given.

import {
  VIEW, WORLD, ROOK, NEEDS, FIRE, WOLF, PALETTE, FONT, FONT_UI, RECIPES,
} from './config.js';
import { lightLevel, phaseOf } from './sim.js';
import { nodeRadius } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';
export const SCREEN_WIN = 'win';

const SLOT_SIZE = 56;
const SLOT_GAP = 10;
const SLOT_Y = 648;

function hexRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function mix(a, b, k) {
  const ca = hexRgb(a);
  const cb = hexRgb(b);
  const r = Math.round(ca[0] + (cb[0] - ca[0]) * k);
  const g = Math.round(ca[1] + (cb[1] - ca[1]) * k);
  const bl = Math.round(ca[2] + (cb[2] - ca[2]) * k);
  return `rgb(${r},${g},${bl})`;
}

function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

/** The four inventory slots, in logical coordinates. */
export function slotRects() {
  const total = 4 * SLOT_SIZE + 3 * SLOT_GAP;
  const x0 = (VIEW.width - total) / 2;
  return [0, 1, 2, 3].map((i) => ({ x: x0 + i * (SLOT_SIZE + SLOT_GAP), y: SLOT_Y, w: SLOT_SIZE, h: SLOT_SIZE }));
}

/** The seven craft-menu rows, in logical coordinates. */
export function recipeRects() {
  const rows = [];
  for (let i = 0; i < RECIPES.length; i += 1) {
    rows.push({ x: 892, y: 168 + i * 62, w: 336, h: 54 });
  }
  return rows;
}

export function createRenderer(canvas) {
  canvas.width = VIEW.width;
  canvas.height = VIEW.height;
  const ctx = canvas.getContext('2d');
  const lightCanvas = document.createElement('canvas');
  lightCanvas.width = VIEW.width;
  lightCanvas.height = VIEW.height;
  const lctx = lightCanvas.getContext('2d');
  let elapsed = 0;

  function camera(sim) {
    return {
      x: clamp(sim.rook.x - VIEW.width / 2, 0, WORLD.width - VIEW.width),
      y: clamp(sim.rook.y - VIEW.height / 2, 0, WORLD.height - VIEW.height),
    };
  }

  function drawGround(sim, cam, light) {
    const ground = mix(PALETTE.groundDay, PALETTE.groundNight, 1 - light);
    ctx.fillStyle = ground;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    // Cold hollows read as pale, frosted ground.
    for (const h of sim.world.hollows) {
      ctx.fillStyle = mix(PALETTE.groundCold, PALETTE.groundNight, (1 - light) * 0.6);
      ctx.beginPath();
      ctx.ellipse(h.x - cam.x, h.y - cam.y, h.r, h.r * 0.72, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    // Grass tufts.
    ctx.strokeStyle = 'rgba(0,0,0,0.18)';
    ctx.lineWidth = 2;
    for (const t of sim.world.tufts) {
      const sx = t.x - cam.x;
      const sy = t.y - cam.y;
      if (sx < -10 || sx > VIEW.width + 10 || sy < -10 || sy > VIEW.height + 10) continue;
      ctx.beginPath();
      ctx.moveTo(sx - t.s, sy);
      ctx.lineTo(sx - t.s * 0.4, sy - t.s * 2);
      ctx.moveTo(sx + t.s, sy);
      ctx.lineTo(sx + t.s * 0.4, sy - t.s * 2);
      ctx.stroke();
    }
    // The pond.
    const pond = sim.world.pond;
    ctx.fillStyle = mix(PALETTE.pond, PALETTE.pondDeep, 1 - light);
    ctx.beginPath();
    ctx.ellipse(pond.x - cam.x, pond.y - cam.y, pond.r, pond.r * 0.66, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(pond.x - cam.x, pond.y - cam.y, pond.r - 8, pond.r * 0.66 - 6, 0, 0.4, 2.2);
    ctx.stroke();
    // The ruined stone circle.
    const circle = sim.world.circle;
    for (let i = 0; i < 5; i += 1) {
      const a = (i / 5) * Math.PI * 2 + 0.5;
      const sx = circle.x + Math.cos(a) * 92 - cam.x;
      const sy = circle.y + Math.sin(a) * 92 - cam.y;
      ctx.fillStyle = i === 2 ? PALETTE.stoneDark : PALETTE.stone;
      ctx.beginPath();
      ctx.ellipse(sx, sy, 13, 30, Math.cos(a) * 0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(0,0,0,0.25)';
      ctx.beginPath();
      ctx.ellipse(sx, sy + 24, 16, 6, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(0,0,0,0.2)';
    ctx.beginPath();
    ctx.ellipse(circle.x - cam.x, circle.y - cam.y, 46, 30, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawNode(sim, cam, node, light) {
    const sx = node.x - cam.x;
    const sy = node.y - cam.y;
    if (sx < -80 || sx > VIEW.width + 80 || sy < -120 || sy > VIEW.height + 80) return;
    const sway = Math.sin(elapsed * 0.9 + node.sway) * 2;
    if (node.kind === 'pine') {
      const h = node.stage === 0 ? 62 : node.stage === 1 ? 84 : 104;
      ctx.fillStyle = PALETTE.pineTrunk;
      ctx.fillRect(sx - 5, sy - 8, 10, 26);
      ctx.fillStyle = mix(PALETTE.pineNeedle, '#1c2f22', 1 - light);
      for (let tier = 0; tier < 3; tier += 1) {
        const w = 46 - tier * 12;
        const y = sy - 10 - tier * (h / 3.4);
        ctx.beginPath();
        ctx.moveTo(sx - w / 2 + sway * (tier + 1) * 0.3, y + 22);
        ctx.lineTo(sx + sway * (tier + 1) * 0.3, y - 8);
        ctx.lineTo(sx + w / 2 + sway * (tier + 1) * 0.3, y + 22);
        ctx.closePath();
        ctx.fill();
      }
      // Ember tips smoulder at the branch ends.
      if (node.stage > 0) {
        const flicker = 0.6 + 0.4 * Math.sin(elapsed * 3 + node.sway * 5);
        ctx.fillStyle = flicker > 0.75 ? PALETTE.pineEmberHot : PALETTE.pineEmber;
        for (let i = 0; i < 3; i += 1) {
          const ex = sx + (i - 1) * 14 + sway;
          const ey = sy - 22 - i * 16;
          ctx.beginPath();
          ctx.arc(ex, ey, 3.2, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      if (node.stage === 0) {
        ctx.strokeStyle = 'rgba(0,0,0,0.4)';
        ctx.beginPath();
        ctx.moveTo(sx - 12, sy - 30);
        ctx.lineTo(sx + 10, sy - 52);
        ctx.stroke();
      }
    } else if (node.kind === 'boulder') {
      ctx.fillStyle = mix(PALETTE.boulder, PALETTE.boulderDark, 1 - light);
      ctx.beginPath();
      ctx.ellipse(sx, sy - 6, 30, 22, -0.15, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = PALETTE.boulderDark;
      ctx.beginPath();
      ctx.ellipse(sx - 8, sy - 14, 12, 8, -0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.18)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(sx - 16, sy - 18);
      ctx.lineTo(sx - 2, sy - 8);
      ctx.stroke();
    } else {
      // Bramble: a low thorny bush with red berries while it bears.
      ctx.fillStyle = mix(PALETTE.bramble, '#24301d', 1 - light);
      ctx.beginPath();
      ctx.ellipse(sx, sy - 4, 26, 16, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#2a351f';
      ctx.lineWidth = 2;
      for (let i = 0; i < 5; i += 1) {
        const a = -Math.PI * (0.15 + i * 0.16);
        ctx.beginPath();
        ctx.moveTo(sx, sy - 4);
        ctx.lineTo(sx + Math.cos(a) * 26, sy - 4 + Math.sin(a) * 20);
        ctx.stroke();
      }
      if (node.stage > 0) {
        ctx.fillStyle = PALETTE.berry;
        const berries = node.stage === 2 ? 6 : 3;
        for (let i = 0; i < berries; i += 1) {
          const a = (i / berries) * Math.PI * 2;
          ctx.beginPath();
          ctx.arc(sx + Math.cos(a) * 16, sy - 6 + Math.sin(a) * 9, 3.4, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  }

  function drawFire(sim, cam, fire) {
    const sx = fire.x - cam.x;
    const sy = fire.y - cam.y;
    ctx.fillStyle = PALETTE.boulderDark;
    for (let i = 0; i < 7; i += 1) {
      const a = (i / 7) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(sx + Math.cos(a) * 20, sy + Math.sin(a) * 14, 6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = '#5a3a22';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(sx - 12, sy + 4);
    ctx.lineTo(sx + 12, sy - 4);
    ctx.moveTo(sx - 12, sy - 4);
    ctx.lineTo(sx + 12, sy + 4);
    ctx.stroke();
    if (fire.lit) {
      const fl = 1 + 0.18 * Math.sin(elapsed * 9 + fire.x) + 0.1 * Math.sin(elapsed * 17 + fire.y);
      ctx.fillStyle = PALETTE.fireOuter;
      ctx.beginPath();
      ctx.moveTo(sx - 13, sy);
      ctx.quadraticCurveTo(sx - 8, sy - 34 * fl, sx, sy - 40 * fl);
      ctx.quadraticCurveTo(sx + 8, sy - 34 * fl, sx + 13, sy);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = PALETTE.fireMid;
      ctx.beginPath();
      ctx.moveTo(sx - 8, sy);
      ctx.quadraticCurveTo(sx - 4, sy - 22 * fl, sx, sy - 28 * fl);
      ctx.quadraticCurveTo(sx + 4, sy - 22 * fl, sx + 8, sy);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = PALETTE.fireCore;
      ctx.beginPath();
      ctx.ellipse(sx, sy - 8, 5, 10 * fl, 0, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = PALETTE.fireOuter;
      for (let i = 0; i < 4; i += 1) {
        ctx.beginPath();
        ctx.arc(sx - 8 + i * 5, sy - 4 - (i % 2) * 4, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  function drawShelter(sim, cam) {
    const s = sim.shelter;
    if (!s) return;
    const sx = s.x - cam.x;
    const sy = s.y - cam.y;
    ctx.fillStyle = '#6b4a2e';
    ctx.beginPath();
    ctx.moveTo(sx - 52, sy + 18);
    ctx.lineTo(sx, sy - 44);
    ctx.lineTo(sx + 52, sy + 18);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#3a2a1a';
    ctx.beginPath();
    ctx.moveTo(sx - 26, sy + 18);
    ctx.lineTo(sx, sy - 18);
    ctx.lineTo(sx + 26, sy + 18);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#2e2113';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(sx - 52, sy + 18);
    ctx.lineTo(sx, sy - 44);
    ctx.lineTo(sx + 52, sy + 18);
    ctx.stroke();
    if (s.drying) {
      // A wolf pelt draped over the shelter's ridge to dry.
      ctx.fillStyle = PALETTE.wolf;
      ctx.beginPath();
      ctx.ellipse(sx + 30, sy - 30, 16, 9, 0.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = PALETTE.wolfDark;
      ctx.beginPath();
      ctx.ellipse(sx + 30, sy - 30, 9, 5, 0.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawWolf(sim, cam, wolf) {
    const sx = wolf.x - cam.x;
    const sy = wolf.y - cam.y;
    const facing = Math.atan2(sim.rook.y - wolf.y, sim.rook.x - wolf.x);
    const scale = wolf.alpha ? 1.35 : 1;
    const bob = Math.sin(elapsed * 8 + wolf.x * 0.05) * 1.5;
    ctx.save();
    ctx.translate(sx, sy + bob);
    ctx.rotate(facing);
    ctx.scale(scale, scale);
    ctx.fillStyle = wolf.alpha ? PALETTE.alphaFur : PALETTE.wolf;
    ctx.beginPath();
    ctx.ellipse(0, 0, 26, 12, 0, 0, Math.PI * 2);
    ctx.fill();
    // A faint rim so the silhouette reads even beyond the lantern light.
    ctx.strokeStyle = 'rgba(205, 210, 225, 0.4)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(24, 0, 11, 8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(18, -7);
    ctx.lineTo(22, -16);
    ctx.lineTo(26, -6);
    ctx.moveTo(28, -6);
    ctx.lineTo(31, -14);
    ctx.lineTo(34, -4);
    ctx.fill();
    ctx.strokeStyle = wolf.alpha ? PALETTE.alphaFur : PALETTE.wolfDark;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(-24, 0);
    ctx.quadraticCurveTo(-36, -6, -34, -14);
    ctx.stroke();
    ctx.fillStyle = PALETTE.wolfEye;
    ctx.beginPath();
    ctx.arc(27, -3.5, 2.2, 0, Math.PI * 2);
    ctx.arc(27, 3.5, 2.2, 0, Math.PI * 2);
    ctx.fill();
    if (wolf.alpha) {
      ctx.strokeStyle = 'rgba(0,0,0,0.5)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(8, -8);
      ctx.lineTo(16, 2);
      ctx.stroke();
    }
    ctx.restore();
    // Health pips above a hurt wolf.
    if (wolf.hp < (wolf.alpha ? WOLF.alphaHp : WOLF.hp)) {
      const max = wolf.alpha ? WOLF.alphaHp : WOLF.hp;
      ctx.fillStyle = 'rgba(0,0,0,0.6)';
      ctx.fillRect(sx - 14, sy - 30 * scale, 28, 5);
      ctx.fillStyle = '#d84a3a';
      ctx.fillRect(sx - 13, sy - 29 * scale, 26 * (wolf.hp / max), 3);
    }
  }

  function drawRook(sim, cam) {
    const rook = sim.rook;
    const sx = rook.x - cam.x;
    const sy = rook.y - cam.y;
    const bob = rook.moving ? Math.sin(elapsed * 11) * 2 : Math.sin(elapsed * 2) * 0.8;
    const face = rook.facing;
    ctx.save();
    ctx.translate(sx, sy + bob);
    // Cloak.
    ctx.fillStyle = PALETTE.rookCloak;
    ctx.beginPath();
    ctx.moveTo(-13, 12);
    ctx.quadraticCurveTo(-15, -6, -6, -12);
    ctx.lineTo(6, -12);
    ctx.quadraticCurveTo(15, -6, 13, 12);
    ctx.closePath();
    ctx.fill();
    // Hood.
    ctx.fillStyle = PALETTE.rookHood;
    ctx.beginPath();
    ctx.arc(0, -16, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-10, -20);
    ctx.lineTo(0, -30);
    ctx.lineTo(10, -20);
    ctx.closePath();
    ctx.fill();
    // Face in shadow, two eyes catching the light.
    ctx.fillStyle = PALETTE.rookSkin;
    ctx.beginPath();
    ctx.arc(Math.cos(face) * 3, -15 + Math.sin(face) * 3, 6.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1a1210';
    ctx.beginPath();
    ctx.arc(Math.cos(face) * 5 - 2, -16 + Math.sin(face) * 3, 1.4, 0, Math.PI * 2);
    ctx.arc(Math.cos(face) * 5 + 2, -16 + Math.sin(face) * 3, 1.4, 0, Math.PI * 2);
    ctx.fill();
    // Spear, held low and ready.
    if (rook.hasSpear) {
      const tip = rook.spearAnim > 0 ? 26 : 0;
      ctx.strokeStyle = '#7a5a34';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(-Math.cos(face) * 10, -Math.sin(face) * 10);
      ctx.lineTo(Math.cos(face) * (30 + tip), Math.sin(face) * (30 + tip));
      ctx.stroke();
      ctx.fillStyle = '#c8ccd2';
      ctx.beginPath();
      ctx.moveTo(Math.cos(face) * (36 + tip), Math.sin(face) * (36 + tip));
      ctx.lineTo(Math.cos(face) * (26 + tip) - Math.sin(face) * 4, Math.sin(face) * (26 + tip) + Math.cos(face) * 4);
      ctx.lineTo(Math.cos(face) * (26 + tip) + Math.sin(face) * 4, Math.sin(face) * (26 + tip) - Math.cos(face) * 4);
      ctx.closePath();
      ctx.fill();
    }
    // The lantern, swinging at Rook's side.
    if (rook.lanternOn) {
      const swing = Math.sin(elapsed * 2.4) * 2;
      const lx = -Math.cos(face) * 16 + Math.sin(face) * 6;
      const ly = 2 + swing;
      ctx.strokeStyle = '#2a2118';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-Math.cos(face) * 8, -2);
      ctx.lineTo(lx, ly - 4);
      ctx.stroke();
      ctx.fillStyle = '#3a2c18';
      ctx.fillRect(lx - 5, ly - 6, 10, 12);
      ctx.fillStyle = PALETTE.lanternGlow;
      ctx.beginPath();
      ctx.arc(lx, ly, 4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    // Hold-to-gather progress ring.
    if (rook.gatherNode && rook.gatherProgress > 0) {
      const node = rook.gatherNode;
      const nx = node.x - cam.x;
      const ny = node.y - cam.y - nodeRadius(node.kind) - 14;
      ctx.strokeStyle = 'rgba(0,0,0,0.55)';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.arc(nx, ny, 12, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = '#ffd27a';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(nx, ny, 12, -Math.PI / 2, -Math.PI / 2 + rook.gatherProgress * Math.PI * 2);
      ctx.stroke();
    }
    // Eat flash.
    if (sim.eatFlash > 0) {
      ctx.fillStyle = `rgba(255, 210, 122, ${sim.eatFlash * 0.5})`;
      ctx.beginPath();
      ctx.arc(sx, sy - 14, 22, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawAsh(cam, light) {
    // Drifting ash: deterministic positions from the index and the clock,
    // so a staged screenshot is the same every time it is taken.
    const count = 70;
    ctx.fillStyle = light > 0.5 ? 'rgba(220,220,215,0.5)' : 'rgba(255,170,80,0.55)';
    for (let i = 0; i < count; i += 1) {
      const seedX = (i * 173.31) % VIEW.width;
      const seedY = (i * 97.13) % VIEW.height;
      const x = (seedX + elapsed * (6 + (i % 5) * 3) + cam.x * 0.2) % (VIEW.width + 20) - 10;
      const y = (seedY + elapsed * (14 + (i % 4) * 6)) % (VIEW.height + 20) - 10;
      ctx.beginPath();
      ctx.arc(x, y, i % 7 === 0 ? 2.4 : 1.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawLighting(sim, cam, light) {
    const dark = (1 - light) * 0.72;
    if (dark <= 0.01) return;
    lctx.clearRect(0, 0, VIEW.width, VIEW.height);
    lctx.globalCompositeOperation = 'source-over';
    lctx.fillStyle = `rgba(5, 8, 22, ${dark})`;
    lctx.fillRect(0, 0, VIEW.width, VIEW.height);
    // Punch warm holes in the dark wherever light burns.
    lctx.globalCompositeOperation = 'destination-out';
    const punch = (x, y, radius) => {
      const g = lctx.createRadialGradient(x, y, radius * 0.12, x, y, radius);
      g.addColorStop(0, 'rgba(0,0,0,1)');
      g.addColorStop(0.55, 'rgba(0,0,0,0.85)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      lctx.fillStyle = g;
      lctx.beginPath();
      lctx.arc(x, y, radius, 0, Math.PI * 2);
      lctx.fill();
    };
    const rook = sim.rook;
    if (rook.lanternOn) {
      punch(rook.x - cam.x, rook.y - cam.y, (rook.hasTorch ? ROOK.torchRadius : ROOK.lanternRadius) * 1.15);
    }
    for (const fire of sim.campfires) {
      if (fire.lit) punch(fire.x - cam.x, fire.y - cam.y, FIRE.lightRadius * 1.1);
    }
    if (sim.shelter) punch(sim.shelter.x - cam.x, sim.shelter.y - cam.y, 60);
    ctx.drawImage(lightCanvas, 0, 0);
    // Dusk bruises the sky purple.
    if (phaseOf(sim.time) === 'dusk') {
      ctx.fillStyle = 'rgba(90, 50, 110, 0.10)';
      ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    }
  }

  function bar(x, y, w, h, frac, color, label) {
    ctx.fillStyle = PALETTE.barBack;
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = color;
    ctx.fillRect(x + 1, y + 1, (w - 2) * clamp(frac, 0, 1), h - 2);
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = `600 12px ${FONT_UI}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, x + 6, y + h / 2);
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.textAlign = 'right';
    ctx.fillText(String(Math.round(frac * 100)), x + w - 6, y + h / 2);
  }

  function drawHud(sim, ui) {
    const rook = sim.rook;
    const phase = phaseOf(sim.time);
    // Top-left panel: the three needs and stamina.
    ctx.fillStyle = PALETTE.hudPanel;
    ctx.fillRect(14, 14, 300, 118);
    ctx.strokeStyle = 'rgba(255,255,255,0.14)';
    ctx.strokeRect(14.5, 14.5, 300, 118);
    bar(24, 24, 280, 18, rook.hp / NEEDS.maxHealth, PALETTE.barHealth, 'HEALTH');
    bar(24, 48, 280, 18, rook.hunger / NEEDS.maxHunger, PALETTE.barHunger, 'HUNGER');
    bar(24, 72, 280, 18, rook.warmth / NEEDS.maxWarmth, PALETTE.barWarmth, 'WARMTH');
    bar(24, 96, 280, 12, rook.stamina / NEEDS.maxStamina, PALETTE.barStamina, 'STAMINA');
    // Objective line.
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = `600 15px ${FONT_UI}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(ui.objective, 16, 156);
    // Day dial, top centre: a sun-and-moon arc over the day counter.
    const cx = VIEW.width / 2;
    ctx.fillStyle = PALETTE.hudPanel;
    ctx.beginPath();
    ctx.arc(cx, 44, 34, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.2)';
    ctx.beginPath();
    ctx.arc(cx, 44, 34, 0, Math.PI * 2);
    ctx.stroke();
    const frac = sim.time / 150;
    const ang = Math.PI + frac * Math.PI;
    const ox = cx + Math.cos(ang) * 22;
    const oy = 44 + Math.sin(ang) * 22;
    ctx.fillStyle = phase === 'night' ? '#e8e4d2' : '#ffd27a';
    ctx.beginPath();
    ctx.arc(ox, oy, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = `700 15px ${FONT_UI}`;
    ctx.textAlign = 'center';
    ctx.fillText(`DAY ${sim.day} / 5`, cx, 96);
    ctx.font = `600 12px ${FONT_UI}`;
    ctx.fillStyle = PALETTE.hudMuted;
    ctx.fillText(phase === 'day' ? 'daylight' : phase === 'dusk' ? 'dusk falls' : 'night', cx, 114);
    // Message line.
    if (sim.message) {
      ctx.fillStyle = '#ffe9b0';
      ctx.font = `600 15px ${FONT_UI}`;
      ctx.textAlign = 'center';
      ctx.fillText(sim.message, VIEW.width / 2, 140);
    }
    // Resource chips, above the inventory.
    const chips = [
      ['WOOD', sim.inv.wood], ['STONE', sim.inv.stone], ['FIBRE', sim.inv.fibre],
      ['BERRIES', sim.inv.berries], ['RESIN', sim.inv.resin], ['PELT', sim.inv.pelt],
    ];
    ctx.font = `700 13px ${FONT_UI}`;
    let chipX = VIEW.width / 2 - 190;
    for (const [label, count] of chips) {
      const text = `${label} ${count}`;
      const w = ctx.measureText(text).width + 16;
      ctx.fillStyle = PALETTE.hudPanel;
      ctx.fillRect(chipX, 606, w, 26);
      ctx.fillStyle = count > 0 ? PALETTE.hudText : PALETTE.hudMuted;
      ctx.textAlign = 'left';
      ctx.fillText(text, chipX + 8, 624);
      chipX += w + 6;
    }
    // Inventory slots 1-4.
    const slots = slotRects();
    const slotDefs = [
      { key: '1', name: 'Berries', count: sim.inv.berries, color: '#c73e4e' },
      { key: '2', name: 'Meal', count: sim.inv.meal, color: '#e8a33d' },
      { key: '3', name: 'Bandage', count: sim.inv.bandage, color: '#e8e4d2' },
      { key: '4', name: 'Lantern', count: rook.lanternOn ? 1 : 0, color: '#ffbe5c' },
    ];
    slots.forEach((r, i) => {
      const def = slotDefs[i];
      ctx.fillStyle = ui.craftOpen && i === 3 ? 'rgba(255,210,122,0.25)' : PALETTE.hudPanel;
      ctx.fillRect(r.x, r.y, r.w, r.h);
      ctx.strokeStyle = 'rgba(255,255,255,0.25)';
      ctx.strokeRect(r.x + 0.5, r.y + 0.5, r.w, r.h);
      ctx.fillStyle = def.color;
      ctx.beginPath();
      ctx.arc(r.x + r.w / 2, r.y + 22, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = PALETTE.hudText;
      ctx.font = `700 12px ${FONT_UI}`;
      ctx.textAlign = 'center';
      ctx.fillText(def.name, r.x + r.w / 2, r.y + 46);
      ctx.fillStyle = PALETTE.hudMuted;
      ctx.font = `600 11px ${FONT_UI}`;
      ctx.textAlign = 'left';
      ctx.fillText(def.key, r.x + 5, r.y + 13);
      if (def.count > 0) {
        ctx.fillStyle = PALETTE.hudText;
        ctx.font = `700 13px ${FONT_UI}`;
        ctx.textAlign = 'right';
        ctx.fillText(`x${def.count}`, r.x + r.w - 5, r.y + 13);
      }
    });
    // Hints, bottom left, clear of the inventory slots.
    ctx.fillStyle = PALETTE.hudMuted;
    ctx.font = `600 12px ${FONT_UI}`;
    ctx.textAlign = 'left';
    ctx.fillText('WASD move · Shift sprint · E gather · Q craft · F lantern · Space spear · G feed fire · P pause', 16, VIEW.height - 14);
    if (ui.muted) {
      ctx.fillStyle = PALETTE.hudText;
      ctx.textAlign = 'right';
      ctx.fillText('MUTED', VIEW.width - 16, VIEW.height - 14);
    }
  }

  function drawCraftMenu(sim, ui) {
    if (!ui.craftOpen) return;
    ctx.fillStyle = 'rgba(8, 10, 16, 0.55)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.fillStyle = PALETTE.hudPanel;
    ctx.fillRect(880, 96, 360, 520);
    ctx.strokeStyle = 'rgba(255,210,122,0.5)';
    ctx.strokeRect(880.5, 96.5, 360, 520);
    ctx.fillStyle = PALETTE.title;
    ctx.font = `700 20px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.fillText('CRAFT', 904, 128);
    ctx.fillStyle = PALETTE.hudMuted;
    ctx.font = `600 12px ${FONT_UI}`;
    ctx.fillText('Click a recipe, or press 5–0 and –', 904, 148);
    const rows = recipeRects();
    RECIPES.forEach((recipe, i) => {
      const r = rows[i];
      const owned = recipe.id === 'torch' ? sim.rook.hasTorch : recipe.id === 'spear' ? sim.rook.hasSpear : recipe.id === 'cloak' ? sim.rook.hasCloak : false;
      const afford = Object.keys(recipe.cost).every((k) => (sim.inv[k] ?? 0) >= recipe.cost[k]);
      const blocked = recipe.id === 'meal' && !sim.campfires.some((f) => f.lit && Math.hypot(f.x - sim.rook.x, f.y - sim.rook.y) < 230);
      ctx.fillStyle = ui.craftSelected === i ? 'rgba(255,210,122,0.22)' : 'rgba(255,255,255,0.05)';
      ctx.fillRect(r.x, r.y, r.w, r.h);
      ctx.strokeStyle = ui.craftSelected === i ? 'rgba(255,210,122,0.7)' : 'rgba(255,255,255,0.12)';
      ctx.strokeRect(r.x + 0.5, r.y + 0.5, r.w, r.h);
      ctx.fillStyle = owned ? '#7fc76a' : afford ? PALETTE.hudText : '#8a7f6d';
      ctx.font = `700 15px ${FONT_UI}`;
      ctx.fillText(`${recipe.name}${owned ? ' ✓' : ''}`, r.x + 12, r.y + 22);
      ctx.fillStyle = PALETTE.hudMuted;
      ctx.font = `600 12px ${FONT_UI}`;
      ctx.fillText(recipe.hint, r.x + 12, r.y + 42);
      const cost = Object.entries(recipe.cost).map(([k, v]) => `${v} ${k}`).join(' · ');
      ctx.fillStyle = afford ? '#9ec98a' : '#c76a5a';
      ctx.textAlign = 'right';
      ctx.fillText(blocked ? 'needs lit fire' : cost, r.x + r.w - 12, r.y + 22);
      ctx.textAlign = 'left';
    });
    ctx.fillStyle = PALETTE.hudMuted;
    ctx.font = `600 12px ${FONT_UI}`;
    ctx.fillText('Q or Esc to close', 904, 606);
  }

  function drawTitle(sim, ui) {
    ctx.fillStyle = 'rgba(10, 12, 20, 0.62)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.fillStyle = PALETTE.title;
    ctx.font = `700 84px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText('EMBERHOLD', VIEW.width / 2, 220);
    ctx.fillStyle = '#e8dcc2';
    ctx.font = `italic 26px ${FONT}`;
    ctx.fillText('Last Lantern of the Ashen Vale', VIEW.width / 2, 262);
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = `600 17px ${FONT_UI}`;
    const lines = [
      'Rook the lantern-keeper is stranded in a grey valley where ash-wolves prowl after dark.',
      'Gather wood, stone, fibre and berries by day. Craft a campfire, a spear, a shelter.',
      'Hold the light through five nights — and see the dawn of day six.',
      '',
      'WASD move · Shift sprint · E gather · Q craft · F lantern · Space spear · 1–4 use items',
      'G feed the fire · P pause · M mute',
    ];
    lines.forEach((line, i) => ctx.fillText(line, VIEW.width / 2, 330 + i * 28));
    const pulse = 0.6 + 0.4 * Math.sin(elapsed * 3);
    ctx.fillStyle = `rgba(255, 210, 122, ${pulse})`;
    ctx.font = `700 22px ${FONT_UI}`;
    ctx.fillText('Press Enter to begin', VIEW.width / 2, 540);
    if (ui.best > 0) {
      ctx.fillStyle = PALETTE.hudMuted;
      ctx.font = `600 15px ${FONT_UI}`;
      ctx.fillText(`Best run: ${ui.best} day${ui.best === 1 ? '' : 's'} survived`, VIEW.width / 2, 580);
    }
  }

  function drawPaused() {
    ctx.fillStyle = 'rgba(8, 10, 16, 0.6)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = `700 44px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText('PAUSED', VIEW.width / 2, 340);
    ctx.font = `600 17px ${FONT_UI}`;
    ctx.fillText('Press P to carry on', VIEW.width / 2, 384);
  }

  function drawOver(sim, ui) {
    ctx.fillStyle = 'rgba(12, 6, 8, 0.72)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.fillStyle = '#e86a5a';
    ctx.font = `700 56px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText('THE LANTERN GOES OUT', VIEW.width / 2, 300);
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = `600 19px ${FONT_UI}`;
    ctx.fillText(`Rook fell on day ${sim.day} of the Ashen Vale.`, VIEW.width / 2, 352);
    ctx.fillText(`${sim.stats.nodesGathered} nodes gathered · ${sim.stats.crafted} things crafted · ${sim.stats.wolvesDriven} wolves driven off`, VIEW.width / 2, 388);
    ctx.fillStyle = '#ffd27a';
    ctx.font = `700 20px ${FONT_UI}`;
    ctx.fillText('Press Enter to try again', VIEW.width / 2, 452);
  }

  function drawWin(sim) {
    ctx.fillStyle = 'rgba(20, 16, 8, 0.55)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.fillStyle = '#ffd27a';
    ctx.font = `700 64px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText('THE VALE HOLDS', VIEW.width / 2, 300);
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = `italic 24px ${FONT}`;
    ctx.fillText('Dawn of day six. The ash settles. Rook is still here.', VIEW.width / 2, 348);
    ctx.font = `600 18px ${FONT_UI}`;
    ctx.fillText(`${sim.stats.nodesGathered} nodes gathered · ${sim.stats.crafted} things crafted · ${sim.stats.wolvesDriven} wolves driven off`, VIEW.width / 2, 392);
    ctx.fillStyle = '#ffd27a';
    ctx.font = `700 20px ${FONT_UI}`;
    ctx.fillText('Press Enter to play again', VIEW.width / 2, 452);
  }

  function draw(sim, screen, ui) {
    elapsed += 1 / 60;
    const light = lightLevel(sim.time);
    const cam = camera(sim);
    // Sky tint behind everything, strongest at dusk and night.
    ctx.fillStyle = mix(PALETTE.skyDay, PALETTE.skyNight, 1 - light);
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    drawGround(sim, cam, light);
    for (const node of sim.world.nodes) drawNode(sim, cam, node, light);
    drawShelter(sim, cam);
    for (const fire of sim.campfires) drawFire(sim, cam, fire);
    for (const pelt of sim.pelts) {
      const sx = pelt.x - cam.x;
      const sy = pelt.y - cam.y;
      ctx.fillStyle = PALETTE.wolf;
      ctx.beginPath();
      ctx.ellipse(sx, sy, 15, 8, 0.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = PALETTE.wolfDark;
      ctx.beginPath();
      ctx.ellipse(sx, sy, 8, 4, 0.4, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const wolf of sim.wolves) drawWolf(sim, cam, wolf);
    drawRook(sim, cam);
    drawAsh(cam, light);
    drawLighting(sim, cam, light);
    if (screen === SCREEN_TITLE) {
      drawTitle(sim, ui);
      return;
    }
    drawHud(sim, ui);
    drawCraftMenu(sim, ui);
    if (screen === SCREEN_PAUSED) drawPaused();
    else if (screen === SCREEN_OVER) drawOver(sim, ui);
    else if (screen === SCREEN_WIN) drawWin(sim);
  }

  return { draw };
}
