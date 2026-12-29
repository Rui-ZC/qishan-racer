import type { ControlState } from './car';

export interface InputHooks {
  onPause?: () => void;
  onCamera?: () => void;
  onReset?: () => void;
  onMute?: () => void;
}

export class Input {
  private keys = new Set<string>();
  private hooks: InputHooks;
  private attached = false;
  touch: ControlState = { throttle: 0, brake: 0, steer: 0, handbrake: false, nitro: false };

  constructor(hooks: InputHooks = {}) {
    this.hooks = hooks;
  }

  attach(target: HTMLElement | Window = window) {
    if (this.attached) return;
    this.attached = true;
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
    void target;
  }

  detach() {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
    this.attached = false;
  }

  private onBlur = () => {
    this.keys.clear();
    this.touch = { throttle: 0, brake: 0, steer: 0, handbrake: false, nitro: false };
  };

  private onKeyDown = (e: KeyboardEvent) => {
    const k = e.key.toLowerCase();
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
    if (e.repeat) return;
    this.keys.add(k);
    if (k === 'escape') this.hooks.onPause?.();
    if (k === 'c') this.hooks.onCamera?.();
    if (k === 'r') this.hooks.onReset?.();
    if (k === 'm') this.hooks.onMute?.();
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.key.toLowerCase());
  };

  private pressed(...keys: string[]) {
    return keys.some((k) => this.keys.has(k));
  }

  get control(): ControlState {
    let throttle = this.pressed('w', 'arrowup') ? 1 : 0;
    let brake = this.pressed('s', 'arrowdown') ? 1 : 0;
    let steer = (this.pressed('d', 'arrowright') ? 1 : 0) - (this.pressed('a', 'arrowleft') ? 1 : 0);
    let handbrake = this.pressed(' ');
    let nitro = this.pressed('shift');

    // gamepad
    const pads = typeof navigator !== 'undefined' && navigator.getGamepads ? navigator.getGamepads() : [];
    const pad = pads && pads[0];
    if (pad) {
      const ax = pad.axes[0] ?? 0;
      if (Math.abs(ax) > 0.12) steer = ax;
      const rt = pad.buttons[7]?.value ?? 0;
      const lt = pad.buttons[6]?.value ?? 0;
      if (rt > 0.05) throttle = Math.max(throttle, rt);
      if (lt > 0.05) brake = Math.max(brake, lt);
      if (pad.buttons[0]?.pressed) handbrake = true;
      if (pad.buttons[1]?.pressed) nitro = true;
    }

    // touch overlay
    if (this.touch.throttle) throttle = Math.max(throttle, this.touch.throttle);
    if (this.touch.brake) brake = Math.max(brake, this.touch.brake);
    if (this.touch.steer) steer = this.touch.steer;
    if (this.touch.handbrake) handbrake = true;
    if (this.touch.nitro) nitro = true;

    return { throttle, brake, steer, handbrake, nitro };
  }

  dispose() {
    this.detach();
  }
}
