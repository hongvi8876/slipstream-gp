// Slipstream GP — every tuning number and colour in one place.
// The world is a fixed 2600x1800 area; the renderer follows the player,
// so no rule below depends on the screen size.

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** Laps in a race. */
export const LAPS = 3;

/** How many cars race, player included. */
export const CAR_COUNT = 5;

/** Track width in world units (asphalt edge to asphalt edge). */
export const TRACK_WIDTH = 170;

/** Player car: acceleration, braking, top speed, handling. Speeds are world units per second. */
export const PLAYER_TUNE = {
  accel: 430,
  brake: 760,
  reverse: 190,
  topSpeed: 540,
  steer: 2.55,
  grip: 6.5,
  driftGrip: 1.5,
  offTrackGrip: 3.4,
};

/** The field's cars: name, colour, body shape, skill (1.0 is the player's pace). */
export const CARS = [
  { name: 'COMET', color: '#22d3ee', dark: '#0e7490', shape: 'wedge', skill: 1.0, player: true },
  { name: 'VORTEX', color: '#f472b6', dark: '#9d174d', shape: 'openwheel', skill: 0.985, player: false },
  { name: 'BOULDER', color: '#fbbf24', dark: '#92400e', shape: 'boxy', skill: 0.965, player: false },
  { name: 'PIP', color: '#a3e635', dark: '#3f6212', shape: 'bubble', skill: 0.945, player: false },
  { name: 'GHOST', color: '#a78bfa', dark: '#5b21b6', shape: 'gt', skill: 0.925, player: false },
];

/** Rubber-banding: how much an AI car's pace bends toward the player, per unit of track gap. */
export const RUBBER_BAND = { behindBoost: 0.00012, aheadCut: 0.0001, maxBoost: 0.1, maxCut: 0.08 };

/** Countdown: seconds per light, then GO. */
export const COUNTDOWN = { lightSeconds: 0.8, lights: 3 };

export const PALETTE = {
  backdrop: '#16241a',
  grass: '#2f7d3d',
  grassDark: '#276b33',
  sand: '#c2a878',
  asphalt: '#3a3f47',
  asphaltDark: '#31363e',
  kerbRed: '#e5484d',
  kerbWhite: '#f5f2ea',
  edge: '#e8e4d8',
  line: '#f5f2ea',
  panel: '#10151c',
  panelEdge: '#2c3644',
  text: '#f4f6f8',
  muted: '#9aa7b4',
  gold: '#ffd166',
  smoke: '#cfd6dd',
  speedLine: '#ffffff',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best lap is kept between visits (this browser only). */
export const BEST_KEY = 'slipstream-gp.best-lap';
