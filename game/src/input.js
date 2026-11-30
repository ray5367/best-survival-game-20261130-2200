// Keyboard and mouse input. Keys are read every frame into a movement
// vector; discrete actions (confirm, pause, craft, slots, spear, lantern,
// feed, mute) are queued as one-shot events the loop takes each frame.
// Mouse clicks land on the canvas in logical coordinates for the craft menu
// and the inventory slots.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_CRAFT = 4;
export const ACTION_LANTERN = 8;
export const ACTION_SPEAR = 16;
export const ACTION_FEED = 32;
export const ACTION_MUTE = 64;

const KEY_MAP = {
  KeyW: 'up', ArrowUp: 'up',
  KeyS: 'down', ArrowDown: 'down',
  KeyA: 'left', ArrowLeft: 'left',
  KeyD: 'right', ArrowRight: 'right',
  ShiftLeft: 'sprint', ShiftRight: 'sprint',
  KeyE: 'gather',
};

export function createInput(canvas) {
  const held = new Set();
  let actions = 0;
  let slotPressed = -1;
  let craftPressed = -1;
  let click = null;
  let lastPointer = { x: 0, y: 0 };

  function keyDown(event) {
    const mapped = KEY_MAP[event.code];
    if (mapped) {
      held.add(mapped);
      event.preventDefault();
      return;
    }
    if (event.repeat) return;
    switch (event.code) {
      case 'Enter':
      case 'Space':
        if (event.code === 'Space') actions |= ACTION_SPEAR;
        else actions |= ACTION_CONFIRM;
        event.preventDefault();
        break;
      case 'KeyP': actions |= ACTION_PAUSE; break;
      case 'KeyQ': actions |= ACTION_CRAFT; break;
      case 'KeyF': actions |= ACTION_LANTERN; break;
      case 'KeyG': actions |= ACTION_FEED; break;
      case 'KeyM': actions |= ACTION_MUTE; break;
      case 'Digit1': slotPressed = 0; break;
      case 'Digit2': slotPressed = 1; break;
      case 'Digit3': slotPressed = 2; break;
      case 'Digit4': slotPressed = 3; break;
      case 'Digit5': craftPressed = 0; break;
      case 'Digit6': craftPressed = 1; break;
      case 'Digit7': craftPressed = 2; break;
      case 'Digit8': craftPressed = 3; break;
      case 'Digit9': craftPressed = 4; break;
      case 'Digit0': craftPressed = 5; break;
      case 'Minus': craftPressed = 6; break;
      default: break;
    }
  }

  function keyUp(event) {
    const mapped = KEY_MAP[event.code];
    if (mapped) held.delete(mapped);
  }

  function pointer(event) {
    const rect = canvas.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / rect.width) * 1280;
    const y = ((event.clientY - rect.top) / rect.height) * 720;
    lastPointer = { x, y };
    return { x, y };
  }

  window.addEventListener('keydown', keyDown);
  window.addEventListener('keyup', keyUp);
  canvas.addEventListener('pointermove', pointer);
  canvas.addEventListener('pointerdown', (event) => {
    click = pointer(event);
    actions |= ACTION_CONFIRM;
  });

  return {
    direction() {
      let dx = 0;
      let dy = 0;
      if (held.has('left')) dx -= 1;
      if (held.has('right')) dx += 1;
      if (held.has('up')) dy -= 1;
      if (held.has('down')) dy += 1;
      return { dx, dy, sprint: held.has('sprint'), gather: held.has('gather') };
    },
    takeActions() {
      const out = actions;
      actions = 0;
      return out;
    },
    takeSlot() {
      const out = slotPressed;
      slotPressed = -1;
      return out;
    },
    takeCraft() {
      const out = craftPressed;
      craftPressed = -1;
      return out;
    },
    takeClick() {
      const out = click;
      click = null;
      return out;
    },
    pointer() {
      return lastPointer;
    },
  };
}
