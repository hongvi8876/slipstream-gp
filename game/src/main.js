// Slipstream GP — boot, the fixed-step loop and the wiring between the
// modules. The game owns one `game` object: the race, the cars, the effects
// and the best lap. Screenshots stage it through stageShot; a real player
// drives it through the keyboard. ?auto=1 hands the player to the AI, so a
// whole race can be played end to end without touching a key.

import { BEST_KEY, CARS, LAPS, PLAYER_TUNE, STEP } from './config.js';
import { makeRng } from './rng.js';
import { makeCar, separateCars, stepCar, trackCar, CAR_SIZE } from './car.js';
import { driveAI } from './ai.js';
import { makeFx, addSmoke, addSparks, addSpeedLine, addSkid, stepFx } from './fx.js';
import { makeRace, startCountdown, stepCountdown, stepRace, PHASE } from './race.js';
import { bindInput, clearPressed, driveFromInput, makeInput } from './input.js';
import { draw, VIEW } from './render.js';
import { stageShot } from './shots.js';
import { startPose, TRACK } from './track.js';

const params = new URLSearchParams(window.location.search);
const SEED = Number(params.get('seed') ?? 1) || 1;
const AUTOPILOT = params.get('auto') === '1';
const SHOT = params.get('shot');

function readBestLap() {
  try {
    const raw = window.localStorage.getItem(BEST_KEY);
    return raw === null ? null : Number(raw);
  } catch {
    return null;
  }
}

function saveBestLap(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // A private window or a blocked store: the lap is simply not kept.
  }
}

/** The grid: two columns, staggered, behind the start line. */
function gridPose(index) {
  const row = Math.floor(index / 2);
  const col = index % 2;
  return startPose(60 + row * 85, col === 0 ? -45 : 45);
}

function buildCars() {
  return CARS.map((def, i) => makeCar(def, gridPose(i), i));
}

const game = {
  race: null,
  fx: makeFx(),
  bestLap: readBestLap(),
  rng: makeRng(SEED),
  paused: false,
  // Staging a screenshot drives the player with the AI, so the frame shows
  // a real race instead of a parked car.
  autoDrive: false,
};

game.resetRace = function resetRace() {
  const cars = buildCars();
  game.race = makeRace(cars);
  game.fx = makeFx();
  game.rng = makeRng(SEED);
  game.race.phase = PHASE.TITLE;
};

game.beginRace = function beginRace() {
  startCountdown(game.race);
};

/**
 * One fixed step of the world. `forceHandbrake` holds the player's
 * handbrake on (the drift screenshot stages it); null leaves the driver
 * in charge. The AI cars always drive themselves.
 */
game.stepWorld = function stepWorld(dt, forceHandbrake) {
  const race = game.race;
  if (race.phase === PHASE.COUNTDOWN) {
    stepCountdown(race, dt);
    return;
  }
  if (race.phase !== PHASE.RACING && race.phase !== PHASE.FINISHED) return;

  const player = race.cars[0];
  const racing = race.phase === PHASE.RACING;

  for (let i = 0; i < race.cars.length; i += 1) {
    const car = race.cars[i];
    let drive;
    if (i === 0) {
      drive = AUTOPILOT || game.autoDrive ? driveAI(car, null, game.rng) : driveFromInput(input);
      if (forceHandbrake) {
        drive = { ...drive, handbrake: true };
      }
    } else {
      drive = driveAI(car, player.unwrapped, game.rng);
    }
    if (!racing) drive = { steer: 0, throttle: 0, brake: true, handbrake: false };
    const prevX = car.x;
    const prevY = car.y;
    stepCar(car, drive, dt, PLAYER_TUNE);
    trackCar(car, race.clock, LAPS);

    // Smoke and skid marks while the tail is out — or while the handbrake
    // is held at speed, even before the slide reads as a drift.
    const sliding = car.drifting || (car.handbrake && car.speed > 200);
    if (sliding) {
      const bx = car.x - Math.cos(car.angle) * (CAR_SIZE.length / 2);
      const by = car.y - Math.sin(car.angle) * (CAR_SIZE.length / 2);
      addSmoke(game.fx, bx, by, car.vx, car.vy);
      addSkid(game.fx, prevX, prevY, car.x, car.y);
    }
    if (car.offTrack && car.speed > 320 && game.rng() < 0.3) {
      addSparks(game.fx, car.x, car.y, -Math.cos(car.angle), -Math.sin(car.angle));
    }
    // Speed lines past the player at pace.
    if (i === 0 && car.speed > 400 && game.rng() < 0.35) {
      const a = car.angle + (game.rng() - 0.5) * 2.4;
      const d = 320 + game.rng() * 260;
      addSpeedLine(game.fx, car.x + Math.cos(a) * d, car.y + Math.sin(a) * d, car.angle, car.speed);
    }
  }

  for (let i = 0; i < race.cars.length; i += 1) {
    for (let j = i + 1; j < race.cars.length; j += 1) {
      separateCars(race.cars[i], race.cars[j]);
    }
  }

  stepFx(game.fx, dt);
  if (racing) {
    stepRace(race, dt);
    const best = player.bestLap;
    if (best !== null && (game.bestLap === null || best < game.bestLap)) {
      game.bestLap = best;
      saveBestLap(best);
    }
  }
};

const input = makeInput();
bindInput(input, (code) => {
  if (code === 'Enter') {
    if (game.race.phase === PHASE.TITLE) game.beginRace();
    else if (game.race.phase === PHASE.FINISHED) game.resetRace();
  } else if (code === 'KeyR' && game.race.phase === PHASE.RACING) {
    const player = game.race.cars[0];
    const pose = startPoseFromSample(player);
    player.x = pose.x;
    player.y = pose.y;
    player.angle = pose.angle;
    player.vx = 0;
    player.vy = 0;
    player.speed = 0;
  } else if (code === 'KeyP') {
    game.paused = !game.paused;
  }
});

/** Put the player back on the centreline at its current sample. */
function startPoseFromSample(player) {
  const s = TRACK.samples[((player.sample % TRACK.count) + TRACK.count) % TRACK.count];
  return { x: s.x, y: s.y, angle: Math.atan2(s.ty, s.tx) };
}

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = VIEW.width;
canvas.height = VIEW.height;

const status = document.getElementById('status');
let lastStatus = '';

function announce() {
  const race = game.race;
  const player = race.cars[0];
  const text =
    race.phase === PHASE.TITLE
      ? 'Slipstream GP. Press Enter to start.'
      : race.phase === PHASE.FINISHED
        ? 'Race over. Press Enter to race again.'
        : `Lap ${player.lap} of ${LAPS}. Speed ${Math.round(Math.abs(player.speed) * 0.55)} kilometres per hour.`;
  if (text !== lastStatus) {
    status.textContent = text;
    lastStatus = text;
  }
}

game.resetRace();

if (SHOT) {
  // A staged screenshot: run the race forward, then hold the frame.
  stageShot(SHOT, game);
  draw(ctx, game);
  announce();
  document.title = `Slipstream GP — shot ${SHOT}`;
} else {
  // The live game: fixed steps, as many as the frame owes, then draw.
  let last = performance.now();
  let debt = 0;
  function frame(now) {
    requestAnimationFrame(frame);
    const elapsed = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (!game.paused) {
      debt += elapsed;
      let steps = 0;
      while (debt >= STEP && steps < 5) {
        game.stepWorld(STEP, null);
        debt -= STEP;
        steps += 1;
      }
      if (steps === 5) debt = 0;
    }
    draw(ctx, game);
    announce();
    clearPressed(input);
  }
  requestAnimationFrame(frame);
}

export { game };
