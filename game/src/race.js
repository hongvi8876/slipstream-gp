// The race itself: the state machine (title, countdown, racing, results),
// the clock, the positions and the lap times. It owns no drawing and no
// physics — it just says what phase the race is in and who stands where.

import { COUNTDOWN, LAPS } from './config.js';

/** Race phases. */
export const PHASE = {
  TITLE: 'title',
  COUNTDOWN: 'countdown',
  RACING: 'racing',
  FINISHED: 'finished',
};

export function makeRace(cars) {
  return {
    phase: PHASE.TITLE,
    clock: 0,
    countdown: 0,
    light: 0,
    cars,
    positions: cars.map((c) => c),
    winner: null,
    raceOver: false,
    // After the player finishes, the race winds down so the rest of the
    // field can finish too and the results show real times for everyone.
    finishTimer: null,
  };
}

/** Start the countdown lights; the cars hold still until GO. */
export function startCountdown(race) {
  race.phase = PHASE.COUNTDOWN;
  race.countdown = 0;
  race.light = 0;
  race.clock = 0;
  for (const car of race.cars) {
    car.lap = 1;
    car.lapStart = 0;
    car.lapTimes = [];
    car.bestLap = null;
    car.finished = false;
    car.finishTime = null;
    car.unwrapped = 0;
  }
}

/** Advance the countdown; returns true on the step the lights go green. */
export function stepCountdown(race, dt) {
  race.countdown += dt;
  const lit = Math.min(COUNTDOWN.lights, Math.floor(race.countdown / COUNTDOWN.lightSeconds) + 1);
  race.light = lit;
  if (race.countdown >= COUNTDOWN.lights * COUNTDOWN.lightSeconds) {
    race.phase = PHASE.RACING;
    race.clock = 0;
    return true;
  }
  return false;
}

/**
 * Rank the field by race progress: most laps done first, then furthest
 * along the lap, then the car's grid slot as a tiebreak.
 */
export function rankCars(cars) {
  return [...cars].sort((a, b) => {
    const aDone = a.finished ? Infinity : a.unwrapped;
    const bDone = b.finished ? Infinity : b.unwrapped;
    if (aDone !== bDone) return bDone - aDone;
    if (a.finishTime !== null && b.finishTime !== null) return a.finishTime - b.finishTime;
    return a.gridIndex - b.gridIndex;
  });
}

/** Refresh the race clock and the standings; the race ends when the player finishes. */
export function stepRace(race, dt) {
  if (race.phase !== PHASE.RACING) return;
  race.clock += dt;
  race.positions = rankCars(race.cars);
  const player = race.cars[0];
  if (player.finished && race.finishTimer === null) race.finishTimer = 0;
  if (race.finishTimer !== null) {
    race.finishTimer += dt;
    // End once the whole field is home, or after ten seconds of wind-down.
    if (race.cars.every((c) => c.finished) || race.finishTimer > 10) {
      race.phase = PHASE.FINISHED;
      race.raceOver = true;
      race.winner = race.positions[0];
    }
  }
}

/** The player's standing, 1-based. */
export function playerPosition(race) {
  return race.positions.indexOf(race.cars[0]) + 1;
}

/** The race time as m:ss.t. */
export function formatTime(t) {
  if (t === null || t === undefined || !Number.isFinite(t)) return '--:--.-';
  const minutes = Math.floor(t / 60);
  const seconds = t - minutes * 60;
  return `${minutes}:${seconds.toFixed(1).padStart(4, '0')}`;
}

/** The final standings: every car in order, with total and best lap times. */
export function resultsTable(race) {
  return race.positions.map((car, i) => ({
    place: i + 1,
    name: car.name,
    color: car.def.color,
    total: car.finishTime,
    best: car.bestLap,
    isPlayer: car === race.cars[0],
  }));
}
