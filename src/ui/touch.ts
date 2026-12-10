import type { InputState } from '../core/input';
import { isTap, stickSprints } from '../gameplay/useTarget';

/** Pixels of stick travel for full speed. */
const STICK_RANGE = 56;
/** Look speed: touch pixels are worth this many mouse pixels. */
const LOOK_GAIN = 2.2;

/** Should touch controls be shown on this device? */
export function isTouchDevice(): boolean {
  return (
    typeof matchMedia === 'function' &&
    matchMedia('(pointer: coarse)').matches &&
    navigator.maxTouchPoints > 0
  );
}

/**
 * On-screen controls for phones (user, M3): left half = move stick (appears where you touch),
 * right half = drag to look, plus buttons. They feed the same InputState as the keyboard, so
 * gameplay code does not know the difference.
 */
export class TouchControls {
  readonly el = document.createElement('div');
  private readonly stick = document.createElement('div');
  private readonly knob = document.createElement('div');
  private stickId = -1;
  private stickX0 = 0;
  private stickY0 = 0;
  private lookId = -1;
  private lookX = 0;
  private lookY = 0;
  private lookX0 = 0;
  private lookY0 = 0;
  private lookT0 = 0;
  private sprint = false;
  private lastJump = -1e9;

  constructor(private readonly input: InputState) {
    input.touchLook = true;
    this.el.className = 'eden-touch';
    this.stick.className = 'eden-stick eden-hidden';
    this.knob.className = 'eden-knob';
    this.stick.append(this.knob);
    this.el.append(this.stick);

    const pad = this.el;
    pad.addEventListener('pointerdown', (e) => this.down(e));
    pad.addEventListener('pointermove', (e) => this.move(e));
    pad.addEventListener('pointerup', (e) => this.up(e));
    pad.addEventListener('pointercancel', (e) => this.up(e));
    pad.addEventListener('contextmenu', (e) => e.preventDefault());

    const right = document.createElement('div');
    right.className = 'eden-touch-buttons';
    right.append(
      this.hold('Fill', 'TouchFill', 'eden-tb-fill'),
      this.hold('Dig', 'TouchDig', 'eden-tb-dig'),
      this.hold('Jump', 'TouchJump', 'eden-tb-jump'),
      this.hold('Dive', 'TouchDive', 'eden-tb-dive'),
    );
    const top = document.createElement('div');
    top.className = 'eden-touch-top';
    top.append(
      this.hold('Turn', 'TouchTurn', 'eden-tb-small eden-tb-build'),
      this.hold('Type', 'TouchType', 'eden-tb-small eden-tb-build'),
      this.hold('Menu', 'TouchMenu', 'eden-tb-small'),
      this.hold('Pack', 'TouchPack', 'eden-tb-small'),
      this.hold('Build', 'TouchBuild', 'eden-tb-small'),
    );
    this.el.append(right, top);
  }

  private button(label: string, cls: string): HTMLButtonElement {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `eden-tb ${cls}`;
    b.textContent = label;
    return b;
  }

  /** A button that is "down" for as long as a finger is on it. */
  private hold(label: string, code: string, cls: string): HTMLButtonElement {
    const b = this.button(label, cls);
    const release = (e: PointerEvent) => {
      e.stopPropagation();
      b.classList.remove('eden-tb-on');
      this.input.release(code);
    };
    b.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      e.preventDefault();
      try {
        b.setPointerCapture(e.pointerId);
      } catch {
        // the pointer is already gone (very quick tap): nothing to capture
      }
      b.classList.add('eden-tb-on');
      this.input.press(code);
      if (code === 'TouchJump') {
        // Timed from the touch events themselves, so it works at any frame rate.
        if (e.timeStamp - this.lastJump < 450) this.input.jumpDoubleTap = true;
        this.lastJump = this.input.jumpDoubleTap ? -1e9 : e.timeStamp;
      }
    });
    b.addEventListener('pointerup', release);
    b.addEventListener('pointercancel', release);
    return b;
  }

  private down(e: PointerEvent): void {
    e.preventDefault();
    this.el.setPointerCapture(e.pointerId);
    if (e.clientX < window.innerWidth * 0.45 && this.stickId < 0) {
      this.stickId = e.pointerId;
      this.stickX0 = e.clientX;
      this.stickY0 = e.clientY;
      this.stick.style.left = `${e.clientX}px`;
      this.stick.style.top = `${e.clientY}px`;
      this.stick.classList.remove('eden-hidden');
      this.setStick(0, 0);
    } else if (this.lookId < 0) {
      this.lookId = e.pointerId;
      this.lookX = this.lookX0 = e.clientX;
      this.lookY = this.lookY0 = e.clientY;
      this.lookT0 = e.timeStamp;
    }
  }

  private move(e: PointerEvent): void {
    if (e.pointerId === this.stickId) {
      this.setStick(
        (e.clientX - this.stickX0) / STICK_RANGE,
        (e.clientY - this.stickY0) / STICK_RANGE,
      );
    } else if (e.pointerId === this.lookId) {
      this.input.addMouse(
        (e.clientX - this.lookX) * LOOK_GAIN,
        (e.clientY - this.lookY) * LOOK_GAIN,
      );
      this.lookX = e.clientX;
      this.lookY = e.clientY;
    }
  }

  private up(e: PointerEvent): void {
    if (e.pointerId === this.stickId) {
      this.stickId = -1;
      this.stick.classList.add('eden-hidden');
      this.setStick(0, 0);
    } else if (e.pointerId === this.lookId) {
      this.lookId = -1;
      // A quick touch that went nowhere is a tap on whatever is under the finger.
      if (
        e.type === 'pointerup' &&
        isTap(e.clientX - this.lookX0, e.clientY - this.lookY0, e.timeStamp - this.lookT0)
      )
        this.input.tap = { x: e.clientX, y: e.clientY };
    }
  }

  private setStick(x: number, y: number): void {
    const len = Math.hypot(x, y);
    if (len > 1) {
      x /= len;
      y /= len;
    }
    this.input.stickX = x;
    this.input.stickY = -y;
    // Pushed to the rim: run.
    const run = stickSprints(x, -y);
    if (run !== this.sprint) {
      this.sprint = run;
      if (run) this.input.press('TouchSprint');
      else this.input.release('TouchSprint');
    }
    this.knob.style.transform = `translate(${x * STICK_RANGE}px, ${y * STICK_RANGE}px)`;
  }

  dispose(): void {
    this.input.touchLook = false;
    this.input.stickX = this.input.stickY = 0;
    this.el.remove();
  }
}
