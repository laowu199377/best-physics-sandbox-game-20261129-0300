// Tumble Yard's physics: a small verlet engine, written for this game. Particles carry
// position and previous position (so velocity is implicit); distance constraints hold beams
// and crates together; collisions run against static segments, beam capsules and each other.
// Beams remember how hard they are pulled and snap when overloaded, which is what makes a
// tower collapse instead of hanging in the air forever.

import {
  AIR_DRAG, BALL, BEAM, CRATE, FIELD, GRAVITY, SOLVER_ITERATIONS, STAR_RADIUS,
  STAR_SPOTS, STATICS, STEP, WHEEL, WRECKER,
} from './config.js';

export const EVENT_BREAK = 1;
export const EVENT_HIT = 2;
export const EVENT_STAR = 4;

const MAX_PARTICLES = 420;
const MAX_DEBRIS = 160;

export function createPhysics() {
  const particles = [];
  const constraints = [];
  const debris = [];
  const shapes = [];
  let starIndex = 0;
  let star = { ...STAR_SPOTS[0] };
  let brokenBeams = 0;
  let hardHits = 0;

  function addParticle(x, y, radius, kind, invMass, friction, restitution) {
    if (particles.length >= MAX_PARTICLES) return null;
    const p = {
      x, y, px: x, py: y, r: radius, kind,
      invMass, friction, restitution,
      pinned: false, angle: 0, spin: 0,
    };
    particles.push(p);
    return p;
  }

  function addConstraint(a, b, kind, breakable, stiff = 1) {
    const rest = Math.hypot(b.x - a.x, b.y - a.y);
    const c = { a, b, rest, kind, breakable, strain: 0, hot: false, stiff };
    constraints.push(c);
    return c;
  }

  /** A beam between two points: two joint particles and one breakable constraint. */
  function addBeam(x1, y1, x2, y2) {
    const a = addParticle(x1, y1, 4, 'joint', 1, 0.4, 0);
    const b = addParticle(x2, y2, 4, 'joint', 1, 0.4, 0);
    if (!a || !b) return null;
    return addConstraint(a, b, 'beam', true);
  }

  /** A crate: four corner particles, four edges and two diagonals, all rigid. */
  function addCrate(cx, cy) {
    const half = CRATE.size / 2;
    const corners = [
      addParticle(cx - half, cy - half, 5, 'corner', 1, CRATE.friction, CRATE.restitution),
      addParticle(cx + half, cy - half, 5, 'corner', 1, CRATE.friction, CRATE.restitution),
      addParticle(cx + half, cy + half, 5, 'corner', 1, CRATE.friction, CRATE.restitution),
      addParticle(cx - half, cy + half, 5, 'corner', 1, CRATE.friction, CRATE.restitution),
    ];
    if (corners.includes(null)) return null;
    const [a, b, c, d] = corners;
    addConstraint(a, b, 'crate-edge', false);
    addConstraint(b, c, 'crate-edge', false);
    addConstraint(c, d, 'crate-edge', false);
    addConstraint(d, a, 'crate-edge', false);
    addConstraint(a, c, 'crate-diag', false);
    addConstraint(b, d, 'crate-diag', false);
    const shape = { kind: 'crate', corners: [...corners] };
    // A corner knows its crate: when a contact pushes one corner, the rest of the
    // crate must come with it, or the contact squashes the crate and the shape
    // solver turns that squash into sideways spread.
    for (const corner of corners) corner.crate = shape;
    shapes.push(shape);
    return { corners };
  }

  function addBall(x, y) {
    return addParticle(x, y, BALL.radius, 'ball', 1, BALL.friction, BALL.restitution);
  }

  function addWheel(x, y) {
    return addParticle(x, y, WHEEL.radius, 'wheel', 1, WHEEL.friction, WHEEL.restitution);
  }

  function addWrecker(x, y) {
    return addParticle(x, y, WRECKER.radius, 'wrecker', 1 / WRECKER.mass, WRECKER.friction, WRECKER.restitution);
  }

  /** A fixed pin in the air: a particle that never moves, for beams to hang from. */
  function addAnchor(x, y) {
    const p = addParticle(x, y, 6, 'anchor', 0, 0.4, 0);
    if (p) p.pinned = true;
    return p;
  }

  function removeConstraint(c) {
    const i = constraints.indexOf(c);
    if (i >= 0) constraints.splice(i, 1);
  }

  function removeParticle(p) {
    for (let i = constraints.length - 1; i >= 0; i -= 1) {
      if (constraints[i].a === p || constraints[i].b === p) constraints.splice(i, 1);
    }
    for (const s of shapes) {
      const i = s.corners.indexOf(p);
      if (i >= 0) s.corners.splice(i, 1);
    }
    const i = particles.indexOf(p);
    if (i >= 0) particles.splice(i, 1);
  }

  /** Drop joint particles nothing holds any more; anchors and loose balls stay. */
  function sweepOrphans() {
    for (let i = particles.length - 1; i >= 0; i -= 1) {
      const p = particles[i];
      if (p.kind !== 'joint') continue;
      let held = false;
      for (const c of constraints) {
        if (c.a === p || c.b === p) { held = true; break; }
      }
      if (!held) particles.splice(i, 1);
    }
  }

  function burst(x, y, count, color) {
    for (let i = 0; i < count && debris.length < MAX_DEBRIS; i += 1) {
      const a = Math.random() * Math.PI * 2;
      const speed = 60 + Math.random() * 260;
      debris.push({ x, y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed - 120, life: 0.5 + Math.random() * 0.5, color });
    }
  }

  function breakBeam(c) {
    const mx = (c.a.x + c.b.x) / 2;
    const my = (c.a.y + c.b.y) / 2;
    burst(mx, my, 10, 'wood');
    removeConstraint(c);
    brokenBeams += 1;
    sweepOrphans();
    return true;
  }

  function integrate() {
    const accel = GRAVITY * (STEP * STEP);
    // A hard cap on speed: a heavy hit can otherwise fling a light part clean out of
    // the yard (a crate launched 15 m up looks broken, not playful). Falls in normal
    // play stay well under this, so it only ever tames a launch.
    const MAX_SPEED = 15;
    for (const p of particles) {
      if (p.pinned || p.invMass === 0) continue;
      let vx = (p.x - p.px) * AIR_DRAG;
      let vy = (p.y - p.py) * AIR_DRAG;
      const speed = Math.hypot(vx, vy + accel);
      if (speed > MAX_SPEED) {
        const k = MAX_SPEED / speed;
        vx *= k;
        vy = vy * k - accel * (1 - k);
      }
      p.px = p.x;
      p.py = p.y;
      p.x += vx;
      p.y += vy + accel;
      if (p.kind === 'wheel' || p.kind === 'ball') p.angle += vx * 0.02;
    }
  }

  function solveConstraints() {
    for (const c of constraints) {
      const dx = c.b.x - c.a.x;
      const dy = c.b.y - c.a.y;
      const dist = Math.hypot(dx, dy) || 0.0001;
      const diff = (dist - c.rest) / dist;
      const w = c.a.invMass + c.b.invMass;
      if (w === 0) continue;
      const stiff = c.stiff === undefined ? 1 : c.stiff;
      const ox = dx * diff * stiff;
      const oy = dy * diff * stiff;
      c.a.x += ox * (c.a.invMass / w);
      c.a.y += oy * (c.a.invMass / w);
      c.b.x -= ox * (c.b.invMass / w);
      c.b.y -= oy * (c.b.invMass / w);
    }
  }

  /** Before solving, measure how far each breakable beam is stretched and load it. */
  function loadBeams() {
    for (const c of constraints) {
      if (!c.breakable) continue;
      const dist = Math.hypot(c.b.x - c.a.x, c.b.y - c.a.y);
      const stretch = dist / c.rest;
      // Only a real overload loads a beam: a tower settling shifts its joints a few
      // percent as crates find their seats, and that must not snap anything.
      if (stretch > 1.08) {
        c.strain += (stretch - 1.08) * 20;
        c.hot = c.strain > BEAM.breakStrain * 0.55;
      } else {
        c.strain *= BEAM.strainDecay;
        c.hot = false;
      }
    }
  }

  /**
   * The radius a particle collides with: balls, wheels and wreckers are real circles, but
   * a crate corner or a beam joint is only a point on a larger shape, so it collides as
   * one — otherwise a corner resting on an edge is shoved a whole radius off it.
   */
  function radiusOf(p) {
    return (p.kind === 'corner' || p.kind === 'joint') ? 0 : p.r;
  }

  /**
   * Lift a corner's whole crate with it: a contact pushes one corner, and the other
   * corners come along for most of the ride, so the crate translates instead of
   * squashing. Without this, every resting contact squashes the crate a little and
   * the shape solver turns that squash into sideways spread, so a stack walks off
   * its own feet.
   */
  function liftSiblings(p, dx, dy, skip = null) {
    const s = p.crate;
    if (!s) return;
    for (const q of s.corners) {
      if (q === p || q === skip) continue;
      // Move the previous position by the same amount: this is a rigid lift of
      // the whole crate, not a shove, so it must not invent velocity.
      q.x += dx * 0.75;
      q.y += dy * 0.75;
      q.px += dx * 0.75;
      q.py += dy * 0.75;
    }
  }

  function collideStatic(p) {
    // Velocity before any push: the push itself must not count as motion.
    const vx0 = p.x - p.px;
    const vy0 = p.y - p.py;
    for (const s of STATICS) {
      const dx = s.x2 - s.x1;
      const dy = s.y2 - s.y1;
      const len2 = dx * dx + dy * dy || 1;
      const t = ((p.x - s.x1) * dx + (p.y - s.y1) * dy) / len2;
      let nx;
      let ny;
      let sd;
      if (t > 0 && t < 1) {
        // Over the segment's span: the normal is straight up (or down, for a particle
        // that was below a deck or ledge). The floor always pushes up: nothing may
        // stay below the world's bottom.
        const cy = s.y1 + dy * t;
        nx = 0;
        ny = -1;
        if (!s.floor && p.py > cy) ny = 1;
        sd = (p.y - cy) * ny;
      } else {
        // Past an end: the distance is the true distance to that end point, and the
        // normal points away from it — except a particle perched almost directly
        // above (or below) the end, which rests on it like on a small flat cap
        // instead of being shoved sideways. A particle beside a deck's end is
        // nowhere near it.
        const ex = t <= 0 ? s.x1 : s.x2;
        const ey = t <= 0 ? s.y1 : s.y2;
        const dxp = p.x - ex;
        const dyp = p.y - ey;
        const cap = 6;
        if (Math.abs(dxp) < cap && Math.abs(dyp) < cap) {
          // Perched on the end: the side comes from the approach (previous
          // position, else velocity), never from the current sunk position.
          const prevDyp = p.py - ey;
          const above = prevDyp < -0.001 || (prevDyp <= 0.001 && vy0 > 0);
          if (above) { nx = 0; ny = -1; sd = -dyp; }
          else { nx = 0; ny = 1; sd = dyp; }
        } else {
          nx = dxp;
          ny = dyp;
          const dist = Math.hypot(nx, ny);
          if (dist < 0.0001) { nx = 0; ny = p.py <= ey ? -1 : 1; sd = 0; }
          else { nx /= dist; ny /= dist; sd = dist; }
        }
      }
      const r = radiusOf(p);
      if (sd >= r) continue;
      const push = r - sd;
      p.x += nx * push;
      p.y += ny * push;
      liftSiblings(p, nx * push, ny * push);
      const vn = vx0 * nx + vy0 * ny;
      if (vn < 0) {
        const impact = -vn;
        if (impact > 4) hardHits += 1;
        const tx = vx0 - vn * nx;
        const ty = vy0 - vn * ny;
        const fr = Math.min(1, s.friction);
        p.px = p.x - (tx * (1 - fr) - nx * vn * p.restitution);
        p.py = p.y - (ty * (1 - fr) - ny * vn * p.restitution);
      }
    }
  }

  function collideWalls(p) {
    const r = radiusOf(p);
    if (p.x - r < 0) {
      p.x = r;
      const vx = p.x - p.px;
      if (vx < 0) p.px = p.x + vx * p.restitution;
    } else if (p.x + r > FIELD.width) {
      p.x = FIELD.width - r;
      const vx = p.x - p.px;
      if (vx > 0) p.px = p.x + vx * p.restitution;
    }
    if (p.y - r < 0) {
      p.y = r;
      const vy = p.y - p.py;
      if (vy < 0) p.py = p.y + vy * p.restitution;
    }
  }

  function collideSegments(p) {
    const vx0 = p.x - p.px;
    const vy0 = p.y - p.py;
    for (const c of constraints) {
      if (c.kind !== 'beam' && c.kind !== 'crate-edge') continue;
      // A particle never collides with a segment it is an endpoint of: it sits exactly
      // on it, and the push would throw it off every iteration.
      if (p === c.a || p === c.b) continue;
      // A crate corner only ever rests on a part below its own crate. When two crates
      // touch, the same interface is seen twice — the upper corner on the lower edge,
      // and the lower corner on the upper edge — and resolving the lower one shoves
      // the support up into the part it holds, flipping the upper corner's normal
      // down so it sinks straight through. So: if this segment belongs to a crate
      // sitting above the corner's own crate, leave it alone; the upper side
      // resolves the contact.
      if (p.crate) {
        const segCrate = c.a.crate || c.b.crate;
        if (segCrate && segCrate !== p.crate) {
          let pcY = 0;
          for (const q of p.crate.corners) pcY += q.y;
          pcY /= p.crate.corners.length;
          let scY = 0;
          for (const q of segCrate.corners) scY += q.y;
          scY /= segCrate.corners.length;
          if (scY < pcY - 1) continue;
        }
      }
      // Beams are planks with real thickness; a crate's edge is a line — a corner
      // resting on it sits exactly on the line, and giving the edge thickness would
      // shove the two crates apart by that thickness every step they touch.
      const radius = c.kind === 'beam' ? BEAM.halfThick : 0;
      const capR = c.kind === 'beam' ? BEAM.halfThick : 5;
      const dx = c.b.x - c.a.x;
      const dy = c.b.y - c.a.y;
      const len2 = dx * dx + dy * dy || 1;
      const t = ((p.x - c.a.x) * dx + (p.y - c.a.y) * dy) / len2;
      let nx;
      let ny;
      let sd;
      if (t > 0 && t < 1) {
        // Along the beam: the normal is perpendicular to it, pointing to the side the
        // particle was on before this step.
        const cx = c.a.x + dx * t;
        const cy = c.a.y + dy * t;
        const len = Math.hypot(dx, dy) || 1;
        nx = -dy / len;
        ny = dx / len;
        const prevSide = (p.px - cx) * nx + (p.py - cy) * ny;
        if (prevSide < -0.001) { nx = -nx; ny = -ny; }
        else if (prevSide <= 0.001) {
          // The particle was essentially on the line (a part spawned exactly on a
          // beam): the side is then unknowable from position, so take it from the
          // approach — the normal must oppose the motion, or the push drives the
          // particle straight through the beam.
          if (vx0 * nx + vy0 * ny > 0) { nx = -nx; ny = -ny; }
        }
        sd = (p.x - cx) * nx + (p.y - cy) * ny;
      } else {
        // Past an end: true distance to that end point, radial normal — except a
        // particle perched almost directly above (or below) the end rests on it
        // like on a small flat cap. A radial normal there would shove it sideways
        // at the least nudge, so a stack balanced on a beam end would slide off
        // by itself.
        const ex = t <= 0 ? c.a.x : c.b.x;
        const ey = t <= 0 ? c.a.y : c.b.y;
        const dxp = p.x - ex;
        const dyp = p.y - ey;
        if (Math.abs(dxp) < capR && Math.abs(dyp) < capR) {
          // Perched on the end: the side comes from the approach (previous
          // position, else velocity), never from the current sunk position — a
          // resting part that dipped a fraction below the line is still above it,
          // and pushing it further down would drop it straight through.
          const prevDyp = p.py - ey;
          const above = prevDyp < -0.001 || (prevDyp <= 0.001 && vy0 > 0);
          if (above) { nx = 0; ny = -1; sd = -dyp; }
          else { nx = 0; ny = 1; sd = dyp; }
        } else {
          nx = dxp;
          ny = dyp;
          const dist = Math.hypot(nx, ny);
          if (dist < 0.0001) { nx = 0; ny = p.py <= ey ? -1 : 1; sd = 0; }
          else { nx /= dist; ny /= dist; sd = dist; }
        }
      }
      const minDist = radiusOf(p) + radius;
      if (sd >= minDist) continue;
      const push = minDist - sd;
      const vn = vx0 * nx + vy0 * ny;
      // A light touch that is not moving into the segment is left alone: the same
      // contact is also seen from the other side (the lower part's corner against
      // the upper part's edge), and resolving both shoves the two parts in opposite
      // directions — the edge rises above the resting part, its normal flips down,
      // and the stack sinks. The side that IS moving in resolves the contact.
      if (push < 1.5 && vn >= -0.1) continue;
      // Two-way push, split by mass: the particle moves one way along the normal
      // and the segment's ends move the other, weighted by where along the segment
      // the contact is. Moving only the particle (as before) makes two parts
      // resting on each other shove each other in opposite directions — the lower
      // part's corner gets pushed up by the upper part's edge while the upper
      // part's corner gets pushed down by the lower part's edge — and the stack
      // sinks, then launches.
      let invS;
      let moveA;
      let moveB;
      if (t <= 0) { invS = c.a.invMass; moveA = 1; moveB = 0; }
      else if (t >= 1) { invS = c.b.invMass; moveA = 0; moveB = 1; }
      else if (c.a.invMass === 0 && c.b.invMass === 0) { invS = 0; moveA = 0; moveB = 0; }
      else if (c.a.invMass === 0) {
        // Pinned at a: the segment turns about a, so b takes the motion, levered.
        invS = t * t * c.b.invMass; moveA = 0; moveB = Math.min(1 / t, 4);
      } else if (c.b.invMass === 0) {
        invS = (1 - t) * (1 - t) * c.a.invMass; moveA = Math.min(1 / (1 - t), 4); moveB = 0;
      } else {
        invS = (1 - t) * (1 - t) * c.a.invMass + t * t * c.b.invMass;
        moveA = 1 - t;
        moveB = t;
      }
      const wsum = p.invMass + invS;
      // The particle recovers the whole penetration: gravity re-opens it every
      // step, and giving the particle only its mass share would let a resting
      // stack creep down a fraction of a pixel per step. The segment still takes
      // its share the other way (for momentum), which only ever hovers the
      // particle a fraction above the contact.
      const pushP = push;
      const pushS = wsum === 0 ? 0 : push * (invS / wsum);
      const pushX = nx * pushP;
      const pushY = ny * pushP;
      p.x += pushX;
      p.y += pushY;
      liftSiblings(p, pushX, pushY);
      // The segment's ends move the other way; shift their previous positions by
      // the same amount so the push does not invent velocity, and bring their
      // crates along so the segment's own shape is not squashed.
      const ax = -nx * pushS * moveA;
      const ay = -ny * pushS * moveA;
      const bx = -nx * pushS * moveB;
      const by = -ny * pushS * moveB;
      c.a.x += ax; c.a.y += ay; c.a.px += ax; c.a.py += ay;
      c.b.x += bx; c.b.y += by; c.b.px += bx; c.b.py += by;
      liftSiblings(c.a, ax, ay, p);
      liftSiblings(c.b, bx, by, p);
      if (vn < 0) {
        // A hard hit loads the beam, and a heavy thing resting on it keeps loading
        // it: a beam pinned at both ends cannot stretch, so this is the only way an
        // anchored beam learns it is overloaded. Light things resting on a beam
        // (a ball, a crate finding its seat) load it barely at all, but the weight
        // of whatever rests on the pressing particle counts too.
        if (c.breakable) {
          const mass = p.invMass > 0 ? 1 / p.invMass : 0;
          if (vn < -6) c.strain += (-vn - 6) * 1.5 * mass;
          else if ((p.supported || 0) >= 3) c.strain += 0.5 * (p.supported || 0);
        }
        // Friction along the beam: without it a crate stacked on a crate slides off.
        const tx = vx0 - vn * nx;
        const ty = vy0 - vn * ny;
        const fr = Math.min(0.6, p.friction * 0.5);
        p.px = p.x - (tx * (1 - fr) - nx * vn * p.restitution);
        p.py = p.y - (ty * (1 - fr) - ny * vn * p.restitution);
      }
    }
  }

  function collideParticles() {
    for (let i = 0; i < particles.length; i += 1) {
      const a = particles[i];
      for (let j = i + 1; j < particles.length; j += 1) {
        const b = particles[j];
        // Particles joined by a constraint already hold their distance.
        let joined = false;
        for (const c of constraints) {
          if ((c.a === a && c.b === b) || (c.a === b && c.b === a)) { joined = true; break; }
        }
        if (joined) continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const minDist = radiusOf(a) + radiusOf(b);
        const dist2 = dx * dx + dy * dy;
        if (dist2 >= minDist * minDist || dist2 < 0.0001) continue;
        const dist = Math.sqrt(dist2);
        const nx = dx / dist;
        const ny = dy / dist;
        const overlap = minDist - dist;
        const w = a.invMass + b.invMass;
        if (w === 0) continue;
        a.x -= nx * overlap * (a.invMass / w);
        a.y -= ny * overlap * (a.invMass / w);
        b.x += nx * overlap * (b.invMass / w);
        b.y += ny * overlap * (b.invMass / w);
        const rvx = (b.x - b.px) - (a.x - a.px);
        const rvy = (b.y - b.py) - (a.y - a.py);
        const vn = rvx * nx + rvy * ny;
        if (vn < 0) {
          // Impulse along the normal: a loses speed toward b, b gains it. In verlet
          // form a velocity change is a change of the previous position, opposite in sign.
          const e = Math.min(a.restitution, b.restitution);
          const impulse = (-(1 + e) * vn) / w;
          a.px += nx * impulse * a.invMass;
          a.py += ny * impulse * a.invMass;
          b.px -= nx * impulse * b.invMass;
          b.py -= ny * impulse * b.invMass;
        }
      }
    }
  }

  function stepCollisions() {
    for (const p of particles) {
      if (p.pinned) continue;
      collideStatic(p);
      collideWalls(p);
      collideSegments(p);
    }
    collideParticles();
  }

  /**
   * How much weight each particle carries: its own mass plus the mass of anything
   * resting on it (a wrecker sitting on a ball sitting on a beam loads the beam
   * through the ball). Recomputed every step, before the solver runs.
   */
  function computeLoads() {
    for (const p of particles) {
      p.supported = p.invMass > 0 ? 1 / p.invMass : 0;
    }
    for (const a of particles) {
      for (const b of particles) {
        if (a === b || b.invMass <= 0) continue;
        if (b.y >= a.y) continue;
        // b rests on a: close above it and not falling fast.
        if (b.y - b.py > 2) continue;
        const dist = Math.hypot(b.x - a.x, b.y - a.y);
        if (dist < radiusOf(a) + radiusOf(b) + 6) a.supported += 1 / b.invMass;
      }
    }
  }

  /**
   * One fixed step. `grab` is { particle, x, y } or null: a grabbed particle is pulled
   * toward the pointer. Returns event flags for the caller (sound, score).
   */
  function step(grab) {
    let events = 0;
    const breaksBefore = brokenBeams;
    const hitsBefore = hardHits;
    integrate();
    computeLoads();
    if (grab && grab.particle) {
      const p = grab.particle;
      p.px = p.x;
      p.py = p.y;
      p.x += (grab.x - p.x) * 0.45;
      p.y += (grab.y - p.y) * 0.45;
    }
    loadBeams();
    // Constraints first, collisions once: interleaving the two lets a resting
    // contact ratchet upward, a little on every pass, as the collision pushes a
    // corner out of a beam and the crate's own edges pull it straight back in.
    // One collision pass per step still resolves every penetration (gravity only
    // adds a fraction of a pixel per step), and the next step's constraint passes
    // re-square anything the push disturbed.
    for (let i = 0; i < SOLVER_ITERATIONS; i += 1) solveConstraints();
    stepCollisions();
    for (let i = constraints.length - 1; i >= 0; i -= 1) {
      const c = constraints[i];
      if (c.breakable && c.strain > BEAM.breakStrain) breakBeam(c);
    }
    if (brokenBeams > breaksBefore) events |= EVENT_BREAK;
    if (hardHits > hitsBefore) events |= EVENT_HIT;
    // Debris drifts and fades; it never collides.
    for (let i = debris.length - 1; i >= 0; i -= 1) {
      const d = debris[i];
      d.vy += GRAVITY * STEP * STEP * 60;
      d.x += d.vx * STEP;
      d.y += d.vy * STEP;
      d.life -= STEP;
      if (d.life <= 0 || d.y > FIELD.height + 20) debris.splice(i, 1);
    }
    // The star: any live particle reaching it collects it and moves it on.
    for (const p of particles) {
      if (p.kind === 'joint' || p.kind === 'corner') continue;
      const dx = p.x - star.x;
      const dy = p.y - star.y;
      if (dx * dx + dy * dy < STAR_RADIUS * STAR_RADIUS) {
        burst(star.x, star.y, 26, 'star');
        starIndex = (starIndex + 1) % STAR_SPOTS.length;
        star = { ...STAR_SPOTS[starIndex] };
        events |= EVENT_STAR;
        break;
      }
    }
    return events;
  }

  function clear() {
    particles.length = 0;
    constraints.length = 0;
    debris.length = 0;
    shapes.length = 0;
    starIndex = 0;
    star = { ...STAR_SPOTS[0] };
    brokenBeams = 0;
    hardHits = 0;
  }

  function topY() {
    let top = FIELD.groundY;
    for (const p of particles) if (!p.pinned && p.y - p.r < top) top = p.y - p.r;
    return top;
  }

  function counts() {
    let beams = 0;
    let crates = 0;
    let balls = 0;
    let wheels = 0;
    let wreckers = 0;
    let anchors = 0;
    for (const c of constraints) if (c.kind === 'beam') beams += 1;
    for (const p of particles) {
      if (p.kind === 'ball') balls += 1;
      else if (p.kind === 'wheel') wheels += 1;
      else if (p.kind === 'wrecker') wreckers += 1;
      else if (p.kind === 'anchor') anchors += 1;
    }
    for (const s of shapes) if (s.kind === 'crate' && s.corners.length === 4) crates += 1;
    return { beams, crates, balls, wheels, wreckers, anchors, particles: particles.length };
  }

  return {
    particles, constraints, debris, shapes,
    get star() { return star; },
    get brokenBeams() { return brokenBeams; },
    addBeam, addCrate, addBall, addWheel, addWrecker, addAnchor, addParticle, addConstraint,
    removeParticle, removeConstraint, sweepOrphans, burst,
    step, clear, topY, counts,
  };
}
