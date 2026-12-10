import { events } from './events';

/** Named actions. Gameplay reads actions, never raw keys. */
export type Action =
  | 'moveForward'
  | 'moveBack'
  | 'moveLeft'
  | 'moveRight'
  | 'jump'
  | 'crouch'
  | 'descend'
  | 'sprint'
  | 'interact'
  | 'inventory'
  | 'toggleCamera'
  | 'primary'
  | 'secondary'
  | 'pause'
  | 'flyToggle'
  | 'debugLog'
  | 'debugCrate'
  | 'debugTool'
  | 'build'
  | 'rotate'
  | 'variant'
  | 'slot1'
  | 'slot2'
  | 'slot3'
  | 'slot4'
  | 'slot5'
  | 'slot6'
  | 'debugKit'
  | 'debugToggle';

/** Binding codes: KeyboardEvent.code, or 'Mouse0'/'Mouse1'/'Mouse2'. */
export type Bindings = Record<Action, string[]>;

export const DEFAULT_BINDINGS: Readonly<Bindings> = {
  moveForward: ['KeyW', 'ArrowUp'],
  moveBack: ['KeyS', 'ArrowDown'],
  moveLeft: ['KeyA', 'ArrowLeft'],
  moveRight: ['KeyD', 'ArrowRight'],
  jump: ['Space', 'TouchJump'],
  // Not Ctrl: Ctrl+W closes the browser tab while moving forward.
  crouch: ['KeyC'],
  descend: ['KeyQ', 'KeyC', 'TouchDive'],
  sprint: ['ShiftLeft', 'TouchSprint'],
  interact: ['KeyE', 'TouchUse'],
  inventory: ['Tab', 'KeyI', 'TouchPack'],
  toggleCamera: ['F5', 'TouchCam'],
  primary: ['Mouse0', 'TouchDig'],
  secondary: ['Mouse2', 'TouchFill'],
  pause: ['Escape', 'KeyP', 'TouchMenu'],
  flyToggle: ['KeyV'],
  debugLog: ['KeyG'],
  debugCrate: ['KeyH'],
  debugTool: ['KeyT'],
  build: ['KeyB', 'TouchBuild'],
  rotate: ['KeyR', 'TouchTurn'],
  variant: ['KeyF', 'TouchType'],
  slot1: ['Digit1'],
  slot2: ['Digit2'],
  slot3: ['Digit3'],
  slot4: ['Digit4'],
  slot5: ['Digit5'],
  slot6: ['Digit6'],
  debugKit: ['KeyK'],
  debugToggle: ['Backquote'],
};

/**
 * Pure input state machine (no DOM) so it can be unit-tested.
 * Call press/release from events, endFrame() once per rendered frame.
 */
export class InputState {
  private down = new Set<string>();
  private pressedThisFrame = new Set<string>();
  private releasedThisFrame = new Set<string>();
  mouseDX = 0;
  mouseDY = 0;
  wheel = 0;
  /** Analogue move stick from touch controls, each axis -1..1 (x = right, y = forward). */
  stickX = 0;
  stickY = 0;
  /** True while touch controls are driving the camera (no pointer lock on phones). */
  touchLook = false;
  /** Set by the touch controls when Jump is tapped twice quickly; the game clears it. */
  jumpDoubleTap = false;
  /** A quick tap on the world (screen pixels), set by the touch controls; the game clears it. */
  tap: { x: number; y: number } | null = null;

  constructor(public bindings: Bindings = structuredClone(DEFAULT_BINDINGS)) {}

  press(code: string): void {
    if (!this.down.has(code)) this.pressedThisFrame.add(code);
    this.down.add(code);
  }
  release(code: string): void {
    if (this.down.delete(code)) this.releasedThisFrame.add(code);
  }
  releaseAll(): void {
    for (const c of this.down) this.releasedThisFrame.add(c);
    this.down.clear();
  }
  addMouse(dx: number, dy: number): void {
    this.mouseDX += dx;
    this.mouseDY += dy;
  }

