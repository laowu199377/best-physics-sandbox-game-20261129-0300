// Every tuning number and colour for Tumble Yard in one place. The playfield is a fixed
// 1280x720 logical area; the renderer scales it to the window, so no rule below depends on
// the screen size. All physics runs in this same pixel space.

export const FIELD = { width: 1280, height: 720, groundY: 664 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** Gravity in pixels per second squared, applied inside the verlet integrator. */
export const GRAVITY = 1500;

/** How many times the constraint solver relaxes the structure each step. */
export const SOLVER_ITERATIONS = 9;

/** Verlet velocity damping per step: 1 keeps all motion, lower values drag the air. */
export const AIR_DRAG = 0.999;

export const BEAM = {
  /** A beam snaps to a joint this close, in pixels. */
  snapRadius: 30,
  /** Beam placement snaps to this grid when no joint is near. */
  grid: 16,
  minLength: 40,
  maxLength: 320,
  /** Half the plank's drawn thickness; also its collision radius. */
  halfThick: 7,
  /** A beam breaks once its accumulated strain passes this. */
  breakStrain: 26,
  /** Strain fades this much each step while the beam is unloaded. */
  strainDecay: 0.92,
};

export const BALL = { radius: 18, restitution: 0.55, friction: 0.25 };
export const WHEEL = { radius: 27, restitution: 0.25, friction: 0.02 };
export const WRECKER = { radius: 30, restitution: 0.15, friction: 0.3, mass: 5 };
export const CRATE = { size: 48, restitution: 0.05, friction: 0.6 };
export const ANCHOR = { radius: 10 };

/** The three star spots, cycled each time the player reaches one. */
export const STAR_SPOTS = [
  { x: 1060, y: 300 },
  { x: 240, y: 210 },
  { x: 640, y: 150 },
];
export const STAR_RADIUS = 42;
export const STAR_POINTS = 500;

/** Static segments the particles collide with: ground, left deck, right ledge. The ground is
 * the world's floor: nothing may stay below it, so it always pushes up. */
export const STATICS = [
  { x1: -40, y1: FIELD.groundY, x2: FIELD.width + 40, y2: FIELD.groundY, friction: 0.55, floor: true },
  { x1: 0, y1: 556, x2: 300, y2: 556, friction: 0.7 },
  { x1: 980, y1: 596, x2: FIELD.width, y2: 596, friction: 0.7 },
];

export const PALETTE = {
  backdrop: '#141a26',
  skyTop: '#2b3a5e',
  skyBottom: '#7d90b8',
  sun: '#ffd76a',
  cloud: '#e8edf5',
  hillFar: '#4a5a3c',
  hillNear: '#3c4a34',
  ground: '#6b4a2f',
  groundTop: '#7fae56',
  deck: '#8a5a34',
  deckEdge: '#6e4525',
  wood: '#b98a4e',
  woodDark: '#8a6234',
  woodLight: '#d9ab6a',
  rope: '#c9b183',
  metal: '#9aa7b8',
  metalDark: '#5f6b7d',
  ball: '#e5534b',
  ballStripe: '#f2f2f2',
  wheel: '#2f3542',
  wheelHub: '#f2c94c',
  wrecker: '#3a3f4a',
  crate: '#a4713a',
  crateDark: '#7c5227',
  star: '#ffd94d',
  panel: '#202838',
  panelEdge: '#39445c',
  text: '#eef1f5',
  muted: '#9aa7bd',
  accent: '#f2c94c',
  danger: '#e5534b',
  good: '#7ddc8a',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'tumble-yard.best';
