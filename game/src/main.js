// Boot and the one loop: pointer events are drained every frame, the world advances in
// fixed 1/60 s steps (several in a slow frame, none in a fast one), and the renderer paints
// what is there. The game moves between title, play and paused; a sandbox never ends, so
// there is no game-over screen in normal play.
//
// ?seed=N fixes the random demo. ?shot=start|play|end (with &seed=N) stages that scene
// instead of running the loop, paints it twice and sets window.__shotReady for a screenshot.

import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld } from './world.js';
import { EVENT_BREAK, EVENT_HIT, EVENT_STAR } from './physics.js';
import {
  ACTION_CLEAR, ACTION_CONFIRM, ACTION_DEMO, ACTION_MUTE, ACTION_PAUSE, ACTION_RESET,
  createInput,
} from './input.js';
import { createRenderer, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { createSound } from './sound.js';
import { stageShot } from './shots.js';

const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const sound = createSound();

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
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function syncToolbar() {
  for (const button of document.querySelectorAll('#toolbar [data-tool]')) {
    button.classList.toggle('active', button.dataset.tool === world.state.tool);
    button.setAttribute('aria-pressed', button.dataset.tool === world.state.tool ? 'true' : 'false');
  }
  const pause = document.getElementById('btn-pause');
  if (pause) pause.textContent = world.state.paused ? 'Resume' : 'Pause';
  const soundButton = document.getElementById('btn-sound');
  if (soundButton) soundButton.textContent = world.state.muted ? 'Sound off' : 'Sound on';
}

function runShot(name) {
  const scene = stageShot(name, world);
  function paint() {
    renderer.draw(world, scene.screen, scene.best, { x: 0, y: 0, inside: false }, 4);
  }
  // Paint synchronously, then again on resize, animation frame and a short timer:
  // resizing the canvas wipes it, and headless screenshot runs resize the window
  // after load, so a single paint can be erased before the shot is taken.
  paint();
  window.addEventListener('resize', paint);
  requestAnimationFrame(paint);
  setTimeout(paint, 100);
  window.__shotReady = true;
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  let startedAt = last;

  world.buildStarterTower();
  syncToolbar();

  for (const button of document.querySelectorAll('#toolbar [data-tool]')) {
    button.addEventListener('click', () => {
      world.state.tool = button.dataset.tool;
      world.state.beamStart = null;
      world.state.beamGhost = null;
      syncToolbar();
    });
  }
  document.getElementById('btn-pause').addEventListener('click', () => {
    if (screen === SCREEN_PLAY) screen = SCREEN_PAUSED;
    else if (screen === SCREEN_PAUSED) screen = SCREEN_PLAY;
    syncToolbar();
  });
  document.getElementById('btn-reset').addEventListener('click', () => {
    world.reset();
    world.buildStarterTower();
    screen = SCREEN_PLAY;
  });
  document.getElementById('btn-clear').addEventListener('click', () => {
    world.reset();
    screen = SCREEN_PLAY;
  });
  document.getElementById('btn-demo').addEventListener('click', () => {
    world.buildDemo();
    screen = SCREEN_PLAY;
  });
  document.getElementById('btn-sound').addEventListener('click', () => {
    world.state.muted = !world.state.muted;
    sound.setMuted(world.state.muted);
    syncToolbar();
  });

  function announce(message) {
    status.textContent = message;
  }

  function updateScore() {
    world.refreshScore();
    if (world.state.score > best) {
      best = world.state.score;
      saveBest(best);
    }
  }

  function handlePointerEvents() {
    for (const event of input.takeEvents()) {
      if (event.type === 'down' && screen === SCREEN_TITLE) {
        screen = SCREEN_PLAY;
        announce('Building. Pick a tool below.');
        continue;
      }
      if (screen !== SCREEN_PLAY) continue;
      if (event.type === 'down') {
        if (event.button === 2) {
          if (world.eraseAt(event.x, event.y)) sound.erase();
          continue;
        }
        const tool = world.state.tool;
        if (tool === 'beam') {
          const snapped = world.snapPoint(event.x, event.y);
          world.state.beamStart = { x: snapped.x, y: snapped.y };
          world.state.beamGhost = { x: snapped.x, y: snapped.y };
        } else if (tool === 'grab') {
          let nearest = null;
          let nearestDist = 36;
          for (const p of world.physics.particles) {
            const d = Math.hypot(p.x - event.x, p.y - event.y);
            if (d < nearestDist) { nearestDist = d; nearest = p; }
          }
          if (nearest) world.state.grab = { particle: nearest, x: event.x, y: event.y };
        } else if (tool === 'eraser') {
          if (world.eraseAt(event.x, event.y)) sound.erase();
        } else {
          world.spawnAt(tool, event.x, event.y);
          sound.spawn();
        }
      } else if (event.type === 'move') {
        if (world.state.beamStart) {
          world.state.beamGhost = world.snapPoint(event.x, event.y);
        }
        if (world.state.grab) {
          world.state.grab.x = event.x;
          world.state.grab.y = event.y;
        }
      } else if (event.type === 'up') {
        if (world.state.beamStart) {
          const ghost = world.state.beamGhost || { x: event.x, y: event.y };
          if (world.placeBeam(world.state.beamStart.x, world.state.beamStart.y, ghost.x, ghost.y)) {
            sound.place();
          }
          world.state.beamStart = null;
          world.state.beamGhost = null;
        }
        world.state.grab = null;
      }
    }
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_CONFIRM && screen === SCREEN_TITLE) {
      screen = SCREEN_PLAY;
      announce('Building. Pick a tool below.');
    } else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
      syncToolbar();
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
      syncToolbar();
    }
    if (actions & ACTION_RESET) {
      world.reset();
      world.buildStarterTower();
      screen = SCREEN_PLAY;
    }
    if (actions & ACTION_CLEAR) {
      world.reset();
      screen = SCREEN_PLAY;
    }
    if (actions & ACTION_DEMO) {
      world.buildDemo();
      screen = SCREEN_PLAY;
    }
    if (actions & ACTION_MUTE) {
      world.state.muted = !world.state.muted;
      sound.setMuted(world.state.muted);
      syncToolbar();
    }
    const toolKey = input.takeToolKey();
    if (toolKey === 'cancel') {
      world.state.beamStart = null;
      world.state.beamGhost = null;
      world.state.grab = null;
    } else if (toolKey) {
      world.state.tool = toolKey;
      world.state.beamStart = null;
      world.state.beamGhost = null;
      syncToolbar();
    }
  }

  function step() {
    const events = world.physics.step(world.state.grab);
    if (events & EVENT_BREAK) {
      sound.snap();
      announce('A beam snapped.');
    } else if (events & EVENT_HIT) {
      sound.thud();
    }
    if (events & EVENT_STAR) {
      world.onStar();
      sound.star();
      announce(`Star reached. Score ${world.state.score}.`);
    }
    updateScore();
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    handlePointerEvents();
    if (screen === SCREEN_PLAY) {
      while (accumulator >= STEP) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world, screen, best, input.pointer, (now - startedAt) / 1000);
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
      syncToolbar();
    }
  });

  announce('Tumble Yard. Press Space or click to start building.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