  isDown(a: Action): boolean {
    return this.bindings[a].some((c) => this.down.has(c));
  }
  pressed(a: Action): boolean {
    return this.bindings[a].some((c) => this.pressedThisFrame.has(c));
  }
  released(a: Action): boolean {
    return this.bindings[a].some((c) => this.releasedThisFrame.has(c));
  }
  /** -1..1 axis from two actions. */
  axis(neg: Action, pos: Action): number {
    return (this.isDown(pos) ? 1 : 0) - (this.isDown(neg) ? 1 : 0);
  }
  /** Forward/right movement, keys plus the touch stick, each clamped to -1..1. */
  moveForward(): number {
    return Math.max(-1, Math.min(1, this.axis('moveBack', 'moveForward') + this.stickY));
  }
  moveRight(): number {
    return Math.max(-1, Math.min(1, this.axis('moveLeft', 'moveRight') + this.stickX));
  }
  /** May the camera turn? Mouse needs pointer lock; touch always can. */
  get lookActive(): boolean {
    return this.touchLook;
  }
  rebind(a: Action, codes: string[]): void {
    this.bindings[a] = [...codes];
  }
  endFrame(): void {
    this.pressedThisFrame.clear();
    this.releasedThisFrame.clear();
    this.mouseDX = 0;
    this.mouseDY = 0;
    this.wheel = 0;
  }
}

/** Keys whose browser default we block while playing. */
const BLOCK_DEFAULT = new Set([
  'Tab',
  'F5',
  'Space',
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
]);

/** DOM-attached input manager with pointer lock. */
export class Input extends InputState {
  locked = false;
  override get lookActive(): boolean {
    return this.locked || this.touchLook;
  }
  private disposers: (() => void)[] = [];

  constructor(private readonly target: HTMLElement) {
    super();
  }

  attach(): void {
    const on = <K extends keyof WindowEventMap>(
      t: Window | Document | HTMLElement,
      type: K,
      fn: (e: WindowEventMap[K]) => void,
      opts?: AddEventListenerOptions,
    ) => {
      t.addEventListener(type, fn as EventListener, opts);
      this.disposers.push(() => t.removeEventListener(type, fn as EventListener, opts));
    };
    on(window, 'keydown', (e) => {
      if (isTypingTarget(e.target)) return;
      if (BLOCK_DEFAULT.has(e.code)) e.preventDefault();
      this.press(e.code);
    });
    on(window, 'keyup', (e) => this.release(e.code));
    on(window, 'blur', () => this.releaseAll());
    on(this.target, 'mousedown', (e) => {
      this.press(`Mouse${e.button}`);
      if (!this.locked) void this.requestLock();
    });
    on(window, 'mouseup', (e) => this.release(`Mouse${e.button}`));
    on(this.target, 'contextmenu', (e) => e.preventDefault());
    on(window, 'mousemove', (e) => {
      if (this.locked) this.addMouse(e.movementX, e.movementY);
    });
    on(this.target, 'wheel', (e) => (this.wheel += Math.sign(e.deltaY)), { passive: true });
    const onLock = () => {
      this.locked = document.pointerLockElement === this.target;
      if (!this.locked) this.releaseAll();
      events.emit('pointerlock:changed', { locked: this.locked });
    };
    document.addEventListener('pointerlockchange', onLock);
    this.disposers.push(() => document.removeEventListener('pointerlockchange', onLock));
  }

  async requestLock(): Promise<void> {
    try {
      await this.target.requestPointerLock();
    } catch {
      // user gesture missing or unsupported; ignore
    }
  }

  detach(): void {
    for (const d of this.disposers) d();
    this.disposers = [];
    if (this.locked) document.exitPointerLock();
  }
}

function isTypingTarget(t: EventTarget | null): boolean {
  return t instanceof HTMLInputElement || t instanceof HTMLTextAreaElement;
}
