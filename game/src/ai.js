// The AI drivers: each one steers at a point ahead on the centreline,
// brakes early for corners, and rubber-bands to the player so the field
// stays close for a whole race. The same driver also steers the player
// when the game runs on autopilot (screenshots and the ?auto=1 test).

import { PLAYER_TUNE, RUBBER_BAND } from './config.js';
import { bendAhead, pointAhead } from './track.js';

/** Look this far ahead of the car for the steering target. */
const LOOK_AHEAD = 150;
/** Brake when the bend ahead is sharper than this (radians over 260 units). */
const BRAKE_BEND = 0.22;

/** Wrap an angle to (-PI, PI]. */
function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a <= -Math.PI) a += Math.PI * 2;
  return a;
}

/**
 * Drive one AI car for a step. `playerProgress` is the player's unwrapped
 * progress in samples, for rubber-banding; pass null to run without it.
 */
export function driveAI(car, playerProgress, rng) {
  const tune = PLAYER_TUNE;
  // Top speed is the car's skill times the player's tune, bent toward the
  // player: an AI car behind the player gains pace, one ahead loses a little.
  let top = tune.topSpeed * car.def.skill;
  if (playerProgress !== null) {
    const gap = playerProgress - car.unwrapped;
    if (gap > 0) top *= 1 + Math.min(RUBBER_BAND.maxBoost, gap * RUBBER_BAND.behindBoost);
    else top *= 1 - Math.min(RUBBER_BAND.maxCut, -gap * RUBBER_BAND.aheadCut);
  }

  // The steering target: a point ahead on the centreline, pulled toward the
  // inside of the coming bend so the car cuts the corner like a driver.
  const target = pointAhead(car.sample, LOOK_AHEAD);
  const bend = bendAhead(car.sample, 260);
  const inside = bend > 0 ? 1 : -1;
  const cut = Math.min(46, Math.abs(bend) * 130) * inside;
  const tx = target.x - target.ty * cut;
  const ty = target.y + target.tx * cut;

  const want = Math.atan2(ty - car.y, tx - car.x);
  const diff = wrapAngle(want - car.angle);
  // Steer hard when the target is far off the nose, gently when it is not.
  const steer = Math.max(-1, Math.min(1, diff * 2.2));

  // Brake early: the sharper the bend ahead, the sooner the foot comes off.
  const cornerSpeed = 235 + Math.max(0, 0.6 - Math.abs(bend)) * 480;
  const slow = Math.abs(bend) > BRAKE_BEND || car.speed > cornerSpeed;
  const throttle = slow ? 0.25 : 1;
  const brake = car.speed > top || (Math.abs(bend) > 0.5 && car.speed > 300);

  // A little wobble keeps the field from looking like a train: each car
  // picks its own line through the corner.
  const wobble = (rng() - 0.5) * 0.06;

  return {
    steer: Math.max(-1, Math.min(1, steer + wobble)),
    throttle,
    brake,
    handbrake: false,
    topSpeed: top,
  };
}

/** The autopilot's view of a car: where it is going, for the shot staging. */
export function aiTopSpeed(car, playerProgress) {
  const top = PLAYER_TUNE.topSpeed * car.def.skill;
  if (playerProgress === null) return top;
  const gap = playerProgress - car.unwrapped;
  if (gap > 0) return top * (1 + Math.min(RUBBER_BAND.maxBoost, gap * RUBBER_BAND.behindBoost));
  return top * (1 - Math.min(RUBBER_BAND.maxCut, -gap * RUBBER_BAND.aheadCut));
}
