// Mouse, touch and keyboard input, translated into field coordinates and discrete events.
// The canvas is scaled to fit the window, so every pointer position is unscaled back into
// the 1280x720 playfield before the game sees it. Right-click erases, like the eraser tool.

import { FIELD } from './config.js';
import { TOOLS } from './world.js';

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_RESET = 4;
export const ACTION_CLEAR = 8;
export const ACTION_DEMO = 16;
export const ACTION_MUTE = 32;

export function createInput(canvas) {
  const pointer = { x: 0, y: 0, inside: false, down: false, button: 0 };
  const events = [];
  let actions = 0;
  let toolKey = null;

  function toField(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const scale = Math.min(rect.width / FIELD.width, rect.height / FIELD.height);
    const ox = (rect.width - FIELD.width * scale) / 2;
    const oy = (rect.height - FIELD.height) / 2;
    return {
      x: (clientX - rect.left - ox) / scale,
      y: (clientY - rect.top - oy) / scale,
    };
  }

  function onMove(event) {
    const p = toField(event.clientX, event.clientY);
    pointer.x = p.x;
    pointer.y = p.y;
    pointer.inside = p.x >= 0 && p.x <= FIELD.width && p.y >= 0 && p.y <= FIELD.height;
    events.push({ type: 'move', x: p.x, y: p.y, button: pointer.button });
  }

  canvas.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    const p = toField(event.clientX, event.clientY);
    pointer.x = p.x;
    pointer.y = p.y;
    pointer.inside = true;
    pointer.down = true;
    pointer.button = event.button;
    events.push({ type: 'down', x: p.x, y: p.y, button: event.button });
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerup', (event) => {
    const p = toField(event.clientX, event.clientY);
    pointer.down = false;
    events.push({ type: 'up', x: p.x, y: p.y, button: event.button });
  });
  canvas.addEventListener('pointercancel', () => {
    pointer.down = false;
    pointer.inside = false;
  });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());

  window.addEventListener('keydown', (event) => {
    if (event.repeat) return;
    const key = event.key.toLowerCase();
    if (key === ' ' || key === 'enter') {
      actions |= ACTION_CONFIRM;
      event.preventDefault();
    } else if (key === 'p') actions |= ACTION_PAUSE;
    else if (key === 'r') actions |= ACTION_RESET;
    else if (key === 'c') actions |= ACTION_CLEAR;
    else if (key === 'n') actions |= ACTION_DEMO;
    else if (key === 'm') actions |= ACTION_MUTE;
    else if (key === 'escape') toolKey = 'cancel';
    else {
      const tool = TOOLS.find((t) => t.key === key);
      if (tool) toolKey = tool.id;
    }
  });

  function takeActions() {
    const taken = actions;
    actions = 0;
    return taken;
  }

  function takeToolKey() {
    const taken = toolKey;
    toolKey = null;
    return taken;
  }

  function takeEvents() {
    return events.splice(0, events.length);
  }

  return { pointer, takeActions, takeToolKey, takeEvents };
}
