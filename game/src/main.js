// Boot and the one loop: input is read every frame, the world advances in
// fixed 1/60 s steps (several in a slow frame, none in a fast one), and the
// renderer paints what is there. The game moves between five screens:
// title, play, paused, game over and win.
//
// ?seed=N fixes the valley. ?shot=midday|dusk|night|dawn (with &seed=N)
// stages that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.

import { BEST_KEY, STEP } from './config.js';
import { createSim, EVENT_GATHER, EVENT_HIT, EVENT_OVER, EVENT_WIN, EVENT_DAWN, EVENT_WOLF_DOWN, EVENT_CRAFT, EVENT_EAT, phaseOf } from './sim.js';
import {
  ACTION_CONFIRM, ACTION_PAUSE, ACTION_CRAFT, ACTION_LANTERN, ACTION_SPEAR,
  ACTION_FEED, ACTION_MUTE, createInput,
} from './input.js';
import { createAudio } from './audio.js';
import {
  createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE,
  SCREEN_WIN, slotRects, recipeRects,
} from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const sim = createSim(seed);
const renderer = createRenderer(canvas);
const audio = createAudio();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best run then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, sim);
  window.__shot = scene.info;
  let painted = 0;
  function paint() {
    renderer.draw(sim.state, scene.screen, {
      objective: sim.objective(),
      best: readBest(),
      craftOpen: scene.info.craftOpen ?? false,
      craftSelected: scene.info.craftSelected ?? -1,
      muted: audio.muted,
    });
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  let craftOpen = false;
  let craftSelected = -1;
  let lastPhase = 'day';

  // The play-test driver reads this, and so does the pause-on-hide rule.
  window.__game = { screen, sim, state: sim.state };

  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    audio.unlock();
    sim.reset(Math.floor(Math.random() * 4294967296));
    accumulator = 0;
    craftOpen = false;
    lastPhase = 'day';
    screen = SCREEN_PLAY;
    window.__game.screen = screen;
    announce('Playing. Gather wood and stone before dusk.');
  }

  function endGame(won) {
    screen = won ? SCREEN_WIN : SCREEN_OVER;
    window.__game.screen = screen;
    const days = won ? 6 : sim.state.day;
    if (days > best) {
      best = days;
      saveBest(best);
    }
    announce(won ? 'The Vale Holds. You survived all five nights.' : `Game over. Rook fell on day ${sim.state.day}.`);
    if (won) audio.win();
    else audio.lose();
  }

  function handleActions() {
    const actions = input.takeActions();
    const slot = input.takeSlot();
    const craftKey = input.takeCraft();
    const click = input.takeClick();

    if (actions & ACTION_MUTE) {
      audio.unlock();
      const muted = audio.toggleMute();
      announce(muted ? 'Muted.' : 'Sound on.');
    }
    if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      window.__game.screen = screen;
      announce('Paused.');
      return;
    }
    if (actions & ACTION_PAUSE && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      window.__game.screen = screen;
      announce('Playing.');
      return;
    }
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER || screen === SCREEN_WIN)) {
      // A click on the title screen also counts as confirm; keyboard Enter the same.
      if (click && screen !== SCREEN_TITLE) {
        // Clicking the end screens still restarts — there is nothing else to click.
      }
      startGame();
      return;
    }
    if (screen !== SCREEN_PLAY) return;

    if (actions & ACTION_CRAFT) {
      craftOpen = !craftOpen;
      craftSelected = -1;
      audio.unlock();
    }
    if (craftOpen) {
      if (craftKey >= 0) {
        const before = sim.state.stats.crafted;
        sim.step(0, { dx: 0, dy: 0, sprint: false, gather: false, spear: false, craftIndex: craftKey });
        if (sim.state.stats.crafted > before) audio.craft();
      }
      if (click) {
        const rows = recipeRects();
        for (let i = 0; i < rows.length; i += 1) {
          const r = rows[i];
          if (click.x >= r.x && click.x <= r.x + r.w && click.y >= r.y && click.y <= r.y + r.h) {
            const before = sim.state.stats.crafted;
            sim.step(0, { dx: 0, dy: 0, sprint: false, gather: false, spear: false, craftIndex: i });
            if (sim.state.stats.crafted > before) audio.craft();
            break;
          }
        }
      }
      const pointer = input.pointer();
      const rows = recipeRects();
      craftSelected = -1;
      for (let i = 0; i < rows.length; i += 1) {
        const r = rows[i];
        if (pointer.x >= r.x && pointer.x <= r.x + r.w && pointer.y >= r.y && pointer.y <= r.y + r.h) {
          craftSelected = i;
          break;
        }
      }
    } else if (click) {
      const slots = slotRects();
      for (let i = 0; i < slots.length; i += 1) {
        const r = slots[i];
        if (click.x >= r.x && click.x <= r.x + r.w && click.y >= r.y && click.y <= r.y + r.h) {
          sim.useSlot(i);
          break;
        }
      }
    }
    if (slot >= 0) {
      const before = sim.state.inv;
      void before;
      sim.useSlot(slot);
    }
    // Discrete one-shot actions are passed into the next step through this frame's input.
    pendingActions.spear = Boolean(actions & ACTION_SPEAR);
    pendingActions.lantern = Boolean(actions & ACTION_LANTERN);
    pendingActions.feed = Boolean(actions & ACTION_FEED);
  }

  const pendingActions = { spear: false, lantern: false, feed: false };

  function step() {
    if (screen === SCREEN_TITLE) return;
    const dir = input.direction();
    const events = sim.step(STEP, {
      dx: dir.dx, dy: dir.dy, sprint: dir.sprint, gather: dir.gather,
      spear: pendingActions.spear, lantern: pendingActions.lantern, feed: pendingActions.feed,
      craftIndex: -1, slot: -1,
    });
    pendingActions.spear = false;
    pendingActions.lantern = false;
    pendingActions.feed = false;
    const phase = phaseOf(sim.state.time);
    if (phase === 'night' && lastPhase !== 'night') audio.growl();
    if (events & EVENT_DAWN) audio.dawn();
    lastPhase = phase;
    if (events & EVENT_GATHER) audio.chop();
    if (events & EVENT_CRAFT) audio.craft();
    if (events & EVENT_EAT) audio.eat();
    if (events & EVENT_HIT) {
      audio.bite();
      announce(`A wolf bit Rook. Health ${Math.round(sim.state.rook.hp)}.`);
    }
    if (events & EVENT_WOLF_DOWN) {
      audio.wolfDown();
      announce('A wolf falls — a pelt lies in the ash.');
    }
    if (events & EVENT_WIN) endGame(true);
    else if (events & EVENT_OVER) endGame(false);
    // Fire crackle follows the nearest lit fire.
    let nearest = Infinity;
    for (const fire of sim.state.campfires) {
      if (!fire.lit) continue;
      nearest = Math.min(nearest, Math.hypot(fire.x - sim.state.rook.x, fire.y - sim.state.rook.y));
    }
    audio.setCrackle(nearest === Infinity ? 0 : Math.max(0, 1 - nearest / 420));
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_PLAY) {
      while (accumulator >= STEP && screen === SCREEN_PLAY) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(sim.state, screen, {
      objective: sim.objective(),
      best,
      craftOpen,
      craftSelected,
      muted: audio.muted,
    });
  }

  // Leaving the tab pauses a running game rather than letting wolves hunt unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      window.__game.screen = screen;
      announce('Paused.');
    }
  });

  announce('Emberhold. Press Enter to begin.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
