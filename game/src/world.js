// The game's state on top of the physics: the tools, the toolbar's spawn rules, the score
// (stars reached, height built, beams broken), and the demo builds that show a new player
// what a yard can do. Nothing here draws; render.js paints this state.

import { BEAM, CRATE, FIELD, STAR_POINTS } from './config.js';
import { createPhysics } from './physics.js';

export const TOOL_BEAM = 'beam';
export const TOOL_BALL = 'ball';
export const TOOL_CRATE = 'crate';
export const TOOL_WHEEL = 'wheel';
export const TOOL_ANCHOR = 'anchor';
export const TOOL_WRECKER = 'wrecker';
export const TOOL_GRAB = 'grab';
export const TOOL_ERASER = 'eraser';

export const TOOLS = [
  { id: TOOL_BEAM, key: '1', label: 'Beam', hint: 'drag to place a plank' },
  { id: TOOL_BALL, key: '2', label: 'Ball', hint: 'click to drop a bouncy ball' },
  { id: TOOL_CRATE, key: '3', label: 'Crate', hint: 'click to drop a wooden crate' },
  { id: TOOL_WHEEL, key: '4', label: 'Wheel', hint: 'click to drop a rolling wheel' },
  { id: TOOL_ANCHOR, key: '5', label: 'Anchor', hint: 'click to pin a fixed bolt' },
  { id: TOOL_WRECKER, key: '6', label: 'Wrecker', hint: 'click to drop a heavy wrecking ball' },
  { id: TOOL_GRAB, key: '7', label: 'Grab', hint: 'drag any part around' },
  { id: TOOL_ERASER, key: '8', label: 'Eraser', hint: 'click a part to remove it' },
];

