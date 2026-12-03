// One car: arcade physics with real drift, plus lap and progress tracking
// against the centreline. The same step drives the player and the AI cars.

import { PLAYER_TUNE, TRACK_WIDTH } from './config.js';
import { nearestSample, lateralOffset, onTrack, TRACK, wrapDist } from './track.js';

/** Car length and width, in world units (all five cars share the footprint). */
export const CAR_SIZE = { length: 46, width: 24 };

export function makeCar(def, pose, gridIndex) {
  return {
    def,
    name: def.name,
    x: pose.x,
    y: pose.y,
    angle: pose.angle,
    vx: 0,
    vy: 0,
    speed: 0,
    steer: 0,
    throttle: 0,
    brake: false,
    handbrake: false,
    drifting: false,
    slip: 0,
    offTrack: false,
    sample: 0,
    progress: 0,
    unwrapped: 0,
    lap: 1,
    lapStart: 0,
    lapTimes: [],
    bestLap: null,
    finished: false,
    finishTime: null,
    gridIndex,
    spin: 0,
  };
}

/**
 * One fixed step of arcade driving. `drive` carries the driver's intent:
 * steer (-1 left .. 1 right), throttle (0..1), brake, handbrake.
 * The model splits velocity into forward and sideways parts every step:
 * grip kills the sideways part, so a car corners; the handbrake (or a hard
 * turn at speed) drops the grip, so the tail slides and the car drifts.
 */
export function stepCar(car, drive, dt, tune) {
  const fx = Math.cos(car.angle);
  const fy = Math.sin(car.angle);
  // Forward speed along the nose.
  let forward = car.vx * fx + car.vy * fy;
  // Sideways speed across the nose; this is the drift you see.
  let lateral = -car.vx * fy + car.vy * fx;

  const onAsphalt = onTrack(car.x, car.y, car.sample);
  car.offTrack = !onAsphalt;

  // Engine and brakes work along the nose. A drive may carry its own top
  // speed (the AI cars do); otherwise the tune's top speed caps the car.
  const topSpeed = drive.topSpeed ?? tune.topSpeed;
  if (drive.throttle > 0 && forward < topSpeed) {
    forward += tune.accel * drive.throttle * dt * (onAsphalt ? 1 : 0.55);
  }
  if (drive.brake) {
    forward -= tune.brake * dt * Math.sign(forward || 1);
    if (forward < 0 && forward > -tune.reverse) forward = Math.max(forward, -tune.reverse);
    else if (forward < -tune.reverse) forward = -tune.reverse;
  }
  // Rolling drag, and the grass drags much harder than the asphalt.
  const drag = onAsphalt ? 0.25 : 1.5;
  forward -= forward * drag * dt;
  if (Math.abs(forward) < 2 && drive.throttle === 0) forward = 0;

  // Steering bites harder the faster the car goes, up to a point, and the
  // handbrake makes the nose swing round while the tail steps out.
  const handbrake = drive.handbrake;
  car.handbrake = handbrake;
  const speedFactor = Math.min(1, Math.abs(forward) / 260);
  const steerPower = tune.steer * speedFactor * (handbrake ? 1.7 : 1);
  car.angle += drive.steer * steerPower * dt * (forward >= 0 ? 1 : -1);
  car.steer = drive.steer;

  // Grip: how much of the sideways slide survives the step.
  let grip = handbrake ? tune.driftGrip : tune.grip;
  if (!onAsphalt) grip = tune.offTrackGrip;
  lateral *= Math.exp(-grip * dt);
  car.slip = lateral;
  car.drifting = Math.abs(lateral) > 110 && Math.abs(forward) > 180;

  // Rebuild the velocity from the new nose direction.
  const nfx = Math.cos(car.angle);
  const nfy = Math.sin(car.angle);
  car.vx = nfx * forward - nfy * lateral;
  car.vy = nfy * forward + nfx * lateral;
  car.x += car.vx * dt;
  car.y += car.vy * dt;
  car.speed = Math.hypot(car.vx, car.vy);
  car.throttle = drive.throttle;
  car.brake = drive.brake;
}

/**
 * After moving, refresh the car's place on the track: nearest sample, lap
 * progress and lap count. `now` is the race clock in seconds.
 */
export function trackCar(car, now, laps) {
  const near = nearestSample(car.x, car.y, car.sample);
  const prev = car.sample;
  car.sample = near.index;
  // Unwrapped progress grows as the car laps the circuit; a jump of half
  // the loop or more means the search wrapped, not the car.
  let delta = car.sample - prev;
  if (delta > TRACK.count / 2) delta -= TRACK.count;
  if (delta < -TRACK.count / 2) delta += TRACK.count;
  car.unwrapped += delta;
  car.progress = wrapDist(TRACK.samples[car.sample].dist);

  // Unwrapped counts samples; each full loop is TRACK.count samples.
  const loops = Math.floor(car.unwrapped / TRACK.count);
  if (loops >= laps && !car.finished) {
    // The final lap is done: record its time, then the car is finished.
    const lapTime = now - car.lapStart;
    if (lapTime > 3) {
      car.lapTimes.push(lapTime);
      if (car.bestLap === null || lapTime < car.bestLap) car.bestLap = lapTime;
    }
    car.lap = laps;
    car.finished = true;
    car.finishTime = now;
    return;
  }
  const lap = Math.min(laps, loops + 1);
  if (lap > car.lap) {
    const lapTime = now - car.lapStart;
    if (lapTime > 3) {
      car.lapTimes.push(lapTime);
      if (car.bestLap === null || lapTime < car.bestLap) car.bestLap = lapTime;
    }
    car.lap = lap;
    car.lapStart = now;
  }
}

/** Push two overlapping cars apart so the field cannot drive through itself. */
export function separateCars(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const d = Math.hypot(dx, dy);
  const min = CAR_SIZE.length * 0.82;
  if (d === 0 || d >= min) return;
  const push = (min - d) / 2;
  const nx = dx / d;
  const ny = dy / d;
  a.x -= nx * push;
  a.y -= ny * push;
  b.x += nx * push;
  b.y += ny * push;
  // A nudge trades a little speed between the two cars.
  const avg = (a.speed + b.speed) / 2;
  a.speed = Math.max(0, avg * 0.92);
  b.speed = Math.max(0, avg * 0.92);
}

/** Signed distance from the centreline, for off-track checks and AI lanes. */
export function carLateral(car) {
  return lateralOffset(car.x, car.y, car.sample);
}

export function trackHalfWidth() {
  return TRACK_WIDTH / 2;
}
