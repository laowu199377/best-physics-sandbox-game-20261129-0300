// Drawing only: the world's state and the current screen in, pixels out. The 1280x720
// playfield is scaled to fit the window and centred. Everything is drawn with canvas
// primitives and gradients: the wood, metal and sky are all this file's own work, no images.

import { BEAM, FIELD, FONT, PALETTE, STAR_RADIUS } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const PANEL = { width: 640, top: 150, line: 32, bottom: 76 };

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(canvas.clientWidth * ratio) || 1;
    const height = Math.round(canvas.clientHeight * ratio) || 1;
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  const fonts = new Map();
  function text(value, x, y, size, color, align, baseline) {
    if (!fonts.has(size)) fonts.set(size, `bold ${size}px ${FONT}`);
    context.font = fonts.get(size);
    context.fillStyle = color;
    context.textAlign = align || 'left';
    context.textBaseline = baseline || 'alphabetic';
    context.fillText(value, x, y);
  }

  function drawSky(time) {
    const grad = context.createLinearGradient(0, 0, 0, FIELD.height);
    grad.addColorStop(0, PALETTE.skyTop);
    grad.addColorStop(1, PALETTE.skyBottom);
    context.fillStyle = grad;
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    // Sun with a slow-turning ray ring.
    const sx = 1120;
    const sy = 92;
    context.save();
    context.translate(sx, sy);
    context.rotate(time * 0.05);
    context.strokeStyle = 'rgba(255, 215, 106, 0.35)';
    context.lineWidth = 5;
    for (let i = 0; i < 8; i += 1) {
      context.rotate(Math.PI / 4);
      context.beginPath();
      context.moveTo(44, 0);
      context.lineTo(62, 0);
      context.stroke();
    }
    context.restore();
    context.fillStyle = PALETTE.sun;
    context.beginPath();
    context.arc(sx, sy, 34, 0, Math.PI * 2);
    context.fill();
    // Drifting clouds.
    context.fillStyle = PALETTE.cloud;
    for (let i = 0; i < 4; i += 1) {
      const cx = ((i * 397 + time * 11) % 1500) - 110;
      const cy = 56 + i * 52;
      context.globalAlpha = 0.85;
      context.beginPath();
      context.ellipse(cx, cy, 62, 18, 0, 0, Math.PI * 2);
      context.ellipse(cx + 44, cy + 6, 44, 14, 0, 0, Math.PI * 2);
      context.ellipse(cx - 46, cy + 7, 40, 13, 0, 0, Math.PI * 2);
      context.fill();
    }
    context.globalAlpha = 1;
    // Hills behind the yard.
    context.fillStyle = PALETTE.hillFar;
    context.beginPath();
    context.moveTo(0, FIELD.groundY);
    context.quadraticCurveTo(320, 520, 700, FIELD.groundY);
    context.quadraticCurveTo(1020, 560, FIELD.width, FIELD.groundY);
    context.closePath();
    context.fill();
    context.fillStyle = PALETTE.hillNear;
    context.beginPath();
    context.moveTo(0, FIELD.groundY);
    context.quadraticCurveTo(420, 590, 860, FIELD.groundY);
    context.quadraticCurveTo(1120, 610, FIELD.width, FIELD.groundY);
    context.closePath();
    context.fill();
  }

  function drawStatics() {
    // Ground: earth with a grass top.
    context.fillStyle = PALETTE.ground;
    context.fillRect(0, FIELD.groundY, FIELD.width, FIELD.height - FIELD.groundY);
    context.fillStyle = PALETTE.groundTop;
    context.fillRect(0, FIELD.groundY, FIELD.width, 10);
    context.strokeStyle = PALETTE.groundTop;
    context.lineWidth = 2;
    for (let x = 14; x < FIELD.width; x += 46) {
      context.beginPath();
      context.moveTo(x, FIELD.groundY);
      context.lineTo(x + 5, FIELD.groundY - 9);
      context.moveTo(x + 10, FIELD.groundY);
      context.lineTo(x + 14, FIELD.groundY - 7);
      context.stroke();
    }
    // Left deck and right ledge: planks on posts.
    for (const deck of [{ x1: 0, y1: 556, x2: 300 }, { x1: 980, y1: 596, x2: FIELD.width }]) {
      context.fillStyle = PALETTE.deck;
      context.fillRect(deck.x1, deck.y1, deck.x2 - deck.x1, 12);
      context.fillStyle = PALETTE.deckEdge;
      context.fillRect(deck.x1, deck.y1 + 12, deck.x2 - deck.x1, 4);
      context.fillStyle = PALETTE.woodDark;
      for (let x = deck.x1 + 24; x < deck.x2; x += 60) {
        context.fillRect(x, deck.y1 + 16, 10, FIELD.groundY - deck.y1 - 16);
      }
    }
  }

  function drawStar(star, time) {
    const pulse = 1 + Math.sin(time * 3) * 0.06;
    const r = STAR_RADIUS * pulse;
    context.save();
    context.translate(star.x, star.y);
    context.shadowColor = PALETTE.star;
    context.shadowBlur = 26;
    context.fillStyle = PALETTE.star;
    context.beginPath();
    for (let i = 0; i < 10; i += 1) {
      const angle = -Math.PI / 2 + (i * Math.PI) / 5;
      const rad = i % 2 === 0 ? r : r * 0.45;
      const px = Math.cos(angle) * rad;
      const py = Math.sin(angle) * rad;
      if (i === 0) context.moveTo(px, py);
      else context.lineTo(px, py);
    }
    context.closePath();
    context.fill();
    context.restore();
    context.fillStyle = '#fff7cc';
    context.beginPath();
    context.arc(star.x - 6, star.y - 8, 6, 0, Math.PI * 2);
    context.fill();
  }

  function drawBeam(c) {
    const dx = c.b.x - c.a.x;
    const dy = c.b.y - c.a.y;
    const len = Math.hypot(dx, dy);
    if (len < 1) return;
    const angle = Math.atan2(dy, dx);
    const jx = c.hot ? (Math.random() - 0.5) * 2 : 0;
    const jy = c.hot ? (Math.random() - 0.5) * 2 : 0;
    context.save();
    context.translate((c.a.x + c.b.x) / 2 + jx, (c.a.y + c.b.y) / 2 + jy);
    context.rotate(angle);
    context.fillStyle = c.hot ? '#c97a3a' : PALETTE.wood;
    context.fillRect(-len / 2, -BEAM.halfThick, len, BEAM.halfThick * 2);
    context.fillStyle = PALETTE.woodLight;
    context.fillRect(-len / 2, -BEAM.halfThick, len, 4);
    context.fillStyle = PALETTE.woodDark;
    context.fillRect(-len / 2, BEAM.halfThick - 4, len, 4);
    // Grain lines along the plank.
    context.strokeStyle = 'rgba(122, 82, 39, 0.55)';
    context.lineWidth = 1.5;
    context.beginPath();
    context.moveTo(-len / 2 + 6, -2);
    context.lineTo(len / 2 - 6, -2);
    context.moveTo(-len / 2 + 6, 3);
    context.lineTo(len / 2 - 6, 3);
    context.stroke();
    // Nails at both ends.
    context.fillStyle = PALETTE.metalDark;
    context.beginPath();
    context.arc(-len / 2 + 8, 0, 2.5, 0, Math.PI * 2);
    context.arc(len / 2 - 8, 0, 2.5, 0, Math.PI * 2);
    context.fill();
    if (c.hot) {
      context.strokeStyle = '#5d2f16';
      context.lineWidth = 2;
      context.beginPath();
      context.moveTo(-4, -BEAM.halfThick);
      context.lineTo(0, 0);
      context.lineTo(-3, BEAM.halfThick);
      context.stroke();
    }
    context.restore();
  }

  function drawCrate(corners) {
    if (corners.length !== 4) return;
    context.beginPath();
    context.moveTo(corners[0].x, corners[0].y);
    for (let i = 1; i < 4; i += 1) context.lineTo(corners[i].x, corners[i].y);
    context.closePath();
    context.fillStyle = PALETTE.crate;
    context.fill();
    context.strokeStyle = PALETTE.crateDark;
    context.lineWidth = 3;
    context.stroke();
    // Cross braces and corner bolts.
    context.beginPath();
    context.moveTo(corners[0].x, corners[0].y);
    context.lineTo(corners[2].x, corners[2].y);
    context.moveTo(corners[1].x, corners[1].y);
    context.lineTo(corners[3].x, corners[3].y);
    context.stroke();
    context.fillStyle = PALETTE.metalDark;
    for (const p of corners) {
      context.beginPath();
      context.arc(p.x, p.y, 3, 0, Math.PI * 2);
      context.fill();
    }
  }

  function drawBall(p) {
    context.fillStyle = PALETTE.ball;
    context.beginPath();
    context.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    context.fill();
    context.save();
    context.translate(p.x, p.y);
    context.rotate(p.angle);
    context.fillStyle = PALETTE.ballStripe;
    context.fillRect(-p.r, -4, p.r * 2, 8);
    context.restore();
    context.fillStyle = 'rgba(255,255,255,0.5)';
    context.beginPath();
    context.arc(p.x - 6, p.y - 7, 5, 0, Math.PI * 2);
    context.fill();
  }

  function drawWheel(p) {
    context.fillStyle = PALETTE.wheel;
    context.beginPath();
    context.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = PALETTE.metal;
    context.lineWidth = 3;
    context.beginPath();
    context.arc(p.x, p.y, p.r - 5, 0, Math.PI * 2);
    context.stroke();
    context.save();
    context.translate(p.x, p.y);
    context.rotate(p.angle);
    context.strokeStyle = PALETTE.metal;
    context.lineWidth = 4;
    for (let i = 0; i < 4; i += 1) {
      context.rotate(Math.PI / 2);
      context.beginPath();
      context.moveTo(0, 0);
      context.lineTo(0, -(p.r - 6));
      context.stroke();
    }
    context.restore();
    context.fillStyle = PALETTE.wheelHub;
    context.beginPath();
    context.arc(p.x, p.y, 7, 0, Math.PI * 2);
    context.fill();
  }

  function drawWrecker(p) {
    context.fillStyle = PALETTE.wrecker;
    context.beginPath();
    context.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = PALETTE.metal;
    context.lineWidth = 2;
    context.beginPath();
    context.arc(p.x, p.y, p.r - 8, 0, Math.PI * 2);
    context.stroke();
    context.fillStyle = 'rgba(255,255,255,0.35)';
    context.beginPath();
    context.arc(p.x - 9, p.y - 10, 6, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = PALETTE.danger;
    context.font = `bold 15px ${FONT}`;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText('!', p.x, p.y + 1);
  }

  function drawAnchor(p) {
    context.fillStyle = PALETTE.metal;
    context.beginPath();
    context.arc(p.x, p.y, 9, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = PALETTE.metalDark;
    context.beginPath();
    context.arc(p.x, p.y, 4, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = PALETTE.metalDark;
    context.lineWidth = 2;
    context.beginPath();
    context.arc(p.x, p.y, 13, 0, Math.PI * 2);
    context.stroke();
  }

  function drawDebris(debris) {
    for (const d of debris) {
      context.globalAlpha = Math.max(0, d.life * 1.6);
      context.fillStyle = d.color === 'star' ? PALETTE.star : PALETTE.woodDark;
      context.fillRect(d.x - 3, d.y - 2, 6, 4);
    }
    context.globalAlpha = 1;
  }

  function drawGhost(world, mouse) {
    const s = world.state;
    if (s.tool !== 'beam' || !s.beamStart || !mouse.inside) return;
    const ghost = s.beamGhost || mouse;
    context.save();
    context.globalAlpha = 0.55;
    context.strokeStyle = PALETTE.accent;
    context.lineWidth = 2;
    context.setLineDash([8, 6]);
    context.beginPath();
    context.moveTo(s.beamStart.x, s.beamStart.y);
    context.lineTo(ghost.x, ghost.y);
    context.stroke();
    context.setLineDash([]);
    context.fillStyle = PALETTE.accent;
    context.beginPath();
    context.arc(ghost.x, ghost.y, 8, 0, Math.PI * 2);
    context.fill();
    context.restore();
    const len = Math.hypot(ghost.x - s.beamStart.x, ghost.y - s.beamStart.y);
    text(`${Math.round(len)} px`, ghost.x + 14, ghost.y - 10, 16, PALETTE.text, 'left');
  }

  function drawHud(world) {
    const s = world.state;
    const counts = world.physics.counts();
    context.textBaseline = 'top';
    text(`Score ${s.score}`, 24, 18, 26, PALETTE.text, 'left');
    text(`Stars ${s.stars}`, 200, 18, 26, PALETTE.star, 'left');
    text(`Height ${world.heightNow()} m`, FIELD.width / 2, 18, 26, PALETTE.text, 'center');
    text(`Parts ${counts.beams + counts.crates + counts.balls + counts.wheels + counts.wreckers}`, FIELD.width - 24, 18, 26, PALETTE.text, 'right');
    if (s.banner && performance.now() < s.banner.until) {
      context.save();
      context.globalAlpha = Math.min(1, (s.banner.until - performance.now()) / 400);
      text(s.banner.text, FIELD.width / 2, 64, 34, PALETTE.star, 'center');
      context.restore();
    }
  }

  function drawPanel(title, lines, prompt) {
    const height = PANEL.top + lines.length * PANEL.line + PANEL.bottom;
    const x = (FIELD.width - PANEL.width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = 'rgba(16, 20, 30, 0.72)';
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, y, PANEL.width, height);
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 2;
    context.strokeRect(x, y, PANEL.width, height);
    context.textBaseline = 'alphabetic';
    text(title, FIELD.width / 2, y + 78, 46, PALETTE.text, 'center');
    for (let index = 0; index < lines.length; index += 1) {
      text(lines[index], FIELD.width / 2, y + PANEL.top + index * PANEL.line, 21, PALETTE.muted, 'center');
    }
    text(prompt, FIELD.width / 2, y + height - 38, 23, PALETTE.accent, 'center');
  }

  /** Paint one frame: sky, statics, star, parts, ghost, HUD, then a panel for the screen. */
  function draw(world, screen, best, mouse, time) {
    const physics = world.physics;
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    drawSky(time);
    drawStatics();
    drawStar(physics.star, time);
    for (const c of physics.constraints) {
      if (c.kind === 'beam') {
        if (c.a.kind === 'wheel' && c.b.kind === 'wheel') {
          context.strokeStyle = PALETTE.metalDark;
          context.lineWidth = 6;
          context.beginPath();
          context.moveTo(c.a.x, c.a.y);
          context.lineTo(c.b.x, c.b.y);
          context.stroke();
        } else {
          drawBeam(c);
        }
      }
    }
    for (const shape of physics.shapes) {
      if (shape.kind === 'crate') drawCrate(shape.corners);
    }
    for (const p of physics.particles) {
      if (p.kind === 'ball') drawBall(p);
      else if (p.kind === 'wheel') drawWheel(p);
      else if (p.kind === 'wrecker') drawWrecker(p);
      else if (p.kind === 'anchor') drawAnchor(p);
    }
    drawDebris(physics.debris);
    drawGhost(world, mouse);
    if (screen !== SCREEN_TITLE) drawHud(world);
    if (screen === SCREEN_TITLE) {
      drawPanel('TUMBLE YARD', [
        'A physics sandbox: build it, then break it.',
        'Pick a tool below, drag beams between joints, drop balls and crates.',
        'Reach the golden star. Overloaded beams snap. Have fun wrecking.',
        best > 0 ? `Best score ${best}` : '',
      ], 'Click anywhere to start building');
    } else if (screen === SCREEN_PAUSED) {
      drawPanel('Paused', ['The yard is holding its breath.'], 'Press P or Space to carry on');
    } else if (screen === SCREEN_OVER) {
      const counts = physics.counts();
      drawPanel('Yard report', [
        `Score ${world.state.score}   Stars ${world.state.stars}   Height ${world.heightNow()} m`,
        `Beams broken ${physics.brokenBeams}   Parts standing ${counts.particles}`,
        'Build higher, wreck harder, reach the next star.',
        '',
      ], 'Press Space to build again');
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw };
}
