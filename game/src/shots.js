// The screenshot scenes behind ?shot=start|play|end. Each one plays the real rules forward
// from a fresh world for a fixed number of steps, so the frame is what a short game really
// looks like and the same seed always gives the same frame. No autopilot is needed: the
// scenes are built with the same spawn calls a player uses.

import { FIELD, STEP } from './config.js';
import { EVENT_STAR } from './physics.js';
import { SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 1.5;
const PLAY_SECONDS = 3.2;
const END_SECONDS = 9;

/** Roll the demo cart to the right: a wheel's previous position sets its velocity. */
function rollCart(world, speed) {
  for (const p of world.physics.particles) {
    if (p.kind === 'wheel') p.px = p.x - speed;
  }
}

function simulate(world, seconds, dropAt) {
  const steps = Math.round(seconds / STEP);
  let events = 0;
  for (let i = 0; i < steps; i += 1) {
    if (dropAt) {
      for (const drop of dropAt) {
        if (i === drop.step) world.physics.addWrecker(drop.x, drop.y);
      }
    }
    const e = world.physics.step(null);
    events |= e;
    if (e & EVENT_STAR) world.onStar();
  }
  return events;
}

/**
 * Set `world` to the named scene (start, play or end; any other name is start) and return the
 * screen to draw over it and the best score to show.
 */
export function stageShot(name, world) {
  world.reset();
  if (name === 'play') {
    world.buildDemo();
    rollCart(world, 2.5);
    world.physics.addBall(760, 140);
    simulate(world, PLAY_SECONDS, [{ step: 120, x: 740, y: 200 }]);
    return { screen: SCREEN_PLAY, best: 0 };
  }
  if (name === 'end') {
    world.buildDemo();
    rollCart(world, 3);
    simulate(world, END_SECONDS, [
      { step: 10, x: 624, y: 100 },
      { step: 240, x: 540, y: 60 },
    ]);
    world.state.banner = { text: 'WRECKED! The tower came down', until: performance.now() + 60000 };
    world.refreshScore();
    return { screen: SCREEN_PLAY, best: world.state.score };
  }
  world.buildStarterTower();
  world.physics.addBall(760, 120);
  simulate(world, START_SECONDS, []);
  return { screen: SCREEN_TITLE, best: 0 };
}
