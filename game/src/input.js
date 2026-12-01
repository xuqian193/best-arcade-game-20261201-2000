// Starforge Salvage — keyboard + mouse state. main.js polls this each
// frame; the sim only ever sees the plain input object it builds.
export function createInput(canvas) {
  const keys = new Set();
  const input = {
    keys,
    mouseX: 640,
    mouseY: 360,
    mouseDown: false, // left button: fire
    rightDown: false, // right button: tractor
    // Edge-triggered presses, consumed by main.js each frame.
    pressed: new Set(),
  };

  function code(e) {
    return e.code;
  }

  window.addEventListener('keydown', (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
      e.preventDefault();
    }
    if (!e.repeat) input.pressed.add(e.code);
    keys.add(e.code);
  });
  window.addEventListener('keyup', (e) => keys.delete(e.code));
  window.addEventListener('blur', () => {
    keys.clear();
    input.mouseDown = false;
    input.rightDown = false;
  });

  canvas.addEventListener('mousemove', (e) => {
    const r = canvas.getBoundingClientRect();
    input.mouseX = ((e.clientX - r.left) / r.width) * canvas.width;
    input.mouseY = ((e.clientY - r.top) / r.height) * canvas.height;
  });
  canvas.addEventListener('mousedown', (e) => {
    if (e.button === 0) {
      input.mouseDown = true;
      // Edge-triggered latch: a click faster than one frame still
      // registers (level-triggered mouseDown alone can miss it).
      input.pressed.add('MouseLeft');
    }
    if (e.button === 2) input.rightDown = true;
  });
  window.addEventListener('mouseup', (e) => {
    if (e.button === 0) input.mouseDown = false;
    if (e.button === 2) input.rightDown = false;
  });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  return input;
}

// Build the plain input object the sim consumes for one frame.
export function readSimInput(input) {
  let mx = 0;
  let my = 0;
  const k = input.keys;
  if (k.has('KeyA') || k.has('ArrowLeft')) mx -= 1;
  if (k.has('KeyD') || k.has('ArrowRight')) mx += 1;
  if (k.has('KeyW') || k.has('ArrowUp')) my -= 1;
  if (k.has('KeyS') || k.has('ArrowDown')) my += 1;
  const len = Math.hypot(mx, my) || 1;
  return {
    moveX: mx / len,
    moveY: my / len,
    thrusting: mx !== 0 || my !== 0,
    aimX: input.mouseX,
    aimY: input.mouseY,
    firing: input.mouseDown || k.has('Space'),
    tractor: input.rightDown || k.has('KeyE'),
  };
}

export function wasPressed(input, ...codes) {
  for (const c of codes) if (input.pressed.has(c)) return true;
  return false;
}

export function clearPressed(input) {
  input.pressed.clear();
}
