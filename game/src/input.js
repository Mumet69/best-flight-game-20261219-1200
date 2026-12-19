// Keyboard and mouse controls. Keys are tracked, one-shot actions are queued.

export function createInput(canvas, onAction) {
  const held = new Set();
  const state = {
    mouseBank: 0,
    mousePitch: 0,
    mouseSeen: false,
    pointerX: 0.5,
    pointerY: 0.5,
  };

  const oneShot = new Map([
    ["Space", "drop-cargo"],
    ["KeyG", "toggle-gear"],
    ["KeyF", "cycle-flaps"],
    ["KeyC", "toggle-camera"],
    ["KeyP", "pause"],
    ["KeyR", "restart"],
    ["KeyM", "mute"],
    ["Enter", "confirm"],
    ["Digit1", "route-0"],
    ["Digit2", "route-1"],
    ["Digit3", "route-2"],
    ["Digit4", "route-3"],
    ["Escape", "menu"],
  ]);

  window.addEventListener("keydown", (event) => {
    if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(event.code)) {
      event.preventDefault();
    }
    if (!event.repeat && oneShot.has(event.code)) onAction(oneShot.get(event.code));
    held.add(event.code);
  });
  window.addEventListener("keyup", (event) => held.delete(event.code));
  window.addEventListener("blur", () => held.clear());

  canvas.addEventListener("pointermove", (event) => {
    const rect = canvas.getBoundingClientRect();
    state.pointerX = (event.clientX - rect.left) / rect.width;
    state.pointerY = (event.clientY - rect.top) / rect.height;
    state.mouseSeen = true;
  });
  canvas.addEventListener("pointerdown", (event) => {
    const rect = canvas.getBoundingClientRect();
    onAction("click", {
      x: (event.clientX - rect.left) / rect.width,
      y: (event.clientY - rect.top) / rect.height,
    });
  });

  function readControls() {
    const bank =
      (held.has("KeyD") || held.has("ArrowRight") ? 1 : 0) -
      (held.has("KeyA") || held.has("ArrowLeft") ? 1 : 0);
    const pitch =
      (held.has("ArrowUp") ? 1 : 0) - (held.has("ArrowDown") ? 1 : 0);
    const mouseBank = state.mouseSeen ? clampDeadZone((state.pointerX - 0.5) * 1.7) : 0;
    const mousePitch = state.mouseSeen ? clampDeadZone((0.46 - state.pointerY) * 1.5) : 0;
    return {
      bank,
      pitch,
      mouseBank,
      mousePitch,
      throttleUp: held.has("KeyW"),
      throttleDown: held.has("KeyS"),
      boost: held.has("ShiftLeft") || held.has("ShiftRight"),
    };
  }

  return { readControls, state };
}

function clampDeadZone(value) {
  if (Math.abs(value) < 0.08) return 0;
  return Math.min(1, Math.max(-1, value));
}
