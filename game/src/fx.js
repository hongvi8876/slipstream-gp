// The visible traces of driving: tyre smoke, skid marks, sparks and the
// speed lines that sell velocity. All of it is pooled and fades on its own,
// so the game never allocates while racing.

/** How many skid-mark segments the track remembers. */
const SKID_MAX = 900;
/** How many particles can be alive at once. */
const PARTICLE_MAX = 320;

export function makeFx() {
  return {
    skids: [],
    particles: [],
  };
}

/** A short dark skid segment between two points, left by a sliding tyre. */
export function addSkid(fx, x1, y1, x2, y2) {
  fx.skids.push({ x1, y1, x2, y2, life: 1 });
  if (fx.skids.length > SKID_MAX) fx.skids.splice(0, fx.skids.length - SKID_MAX);
}

/** A puff of tyre smoke at (x, y), drifting up and out. */
export function addSmoke(fx, x, y, vx, vy) {
  if (fx.particles.length >= PARTICLE_MAX) return;
  fx.particles.push({
    kind: 'smoke',
    x, y,
    vx: vx * 0.25,
    vy: vy * 0.25 - 12,
    size: 7 + Math.random() * 7,
    life: 1,
    decay: 0.9 + Math.random() * 0.5,
  });
}

/** Sparks where a car scrapes the edge: bright, fast, gone in a blink. */
export function addSparks(fx, x, y, nx, ny) {
  for (let i = 0; i < 5; i += 1) {
    if (fx.particles.length >= PARTICLE_MAX) return;
    fx.particles.push({
      kind: 'spark',
      x, y,
      vx: nx * 60 + (Math.random() - 0.5) * 160,
      vy: ny * 60 + (Math.random() - 0.5) * 160,
      size: 2 + Math.random() * 2,
      life: 1,
      decay: 3.2,
    });
  }
}

/** A speed line: a short white streak rushing past the car. */
export function addSpeedLine(fx, x, y, angle, speed) {
  if (fx.particles.length >= PARTICLE_MAX) return;
  fx.particles.push({
    kind: 'line',
    x, y,
    vx: Math.cos(angle) * speed * 0.4,
    vy: Math.sin(angle) * speed * 0.4,
    size: 26 + speed * 0.05,
    life: 1,
    decay: 2.4,
  });
}

/** Fade everything one step. */
export function stepFx(fx, dt) {
  for (let i = fx.skids.length - 1; i >= 0; i -= 1) {
    fx.skids[i].life -= dt * 0.045;
    if (fx.skids[i].life <= 0) fx.skids.splice(i, 1);
  }
  for (let i = fx.particles.length - 1; i >= 0; i -= 1) {
    const p = fx.particles[i];
    p.life -= dt * p.decay;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    if (p.kind === 'smoke') p.size += dt * 26;
    if (p.life <= 0) fx.particles.splice(i, 1);
  }
}
