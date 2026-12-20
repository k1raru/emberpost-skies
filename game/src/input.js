// Keyboard and mouse, folded into one pilot-intent object the flight model reads.
// Arrows / A,D bank and pitch (pull Down to climb, like a stick), W/S throttle,
// mouse position steers gently when it moves, C swaps chase/cockpit, P pauses.

export function makeInput(canvas) {
  const keys = new Set();
  const input = {
    bank: 0, pitch: 0, throttleDelta: 0,
    pressed: new Set(), mouseSteer: 0, mousePitch: 0, mouseSeen: 0,
  };
  addEventListener("keydown", (e) => {
    if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(e.code)) e.preventDefault();
    if (!e.repeat) input.pressed.add(e.code);
    keys.add(e.code);
  });
  addEventListener("keyup", (e) => keys.delete(e.code));
  addEventListener("blur", () => keys.clear());
  canvas.addEventListener("pointermove", (e) => {
    input.mouseSteer = (e.clientX / innerWidth - 0.5) * 2;
    input.mousePitch = (e.clientY / innerHeight - 0.5) * 2;
    input.mouseSeen = performance.now();
  });
  canvas.addEventListener("pointerdown", () => input.pressed.add("Pointer"));
  input.poll = () => {
    const left = keys.has("ArrowLeft") || keys.has("KeyA");
    const right = keys.has("ArrowRight") || keys.has("KeyD");
    const pull = keys.has("ArrowDown");   // stick back: nose up
    const push = keys.has("ArrowUp");     // stick forward: nose down
    input.bank = (right ? 1 : 0) - (left ? 1 : 0);
    input.pitch = (pull ? 1 : 0) - (push ? 1 : 0);
    if (!left && !right && performance.now() - input.mouseSeen < 4000) {
      input.bank = Math.abs(input.mouseSteer) > 0.12 ? input.mouseSteer : 0;
    }
    if (!pull && !push && performance.now() - input.mouseSeen < 4000) {
      input.pitch = Math.abs(input.mousePitch) > 0.15 ? -input.mousePitch : 0;
    }
    input.throttleDelta =
      (keys.has("KeyW") || keys.has("ShiftLeft") ? 1 : 0) -
      (keys.has("KeyS") || keys.has("ControlLeft") ? 1 : 0);
    const pressed = new Set(input.pressed);
    input.pressed.clear();
    return pressed;
  };
  return input;
}
