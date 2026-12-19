// input.js — keyboard and mouse for the little plane. Keys are tracked as a
// held-set so chords (bank + climb + boost) just work; the mouse steers by
// offset from screen centre while the button is held, and clicks are queued
// for the menus. Every press also wakes the audio engine, which browsers
// only allow after a real gesture.

export function createInput(canvas, onFirstGesture) {
  const input = {
    held: new Set(),
    pressed: new Set(),
    mouse: { x: 0, y: 0, down: false, inside: false },
    clicks: [],
    gestureDone: false,
  };

  const wake = () => {
    if (!input.gestureDone) {
      input.gestureDone = true;
      onFirstGesture();
    }
  };

  const GAME_KEYS = new Set([
    "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space",
    "KeyW", "KeyA", "KeyS", "KeyD", "ShiftLeft", "ShiftRight",
    "ControlLeft", "ControlRight", "KeyP", "KeyM", "KeyR", "KeyC", "KeyH",
    "Enter", "Digit1", "Digit2", "Digit3", "Escape",
  ]);

  window.addEventListener("keydown", (event) => {
    if (GAME_KEYS.has(event.code)) event.preventDefault();
    wake();
    if (!event.repeat) {
      input.held.add(event.code);
      input.pressed.add(event.code);
    }
  });
  window.addEventListener("keyup", (event) => {
    input.held.delete(event.code);
  });
  window.addEventListener("blur", () => {
    input.held.clear();
    input.mouse.down = false;
  });

  const toCanvas = (event) => {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * canvas.width,
      y: ((event.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  canvas.addEventListener("pointermove", (event) => {
    const p = toCanvas(event);
    input.mouse.x = p.x;
    input.mouse.y = p.y;
    input.mouse.inside = true;
  });
  canvas.addEventListener("pointerdown", (event) => {
    wake();
    const p = toCanvas(event);
    input.mouse.x = p.x;
    input.mouse.y = p.y;
    input.mouse.down = true;
    input.clicks.push({ x: p.x, y: p.y });
  });
  window.addEventListener("pointerup", () => {
    input.mouse.down = false;
  });
  canvas.addEventListener("pointerleave", () => {
    input.mouse.inside = false;
  });

  return input;
}

export function wasPressed(input, code) {
  return input.pressed.has(code);
}

export function endInputFrame(input) {
  input.pressed.clear();
  input.clicks.length = 0;
}

// Translate the held keys (and mouse drag) into flight intentions:
// roll -1..1 (left..right), pitch -1..1 (descend..climb), throttleDelta.
export function readFlightControls(input, canvasWidth, canvasHeight) {
  const held = input.held;
  let roll = 0;
  let pitch = 0;
  if (held.has("ArrowLeft") || held.has("KeyA")) roll -= 1;
  if (held.has("ArrowRight") || held.has("KeyD")) roll += 1;
  if (held.has("ArrowUp") || held.has("KeyW")) pitch += 1;
  if (held.has("ArrowDown") || held.has("KeyS")) pitch -= 1;

  // Mouse steering: hold the button and lean away from centre to bank,
  // push up to climb, pull down to descend — like a yoke.
  if (input.mouse.down && input.mouse.inside) {
    const mx = (input.mouse.x / canvasWidth - 0.5) * 2;
    const my = (input.mouse.y / canvasHeight - 0.46) * 2;
    if (Math.abs(mx) > 0.08) roll += mx * 1.15;
    if (Math.abs(my) > 0.08) pitch += -my * 0.95;
  }

  let throttleDelta = 0;
  if (held.has("ShiftLeft") || held.has("ShiftRight")) throttleDelta += 0.55;
  if (held.has("ControlLeft") || held.has("ControlRight")) throttleDelta -= 0.55;

  return {
    roll: Math.max(-1, Math.min(1, roll)),
    pitch: Math.max(-1, Math.min(1, pitch)),
    throttleDelta,
    boost: held.has("Space"),
  };
}

export const CONTROL_LINES = [
  "A/D or ←/→ bank · W/S or ↑/↓ climb & descend",
  "Shift / Ctrl throttle · Space boost · hold mouse to steer",
  "C camera · P pause · M mute · R restart route",
];
