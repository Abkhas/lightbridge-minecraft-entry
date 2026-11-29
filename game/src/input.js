// Keyboard and mouse for one desktop player: WASD, space, sprint, the hotbar
// digits, R to turn what you are placing, and clicks to mine and to build.

const MOVE_KEYS = {
  KeyW: 'forward',
  ArrowUp: 'forward',
  KeyS: 'back',
  ArrowDown: 'back',
  KeyA: 'left',
  ArrowLeft: 'left',
  KeyD: 'right',
  ArrowRight: 'right',
  Space: 'jump',
  ShiftLeft: 'sprint',
  ShiftRight: 'sprint',
};

export class Input {
  constructor(canvas, handlers = {}) {
    this.handlers = handlers;
    this.keys = new Set();
    this.mouseDX = 0;
    this.mouseDY = 0;
    this.locked = false;
    this.enabled = false;
    this.pointer = { x: -1, y: -1 };

    window.addEventListener('keydown', (event) => {
      if (event.repeat) return;
      if (this.handlers.onKey) this.handlers.onKey(event.code);
      if (MOVE_KEYS[event.code]) {
        this.keys.add(event.code);
        if (event.code === 'Space') event.preventDefault();
      }
      if (event.code === 'Space' || event.code.startsWith('Arrow')) event.preventDefault();
    });
    window.addEventListener('keyup', (event) => this.keys.delete(event.code));
    window.addEventListener('blur', () => this.keys.clear());

    canvas.addEventListener('mousedown', (event) => {
      if (!this.enabled) return;
      this.pointer = { x: event.clientX, y: event.clientY };
      if (!this.locked && event.button === 0) {
        if (canvas.requestPointerLock) canvas.requestPointerLock();
      }
      if (this.handlers.onMouse) this.handlers.onMouse(event.button === 2 ? 'right' : 'left');
    });
    canvas.addEventListener('contextmenu', (event) => event.preventDefault());
    window.addEventListener('mousemove', (event) => {
      if (!this.locked) return;
      this.mouseDX += event.movementX || 0;
      this.mouseDY += event.movementY || 0;
    });
    document.addEventListener('pointerlockchange', () => {
      this.locked = document.pointerLockElement === canvas;
    });
    window.addEventListener('wheel', (event) => {
      if (!this.enabled) return;
      if (this.handlers.onWheel) this.handlers.onWheel(Math.sign(event.deltaY));
    }, { passive: true });
  }

  get controls() {
    return {
      forward: this.keys.has('KeyW') || this.keys.has('ArrowUp'),
      back: this.keys.has('KeyS') || this.keys.has('ArrowDown'),
      left: this.keys.has('KeyA') || this.keys.has('ArrowLeft'),
      right: this.keys.has('KeyD') || this.keys.has('ArrowRight'),
      jump: this.keys.has('Space'),
      sprint: this.keys.has('ShiftLeft') || this.keys.has('ShiftRight'),
    };
  }

  /** Consume the frame's mouse movement. */
  takeLook() {
    const dx = this.mouseDX, dy = this.mouseDY;
    this.mouseDX = 0;
    this.mouseDY = 0;
    return [dx, dy];
  }
}
