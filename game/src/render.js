// Everything the eye sees: the circuit, the cars, the smoke and skid marks,
// the HUD and the results. The world is drawn through a camera that follows
// the player; the HUD is drawn in screen space on top of it. The canvas is
// a fixed 1280x800 logical frame, scaled by CSS to fit the window.

import { COUNTDOWN, FONT, LAPS, PALETTE } from './config.js';
import { CAR_SIZE } from './car.js';
import { TRACK, nearestSample, wrapIndex } from './track.js';
import { formatTime, PHASE, playerPosition, resultsTable } from './race.js';
import { makeRng } from './rng.js';

const COUNTDOWN_LIGHTS = COUNTDOWN.lights;

export const VIEW = { width: 1280, height: 800 };

/** Camera zoom: world units per screen pixel, inverted (smaller shows more). */
const ZOOM = 0.82;

/** Where the decorations sit: trees, tyre stacks, the grandstand, the sand. */
function decorate() {
  const rng = makeRng(7);
  const trees = [];
  const stacks = [];
  for (let i = 0; i < 90; i += 1) {
    const x = 60 + rng() * 2480;
    const y = 60 + rng() * 1680;
    const near = nearestSample(x, y, 0);
    const s = TRACK.samples[near.index];
    const d = Math.hypot(x - s.x, y - s.y);
    if (d < TRACK.halfWidth + 55) continue;
    if (rng() < 0.72) trees.push({ x, y, r: 12 + rng() * 10 });
    else stacks.push({ x, y });
  }
  return { trees, stacks };
}

const DECOR = decorate();

/** Corner zones: samples where the track bends hard, for the kerbs. */
function cornerZones() {
  const zones = [];
  let start = -1;
  for (let i = 0; i < TRACK.count; i += 1) {
    const a = TRACK.samples[i];
    const b = TRACK.samples[wrapIndex(i + 60)];
    const cross = a.tx * b.ty - a.ty * b.tx;
    if (Math.abs(cross) > 0.35) {
      if (start < 0) start = i;
    } else if (start >= 0) {
      zones.push([start, i]);
      start = -1;
    }
  }
  if (start >= 0) zones.push([start, TRACK.count - 1]);
  return zones;
}

const KERBS = cornerZones();