export function createWorld(random) {
  const physics = createPhysics();
  const state = {
    tool: TOOL_BEAM,
    paused: false,
    muted: false,
    score: 0,
    stars: 0,
    bestHeight: 0,
    placed: 0,
    demoed: false,
    beamStart: null,
    beamGhost: null,
    grab: null,
    flash: null,
    banner: null,
  };

  function nearestJoint(x, y, maxDist) {
    let best = null;
    let bestDist = maxDist;
    for (const p of physics.particles) {
      if (p.kind !== 'joint' && p.kind !== 'anchor' && p.kind !== 'corner') continue;
      const d = Math.hypot(p.x - x, p.y - y);
      if (d < bestDist) { bestDist = d; best = p; }
    }
    return best;
  }

  /** Snap a point to a nearby joint, else to the placement grid. */
  function snapPoint(x, y) {
    const joint = nearestJoint(x, y, BEAM.snapRadius);
    if (joint) return { x: joint.x, y: joint.y, snapped: joint };
    return {
      x: Math.round(x / BEAM.grid) * BEAM.grid,
      y: Math.round(y / BEAM.grid) * BEAM.grid,
      snapped: null,
    };
  }

  function placeBeam(x1, y1, x2, y2) {
    const a = snapPoint(x1, y1);
    const b = snapPoint(x2, y2);
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    if (len < BEAM.minLength || len > BEAM.maxLength) return false;
    // Reuse the snapped particles where the ends landed on joints. Both ends unsnapped
    // (two fresh grid points) is fine — only two ends on the SAME joint is refused.
    let pa = a.snapped;
    let pb = b.snapped;
    if (pa && pa === pb) return false;
    if (!pa) pa = physics.addParticle(a.x, a.y, 4, 'joint', 1, 0.4, 0);
    if (!pb) pb = physics.addParticle(b.x, b.y, 4, 'joint', 1, 0.4, 0);
    if (!pa || !pb) return false;
    physics.addConstraint(pa, pb, 'beam', true);
    state.placed += 1;
    return true;
  }

  function spawnAt(tool, x, y) {
    if (tool === TOOL_BALL) {
      if (physics.addBall(x, y)) state.placed += 1;
    } else if (tool === TOOL_CRATE) {
      if (physics.addCrate(x, y)) state.placed += 1;
    } else if (tool === TOOL_WHEEL) {
      if (physics.addWheel(x, y)) state.placed += 1;
    } else if (tool === TOOL_WRECKER) {
      if (physics.addWrecker(x, y)) state.placed += 1;
    } else if (tool === TOOL_ANCHOR) {
      if (physics.addAnchor(Math.round(x / BEAM.grid) * BEAM.grid, Math.round(y / BEAM.grid) * BEAM.grid)) state.placed += 1;
    }
  }

  /** Remove the nearest part under the pointer: a ball, wheel, wrecker, beam or crate. */
  function eraseAt(x, y) {
    let best = null;
    let bestDist = 34;
    for (const p of physics.particles) {
      if (p.kind === 'joint' || p.kind === 'corner') continue;
      const d = Math.hypot(p.x - x, p.y - y) - p.r;
      if (d < bestDist) { bestDist = d; best = { kind: 'particle', particle: p }; }
    }
    for (const c of physics.constraints) {
      if (c.kind !== 'beam') continue;
      const dx = c.b.x - c.a.x;
      const dy = c.b.y - c.a.y;
      const len2 = dx * dx + dy * dy || 1;
      let t = ((x - c.a.x) * dx + (y - c.a.y) * dy) / len2;
      t = Math.max(0, Math.min(1, t));
      const d = Math.hypot(x - (c.a.x + dx * t), y - (c.a.y + dy * t));
      if (d < bestDist) { bestDist = d; best = { kind: 'beam', constraint: c }; }
    }
    if (!best) return false;
    if (best.kind === 'particle') {
      const p = best.particle;
      if (p.kind === 'anchor') {
        physics.removeParticle(p);
        physics.sweepOrphans();
        return true;
      }
      // A crate corner removes the whole crate: drop every corner of its box.
      if (p.kind === 'corner') {
        const corners = physics.particles.filter((q) => q.kind === 'corner'
          && Math.abs(q.x - p.x) <= CRATE.size && Math.abs(q.y - p.y) <= CRATE.size);
        for (const q of [...corners]) physics.removeParticle(q);
        physics.sweepOrphans();
        return true;
      }
      physics.removeParticle(p);
      physics.sweepOrphans();
      return true;
    }
    physics.removeConstraint(best.constraint);
    physics.sweepOrphans();
    return true;
  }

  function reset() {
    physics.clear();
    state.score = 0;
    state.stars = 0;
    state.bestHeight = 0;
    state.placed = 0;
    state.demoed = false;
    state.beamStart = null;
    state.beamGhost = null;
    state.grab = null;
    state.banner = null;
    state.flash = null;
  }

  /** Height in whole metres: 40 pixels to a metre, measured from the ground up. */
  function heightNow() {
    return Math.max(0, Math.floor((FIELD.groundY - physics.topY()) / 40));
  }

  /** Score from what the player has done: stars, height built, beams broken. */
  function refreshScore() {
    const height = heightNow();
    if (height > state.bestHeight) state.bestHeight = height;
    state.score = state.stars * STAR_POINTS + state.bestHeight * 10 + physics.brokenBeams * 5;
    return state.score;
  }

  function onStar() {
    state.stars += 1;
    state.banner = { text: `STAR REACHED!  +${STAR_POINTS}`, until: performance.now() + 2400 };
  }

  /** A small starter tower on the left deck, so a fresh yard is never empty. */
  function buildStarterTower() {
    physics.addCrate(120, FIELD.groundY - 24);
    physics.addCrate(168, FIELD.groundY - 24);
    physics.addCrate(144, FIELD.groundY - 72);
    placeBeam(96, FIELD.groundY - 52, 192, FIELD.groundY - 52);
    physics.addBall(144, FIELD.groundY - 150);
  }

  /** The demo: a beam tower with a wheeled cart on top, ready to be wrecked. */
  function buildDemo() {
    reset();
    // A tower of crates and beams in the middle of the yard: a pyramid base, then a
    // straight column — every crate sits square on the beam below it, its bottom
    // corners perched on the beam's ends.
    physics.addCrate(600, FIELD.groundY - 24);
    physics.addCrate(648, FIELD.groundY - 24);
    physics.addCrate(624, FIELD.groundY - 72);
    placeBeam(600, FIELD.groundY - 96, 648, FIELD.groundY - 96);
    physics.addCrate(624, FIELD.groundY - 124);
    placeBeam(600, FIELD.groundY - 148, 648, FIELD.groundY - 148);
    physics.addCrate(624, FIELD.groundY - 176);
    placeBeam(600, FIELD.groundY - 200, 648, FIELD.groundY - 200);
    // A cart: two wheels joined by an axle beam, rolling on the right ledge.
    const w1 = physics.addWheel(1020, 596 - 27);
    const w2 = physics.addWheel(1090, 596 - 27);
    if (w1 && w2) physics.addConstraint(w1, w2, 'beam', false);
    physics.addBall(700, 200);
    physics.addBall(520, 120);
    state.demoed = true;
  }

  return {
    physics, state,
    placeBeam, spawnAt, eraseAt, reset, heightNow, refreshScore, onStar,
    buildStarterTower, buildDemo,
    snapPoint, nearestJoint,
  };
}
