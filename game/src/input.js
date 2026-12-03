// Keyboard (and the on-screen tap targets the page adds): one place that
// turns keys into a drive intent — steer, throttle, brake, handbrake —
// plus the one-shot keys the race listens for (start, reset, pause).

/** Keys that steer, per the usual racing layout. */
const STEER_LEFT = ['ArrowLeft', 'KeyA'];
const STEER_RIGHT = ['ArrowRight', 'KeyD'];
const THROTTLE = ['ArrowUp', 'KeyW'];
const BRAKE = ['ArrowDown', 'KeyS'];
const HANDBRAKE = ['Space'];

export function makeInput() {
  return {
    keys: new Set(),
    pressed: new Set(),
    steer: 0,
    throttle: 0,
    brake: false,
    handbrake: false,
  };
}

/** Attach the listeners; call once at boot. */
export function bindInput(input, onAction) {
  window.addEventListener('keydown', (event) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) {
      event.preventDefault();
    }
    if (!event.repeat) {
      input.pressed.add(event.code);
      onAction(event.code);
    }
    input.keys.add(event.code);
    refresh(input);
  });
  window.addEventListener('keyup', (event) => {
    input.keys.delete(event.code);
    refresh(input);
  });
  window.addEventListener('blur', () => {
    input.keys.clear();
    refresh(input);
  });
}

function refresh(input) {
  const k = input.keys;
  const left = STEER_LEFT.some((code) => k.has(code)) ? 1 : 0;
  const right = STEER_RIGHT.some((code) => k.has(code)) ? 1 : 0;
  input.steer = right - left;
  input.throttle = THROTTLE.some((code) => k.has(code)) ? 1 : 0;
  input.brake = BRAKE.some((code) => k.has(code));
  input.handbrake = HANDBRAKE.some((code) => k.has(code));
}

/** The drive intent for this step, in the shape stepCar takes. */
export function driveFromInput(input) {
  return {
    steer: input.steer,
    throttle: input.throttle,
    brake: input.brake,
    handbrake: input.handbrake,
  };
}

/** True once for a key pressed since the last frame; the game clears it. */
export function wasPressed(input, code) {
  return input.pressed.has(code);
}

/** Clear the one-shot presses at the end of each frame. */
export function clearPressed(input) {
  input.pressed.clear();
}
