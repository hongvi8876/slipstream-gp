// The circuit: a closed Catmull-Rom loop through hand-placed control points,
// sampled densely so the cars, the renderer and the lap logic all share one
// centreline. Sample 0 is the start/finish line, on the top straight.

import { TRACK_WIDTH } from './config.js';

/**
 * Control points of the "Harbour Loop": a fast top straight, a sweeping
 * right-hander, a tight hairpin at the bottom right, an S-curve along the
 * bottom and a left sweeper back up to the line. y grows downwards.
 */
const POINTS = [
  [300, 400],
  [900, 255],
  [1500, 300],
  [2050, 430],
  [2260, 800],
  [2100, 1160],
  [1700, 1360],
  [1300, 1240],
  [1000, 1460],
  [600, 1300],
  [300, 1000],
  [215, 700],
];

/** World units between centreline samples. */
const SAMPLE_STEP = 4;

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

function buildSamples() {
  const raw = [];
  const n = POINTS.length;
  for (let i = 0; i < n; i += 1) {
    const p0 = POINTS[(i - 1 + n) % n];
    const p1 = POINTS[i];
    const p2 = POINTS[(i + 1) % n];
    const p3 = POINTS[(i + 2) % n];
    const segLen = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]);
    const steps = Math.max(8, Math.round(segLen / SAMPLE_STEP));
    for (let s = 0; s < steps; s += 1) raw.push(catmullRom(p0, p1, p2, p3, s / steps));
  }
  // Cumulative distance along the loop, and a tangent per sample.
  const samples = [];
  let total = 0;
  for (let i = 0; i < raw.length; i += 1) {
    const next = raw[(i + 1) % raw.length];
    const dx = next[0] - raw[i][0];
    const dy = next[1] - raw[i][1];
    const len = Math.hypot(dx, dy) || 1;
    samples.push({ x: raw[i][0], y: raw[i][1], dist: total, tx: dx / len, ty: dy / len });
    total += len;
  }
  return { samples, length: total };
}

const { samples, length } = buildSamples();

export const TRACK = {
  samples,
  length,
  halfWidth: TRACK_WIDTH / 2,
  count: samples.length,
};

/** Wrap a sample index onto the loop. */
export function wrapIndex(i) {
  const n = TRACK.count;
  return ((i % n) + n) % n;
}

/** The sample nearest the hairpin: the tight right-hander, bottom right. */
export function hairpinIndex() {
  let best = 0;
  let bestD = Infinity;
  for (let i = 0; i < TRACK.count; i += 1) {
    const s = TRACK.samples[i];
    const d = (s.x - 1700) * (s.x - 1700) + (s.y - 1360) * (s.y - 1360);
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  return best;
}

/** Wrap a distance onto the loop. */
export function wrapDist(d) {
  return ((d % TRACK.length) + TRACK.length) % TRACK.length;
}

/**
 * The sample nearest (x, y), searching only a window around `hint` — a car
 * never teleports, so its nearest sample is always close to the last one.
 */
export function nearestSample(x, y, hint) {
  const window = 60;
  let best = hint;
  let bestD = Infinity;
  for (let k = -window; k <= window; k += 1) {
    const i = wrapIndex(hint + k);
    const s = samples[i];
    const d = (s.x - x) * (s.x - x) + (s.y - y) * (s.y - y);
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  return { index: best, distSq: bestD };
}

/** Centreline point and tangent `ahead` units past sample `index`. */
export function pointAhead(index, ahead) {
  const s = samples[wrapIndex(index)];
  const d = wrapDist(s.dist + ahead);
  const i = Math.floor((d / TRACK.length) * TRACK.count) % TRACK.count;
  return samples[wrapIndex(i)];
}

/** How far (x, y) sits from the centreline, signed: positive is left of travel. */
export function lateralOffset(x, y, index) {
  const s = samples[wrapIndex(index)];
  const dx = x - s.x;
  const dy = y - s.y;
  return dx * -s.ty + dy * s.tx;
}

/** True when (x, y) is on the asphalt (a little margin past the edge). */
export function onTrack(x, y, index) {
  return Math.abs(lateralOffset(x, y, index)) <= TRACK.halfWidth + 6;
}

/** The start pose: sample `back` units behind the line, lane `lane` across it. */
export function startPose(back, lane) {
  const s = samples[wrapIndex(0)];
  const i = wrapIndex(Math.round((-back / TRACK.length) * TRACK.count));
  const p = samples[i];
  const angle = Math.atan2(p.ty, p.tx);
  return {
    x: p.x - p.ty * lane,
    y: p.y + p.tx * lane,
    angle,
  };
}

/** Curvature ahead of a sample: how sharply the track bends in the next stretch. */
export function bendAhead(index, ahead) {
  const a = samples[wrapIndex(index)];
  const b = pointAhead(index, ahead);
  const cross = a.tx * b.ty - a.ty * b.tx;
  const dot = a.tx * b.tx + a.ty * b.ty;
  return Math.atan2(cross, dot);
}