function drawTrack(ctx, cam) {
  const { samples } = TRACK;
  // Grass: mow stripes across the whole backdrop.
  ctx.fillStyle = PALETTE.grass;
  ctx.fillRect(cam.x - 40, cam.y - 40, cam.w + 80, cam.h + 80);
  ctx.fillStyle = PALETTE.grassDark;
  const stripe = 120;
  const x0 = Math.floor((cam.x - 40) / stripe) * stripe;
  for (let x = x0; x < cam.x + cam.w + 40; x += stripe * 2) {
    ctx.fillRect(x, cam.y - 40, stripe, cam.h + 80);
  }

  // Sand trap beside the hairpin (bottom right of the loop).
  ctx.fillStyle = PALETTE.sand;
  ctx.beginPath();
  ctx.ellipse(1980, 1330, 150, 80, 0.3, 0, Math.PI * 2);
  ctx.fill();

  // Asphalt: one thick stroke along the centreline.
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.strokeStyle = PALETTE.asphaltDark;
  ctx.lineWidth = TRACK.halfWidth * 2 + 14;
  ctx.beginPath();
  samples.forEach((s, i) => (i === 0 ? ctx.moveTo(s.x, s.y) : ctx.lineTo(s.x, s.y)));
  ctx.closePath();
  ctx.stroke();
  ctx.strokeStyle = PALETTE.asphalt;
  ctx.lineWidth = TRACK.halfWidth * 2;
  ctx.stroke();

  // Edge lines, white, just inside the asphalt edge.
  ctx.strokeStyle = PALETTE.edge;
  ctx.lineWidth = 4;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    samples.forEach((s, i) => {
      const x = s.x + -s.ty * side * (TRACK.halfWidth - 5);
      const y = s.y + s.tx * side * (TRACK.halfWidth - 5);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.closePath();
    ctx.stroke();
  }

  // Kerbs on the corners: red and white blocks along both edges.
  for (const [from, to] of KERBS) {
    for (let i = from; i < to; i += 6) {
      const s = samples[wrapIndex(i)];
      const block = Math.floor(i / 6) % 2 === 0;
      ctx.fillStyle = block ? PALETTE.kerbRed : PALETTE.kerbWhite;
      for (const side of [-1, 1]) {
        const ex = -s.ty * side;
        const ey = s.tx * side;
        ctx.save();
        ctx.translate(s.x + ex * (TRACK.halfWidth + 2), s.y + ey * (TRACK.halfWidth + 2));
        ctx.rotate(Math.atan2(s.ty, s.tx));
        ctx.fillRect(-14, -7, 28, 14);
        ctx.restore();
      }
    }
  }

  // Centre dashes.
  ctx.strokeStyle = 'rgba(245,242,234,0.55)';
  ctx.lineWidth = 4;
  ctx.setLineDash([26, 34]);
  ctx.beginPath();
  samples.forEach((s, i) => (i === 0 ? ctx.moveTo(s.x, s.y) : ctx.lineTo(s.x, s.y)));
  ctx.closePath();
  ctx.stroke();
  ctx.setLineDash([]);

  // Start/finish: a chequered strip across the track at sample 0.
  const s0 = samples[0];
  const rows = 2;
  const cols = 8;
  const w = (TRACK.halfWidth * 2) / cols;
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      ctx.fillStyle = (r + c) % 2 === 0 ? '#111111' : '#f5f2ea';
      ctx.save();
      ctx.translate(s0.x, s0.y);
      ctx.rotate(Math.atan2(s0.ty, s0.tx));
      ctx.fillRect(-TRACK.halfWidth + c * w, -9 + r * 9, w, 9);
      ctx.restore();
    }
  }

  // Decorations: trees and tyre stacks, only the ones on screen.
  for (const t of DECOR.trees) {
    if (t.x < cam.x - 30 || t.x > cam.x + cam.w + 30 || t.y < cam.y - 30 || t.y > cam.y + cam.h + 30) continue;
    ctx.fillStyle = '#1d5c2a';
    ctx.beginPath();
    ctx.arc(t.x, t.y, t.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#2c8a3e';
    ctx.beginPath();
    ctx.arc(t.x - 3, t.y - 3, t.r * 0.7, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const st of DECOR.stacks) {
    if (st.x < cam.x - 20 || st.x > cam.x + cam.w + 20 || st.y < cam.y - 20 || st.y > cam.y + cam.h + 20) continue;
    ctx.fillStyle = '#1c1f24';
    ctx.beginPath();
    ctx.arc(st.x, st.y, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#3a3f47';
    ctx.beginPath();
    ctx.arc(st.x, st.y, 5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Grandstand beside the start straight.
  ctx.fillStyle = '#20262e';
  ctx.fillRect(520, 120, 340, 62);
  ctx.fillStyle = '#39424e';
  for (let i = 0; i < 8; i += 1) ctx.fillRect(530 + i * 42, 128, 32, 12);
  ctx.fillStyle = PALETTE.gold;
  ctx.font = `bold 22px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText('HARBOUR LOOP', 690, 168);
}

/** One car's silhouette, drawn pointing along +x, centred on the origin. */
function drawCarBody(ctx, car) {
  const { length, width } = CAR_SIZE;
  const half = length / 2;
  const w2 = width / 2;
  const c = car.def;
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(3, 4, half + 2, w2 + 2, 0, 0, Math.PI * 2);
  ctx.fill();

  // Wheels.
  ctx.fillStyle = '#101216';
  const wheel = (x, y, ww, hh) => ctx.fillRect(x - ww / 2, y - hh / 2, ww, hh);
  if (c.shape === 'openwheel') {
    wheel(-half + 8, -w2 - 5, 12, 7);
    wheel(-half + 8, w2 + 5, 12, 7);
    wheel(half - 10, -w2 - 5, 12, 7);
    wheel(half - 10, w2 + 5, 12, 7);
  } else {
    wheel(-half + 9, -w2 - 2, 11, 6);
    wheel(-half + 9, w2 + 2, 11, 6);
    wheel(half - 11, -w2 - 2, 11, 6);
    wheel(half - 11, w2 + 2, 11, 6);
  }

  // Body, one silhouette per car.
  ctx.fillStyle = c.color;
  ctx.strokeStyle = c.dark;
  ctx.lineWidth = 2;
  ctx.beginPath();
  if (c.shape === 'wedge') {
    ctx.moveTo(half, 0);
    ctx.lineTo(half - 12, -w2 + 2);
    ctx.lineTo(-half + 6, -w2 + 4);
    ctx.lineTo(-half, -w2 + 8);
    ctx.lineTo(-half, w2 - 8);
    ctx.lineTo(-half + 6, w2 - 4);
    ctx.lineTo(half - 12, w2 - 2);
  } else if (c.shape === 'openwheel') {
    ctx.moveTo(half, 0);
    ctx.lineTo(half - 8, -5);
    ctx.lineTo(-half + 14, -6);
    ctx.lineTo(-half, -4);
    ctx.lineTo(-half, 4);
    ctx.lineTo(-half + 14, 6);
    ctx.lineTo(half - 8, 5);
    ctx.moveTo(half - 2, -w2 + 4);
    ctx.lineTo(half - 2, w2 - 4);
  } else if (c.shape === 'boxy') {
    ctx.rect(-half, -w2, length, width);
  } else if (c.shape === 'bubble') {
    ctx.ellipse(0, 0, half, w2, 0, 0, Math.PI * 2);
  } else {
    // gt: long coupe with a hood and a spoiler.
    ctx.moveTo(half, -2);
    ctx.lineTo(half - 6, -w2 + 3);
    ctx.lineTo(-half + 10, -w2 + 3);
    ctx.lineTo(-half, -w2 + 7);
    ctx.lineTo(-half, w2 - 7);
    ctx.lineTo(-half + 10, w2 - 3);
    ctx.lineTo(half - 6, w2 - 3);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Cockpit and stripe.
  ctx.fillStyle = c.dark;
  if (c.shape === 'boxy') {
    ctx.fillRect(-half + 8, -w2 + 4, 14, width - 8);
    ctx.fillStyle = '#dfe6ec';
    ctx.fillRect(half - 12, -w2 + 4, 6, width - 8);
  } else {
    ctx.beginPath();
    ctx.ellipse(-2, 0, 9, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.fillRect(6, -2, 12, 4);
  }
  if (c.shape === 'gt' || c.shape === 'wedge') {
    ctx.fillStyle = c.dark;
    ctx.fillRect(-half + 2, -w2 - 1, 5, width + 2);
  }

  // Race number on the roof.
  ctx.fillStyle = '#ffffff';
  ctx.font = `bold 13px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(car.gridIndex + 1), -2, 0);
  ctx.textBaseline = 'alphabetic';
}

function drawCar(ctx, car, isPlayer) {
  ctx.save();
  ctx.translate(car.x, car.y);
  ctx.rotate(car.angle);
  drawCarBody(ctx, car);
  ctx.restore();
  if (isPlayer) {
    // A small marker above the player's car, so the eye finds it at once.
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(car.x, car.y - 34);
    ctx.lineTo(car.x - 7, car.y - 44);
    ctx.lineTo(car.x + 7, car.y - 44);
    ctx.closePath();
    ctx.fill();
  }
}

function drawFx(ctx, fx) {
  for (const s of fx.skids) {
    ctx.strokeStyle = `rgba(15,15,18,${0.5 * s.life})`;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(s.x1, s.y1);
    ctx.lineTo(s.x2, s.y2);
    ctx.stroke();
  }
  for (const p of fx.particles) {
    if (p.kind === 'smoke') {
      ctx.fillStyle = `rgba(207,214,221,${0.42 * p.life})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    } else if (p.kind === 'spark') {
      ctx.fillStyle = `rgba(255,209,102,${p.life})`;
      ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    } else {
      ctx.strokeStyle = `rgba(255,255,255,${0.5 * p.life})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x - p.vx * 0.06, p.y - p.vy * 0.06);
      ctx.stroke();
    }
  }
}

function drawMinimap(ctx, cars) {
  const mw = 218;
  const mh = 148;
  const x0 = 18;
  const y0 = VIEW.height - mh - 16;
  ctx.fillStyle = 'rgba(16,21,28,0.85)';
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(x0, y0, mw, mh, 10);
  ctx.fill();
  ctx.stroke();
  const sx = (mw - 24) / 2600;
  const sy = (mh - 24) / 1800;
  const s = Math.min(sx, sy);
  const ox = x0 + 12 + (mw - 24 - 2600 * s) / 2;
  const oy = y0 + 12 + (mh - 24 - 1800 * s) / 2;
  ctx.strokeStyle = '#5b6673';
  ctx.lineWidth = 5;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  TRACK.samples.forEach((p, i) => {
    const x = ox + p.x * s;
    const y = oy + p.y * s;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.closePath();
  ctx.stroke();
  for (const car of cars) {
    ctx.fillStyle = car.def.color;
    ctx.beginPath();
    ctx.arc(ox + car.x * s, oy + car.y * s, car === cars[0] ? 5 : 3.5, 0, Math.PI * 2);
    ctx.fill();
    if (car === cars[0]) {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
  }
}

function ordinal(n) {
  if (n === 1) return '1st';
  if (n === 2) return '2nd';
  if (n === 3) return '3rd';
  return `${n}th`;
}

function drawHud(ctx, race, player, bestLap) {
  const pos = playerPosition(race);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';

  // Top-left: lap and position.
  ctx.fillStyle = 'rgba(16,21,28,0.85)';
  ctx.beginPath();
  ctx.roundRect(16, 14, 250, 64, 10);
  ctx.fill();
  ctx.fillStyle = PALETTE.text;
  ctx.font = `bold 26px ${FONT}`;
  ctx.fillText(`LAP ${Math.min(player.lap, LAPS)}/${LAPS}`, 30, 42);
  ctx.fillStyle = pos === 1 ? PALETTE.gold : PALETTE.text;
  ctx.font = `bold 30px ${FONT}`;
  ctx.fillText(ordinal(pos), 150, 44);
  ctx.fillStyle = PALETTE.muted;
  ctx.font = `15px ${FONT}`;
  ctx.fillText(player.lap === LAPS ? 'FINAL LAP' : `BEST ${formatTime(player.bestLap ?? bestLap)}`, 30, 66);

  // Top-centre: race time.
  ctx.fillStyle = 'rgba(16,21,28,0.85)';
  ctx.beginPath();
  ctx.roundRect(VIEW.width / 2 - 90, 14, 180, 44, 10);
  ctx.fill();
  ctx.fillStyle = PALETTE.text;
  ctx.font = `bold 24px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText(formatTime(race.clock), VIEW.width / 2, 44);
  ctx.textAlign = 'left';

  // Bottom-right: speed, big enough to read at a glance.
  const kmh = Math.round(Math.abs(player.speed) * 0.55);
  ctx.fillStyle = 'rgba(16,21,28,0.85)';
  ctx.beginPath();
  ctx.roundRect(VIEW.width - 216, VIEW.height - 92, 200, 76, 10);
  ctx.fill();
  ctx.fillStyle = PALETTE.text;
  ctx.font = `bold 44px ${FONT}`;
  ctx.textAlign = 'right';
  ctx.fillText(String(kmh), VIEW.width - 66, VIEW.height - 32);
  ctx.fillStyle = PALETTE.muted;
  ctx.font = `bold 16px ${FONT}`;
  ctx.fillText('km/h', VIEW.width - 28, VIEW.height - 32);
  ctx.textAlign = 'left';

  drawMinimap(ctx, race.cars);
}

function drawCountdown(ctx, race) {
  const cx = VIEW.width / 2;
  const cy = 150;
  for (let i = 0; i < COUNTDOWN_LIGHTS; i += 1) {
    ctx.fillStyle = i < race.light ? '#ff3b30' : '#3a3f47';
    ctx.beginPath();
    ctx.arc(cx - 56 + i * 56, cy, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#10151c';
    ctx.lineWidth = 3;
    ctx.stroke();
  }
  if (race.phase === PHASE.COUNTDOWN) {
    const left = COUNTDOWN_LIGHTS - race.light;
    ctx.fillStyle = 'rgba(244,246,248,0.95)';
    ctx.font = `bold 110px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText(left > 0 ? String(left) : 'GO!', cx, 330);
    ctx.textAlign = 'left';
  }
}

function drawTitle(ctx, race, bestLap) {
  ctx.fillStyle = 'rgba(10,14,18,0.55)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.gold;
  ctx.font = `bold 84px ${FONT}`;
  ctx.fillText('SLIPSTREAM GP', VIEW.width / 2, 250);
  ctx.fillStyle = PALETTE.text;
  ctx.font = `bold 28px ${FONT}`;
  ctx.fillText('Harbour Loop  ·  3 laps  ·  5 cars', VIEW.width / 2, 300);
  ctx.fillStyle = PALETTE.muted;
  ctx.font = `20px ${FONT}`;
  ctx.fillText('Arrow keys or WASD to drive  ·  Space to drift  ·  R to reset to the track', VIEW.width / 2, 348);
  ctx.fillText('Brake early for the hairpin — the field stays close, so every corner counts.', VIEW.width / 2, 380);
  ctx.fillStyle = PALETTE.text;
  ctx.font = `bold 26px ${FONT}`;
  ctx.fillText('Press ENTER to start', VIEW.width / 2, 450);
  if (bestLap !== null) {
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `19px ${FONT}`;
    ctx.fillText(`Best lap: ${formatTime(bestLap)}`, VIEW.width / 2, 492);
  }
  ctx.textAlign = 'left';
}

function drawResults(ctx, race) {
  ctx.fillStyle = 'rgba(10,14,18,0.72)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const rows = resultsTable(race);
  const panelW = 560;
  const panelH = 150 + rows.length * 52;
  const px = (VIEW.width - panelW) / 2;
  const py = (VIEW.height - panelH) / 2;
  ctx.fillStyle = PALETTE.panel;
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(px, py, panelW, panelH, 14);
  ctx.fill();
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.gold;
  ctx.font = `bold 40px ${FONT}`;
  ctx.fillText(race.winner === race.cars[0] ? 'YOU WIN!' : 'RACE OVER', VIEW.width / 2, py + 58);
  ctx.font = `19px ${FONT}`;
  ctx.fillStyle = PALETTE.muted;
  ctx.fillText(`Harbour Loop  ·  ${LAPS} laps  ·  winner ${race.winner ? race.winner.name : ''}`, VIEW.width / 2, py + 88);
  ctx.textAlign = 'left';
  rows.forEach((row, i) => {
    const y = py + 118 + i * 52;
    ctx.fillStyle = row.color;
    ctx.fillRect(px + 28, y - 14, 18, 18);
    ctx.fillStyle = row.isPlayer ? PALETTE.gold : PALETTE.text;
    ctx.font = `bold 21px ${FONT}`;
    ctx.fillText(`${row.place}.  ${row.name}${row.isPlayer ? '  (YOU)' : ''}`, px + 58, y + 2);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `19px ${FONT}`;
    ctx.textAlign = 'right';
    ctx.fillText(`total ${formatTime(row.total)}   best ${formatTime(row.best)}`, px + panelW - 28, y + 2);
    ctx.textAlign = 'left';
  });
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.text;
  ctx.font = `bold 22px ${FONT}`;
  ctx.fillText('Press ENTER to race again', VIEW.width / 2, py + panelH - 18);
  ctx.textAlign = 'left';
}

/** The camera: centred on the player, clamped to the world. */
export function cameraFor(player) {
  const w = VIEW.width / ZOOM;
  const h = VIEW.height / ZOOM;
  let x = player.x - w / 2;
  let y = player.y - h / 2;
  x = Math.max(-80, Math.min(2600 - w + 80, x));
  y = Math.max(-80, Math.min(1800 - h + 80, y));
  return { x, y, w, h };
}

/** Draw one frame: world through the camera, then the HUD and overlays. */
export function draw(ctx, game) {
  const { race, fx, bestLap } = game;
  const player = race.cars[0];
  const cam = cameraFor(player);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, VIEW.width, VIEW.height);
  ctx.save();
  ctx.scale(ZOOM, ZOOM);
  ctx.translate(-cam.x, -cam.y);
  drawTrack(ctx, cam);
  drawFx(ctx, fx);
  // Farthest cars first, so the leaders draw on top.
  const order = [...race.cars].sort((a, b) => a.unwrapped - b.unwrapped);
  for (const car of order) drawCar(ctx, car, car === player);
  ctx.restore();

  if (race.phase === PHASE.TITLE) {
    drawTitle(ctx, race, bestLap);
    return;
  }
  drawHud(ctx, race, player, bestLap);
  if (race.phase === PHASE.COUNTDOWN) drawCountdown(ctx, race);
  if (race.phase === PHASE.RACING && race.clock < 1.2) {
    ctx.fillStyle = 'rgba(244,246,248,0.95)';
    ctx.font = `bold 84px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText('GO!', VIEW.width / 2, 330);
    ctx.textAlign = 'left';
  }
  if (race.phase === PHASE.FINISHED) drawResults(ctx, race);
}
