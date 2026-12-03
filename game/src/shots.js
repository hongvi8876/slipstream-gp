// The screenshot scenes behind ?shot=start|play|drift|end. Each one plays
// the real rules forward from a fresh grid for a fixed number of steps,
// steered by the same AI that drives the other cars, so the frame is what
// a real race looks like and the same seed always gives the same frame.

import { STEP } from './config.js';
import { driveAI } from './ai.js';
import { PHASE } from './race.js';
import { hairpinIndex, TRACK } from './track.js';

/** Seconds of racing the play scene runs before the frame is taken. */
const PLAY_SECONDS = 26;
/** How long a finished race may take to stage, in seconds. */
const END_LIMIT_SECONDS = 300;

/**
 * Run the world forward `seconds` with every car AI-driven (the player
 * included), one fixed step at a time. Returns the seconds actually run.
 */
function simulate(game, seconds, handbrakeAtEnd) {
  const steps = Math.round(seconds / STEP);
  let run = 0;
  for (let i = 0; i < steps; i += 1) {
    const handbrake = handbrakeAtEnd !== null && i >= steps - Math.round(handbrakeAtEnd / STEP);
    game.stepWorld(STEP, handbrake);
    run += STEP;
    if (game.race.phase === PHASE.FINISHED) break;
  }
  return run;
}

/**
 * Set the game to the named scene (start, play, drift or end; any other
 * name is start) and return the phase to draw.
 */
export function stageShot(name, game) {
  game.resetRace();
  // The player drives itself while a shot is staged: the frame must show a
  // race, not a car parked on the grid while the field drives away.
  game.autoDrive = true;
  if (name === 'play') {
    game.beginRace();
    simulate(game, PLAY_SECONDS, null);
    return PHASE.RACING;
  }
  if (name === 'drift') {
    game.beginRace();
    // Drive until the player is closing on the hairpin, then hold the
    // handbrake through it: the tail steps out, smoke and skid marks show.
    const hairpin = hairpinIndex();
    let waited = 0;
    while (waited < 40) {
      const ahead = (hairpin - game.race.cars[0].sample + TRACK.count) % TRACK.count;
      if (ahead < 130) break;
      simulate(game, 0.5, null);
      waited += 0.5;
      if (game.race.phase === PHASE.FINISHED) break;
    }
    simulate(game, 1.4, 1.4);
    return PHASE.RACING;
  }
  if (name === 'end') {
    game.beginRace();
    simulate(game, END_LIMIT_SECONDS, null);
    return game.race.phase === PHASE.FINISHED ? PHASE.FINISHED : PHASE.RACING;
  }
  // Start: the grid, the title over it, the lights about to go out.
  game.race.phase = PHASE.TITLE;
  return PHASE.TITLE;
}
