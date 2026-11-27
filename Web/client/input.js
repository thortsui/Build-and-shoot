// Keyboard + mouse (desktop, pointer lock) and the touch layout (phones), same bindings as the
// Unreal version (BASPlayerController / BASTouch).

import { clamp, normAxis } from './shared/math.js';
import { WEAPON_IDS } from './shared/weapons.js';

// UE: Mouse2D x AxisConfig 0.07 x legacy InputYawScale 2.5 = 0.175 degrees per mouse count.
const MOUSE_DEG = 0.175;

export function isTouchDevice() {
  return (navigator.maxTouchPoints > 0 && matchMedia('(pointer: coarse)').matches) || /[?&]touch=1/.test(location.search);
}

/** Button layout (positions in CSS px), same proportions as BASTouch::MakeLayout (1080p reference). */
export function touchLayout(W, H) {
  const U = H / 1080;
  const L = { scale: U, stickHome: { x: 260 * U, y: H - 280 * U }, stickRadius: 150 * U, leftZoneMaxX: W * 0.4, buttons: [] };
  const add = (id, x, y, r, label) => L.buttons.push({ id, x, y, r, label });
  add('fire', W - 250 * U, H - 340 * U, 115 * U, '開火');
  add('wall', W - 500 * U, H - 250 * U, 85 * U, '畫牆');
  add('jump', W - 130 * U, H - 120 * U, 72 * U, '跳');
  add('crouch', W - 330 * U, H - 105 * U, 72 * U, '蹲');
  add('reload', W - 450 * U, H - 480 * U, 60 * U, '換彈');
  add('aim', W - 140 * U, H - 560 * U, 75 * U, '開鏡');
  add('score', W - 90 * U, 90 * U, 50 * U, '排行');
  return L;
}

export class Controls {
  constructor(canvas, game) {
    this.canvas = canvas;
    this.game = game;            // provides .me, .now(), .T, .active, onPause()
    this.touch = isTouchDevice();
    this.keys = new Set();
    this.scoreHeld = false;
    this.locked = false;
    // touch state
    this.fingers = new Map();
    this.stickFinger = null;
    this.stickCenter = null;
    this.stickValue = { x: 0, y: 0 };
    this.stickSprint = false;
    this.bind();
  }

  me() { return this.game.active ? this.game.me : null; }

  bind() {
    const c = this.canvas;
    // ---------------- desktop ----------------
    c.addEventListener('click', () => {
      if (!this.touch && this.game.active && !this.locked) c.requestPointerLock?.();
    });
    document.addEventListener('pointerlockchange', () => {
      this.locked = document.pointerLockElement === c;
      if (!this.locked) { this.releaseAll(); if (this.game.active && !this.touch) this.game.onPause(true); }
      else this.game.onPause(false);
    });
    document.addEventListener('mousemove', (e) => {
      const me = this.me();
      if (!me || !this.locked || me.dead) return;
      const s = MOUSE_DEG * this.game.T.MouseSensitivity;
      this.look(e.movementX * s, -e.movementY * s);
    });
    document.addEventListener('mousedown', (e) => {
      const me = this.me();
      if (!me || !this.locked) return;
      if (e.button === 0) me.inputStartFire();
      if (e.button === 1) { e.preventDefault(); me.inputAim(true); }
      if (e.button === 2) this.game.drawWall();
    });
    document.addEventListener('mouseup', (e) => { if (e.button === 2 && this.me()) this.game.drawWallRelease(); });
    document.addEventListener('mouseup', (e) => {
      const me = this.me();
      if (me && e.button === 0) me.inputStopFire();
      if (me && e.button === 1) me.inputAim(this.keys.has('KeyE'));
    });
    document.addEventListener('contextmenu', (e) => e.preventDefault());
    window.addEventListener('keydown', (e) => {
      if (!this.game.active || e.target.tagName === 'INPUT') return;
      if (e.code === 'Tab') { e.preventDefault(); this.scoreHeld = true; return; }
      if (this.keys.has(e.code)) return;
      this.keys.add(e.code);
      const me = this.me();
      if (!me) return;
      const now = this.game.now();
      // While dead: number keys 1-9, 0, - pick the gun for the next life.
      if (me.dead) {
        const order = ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6', 'Digit7', 'Digit8', 'Digit9', 'Digit0', 'Minus'];
        const i = order.indexOf(e.code);
        if (i >= 0 && WEAPON_IDS[i]) this.game.pickGun(WEAPON_IDS[i]);
        return;
      }
      if (e.code === 'KeyE') me.inputAim(true);
      if (e.code === 'Space') { e.preventDefault(); me.inputJump(now); }
      if (e.code === 'KeyR') me.inputReload(now);
      if (e.code === 'ControlLeft' || e.code === 'ControlRight') { e.preventDefault(); me.inputCrouch(true, now); }
    });
    window.addEventListener('keyup', (e) => {
      if (e.code === 'Tab') { this.scoreHeld = false; return; }
      this.keys.delete(e.code);
      const me = this.me();
      if (me && (e.code === 'ControlLeft' || e.code === 'ControlRight')) me.inputCrouch(false, this.game.now());
      if (me && e.code === 'KeyE') me.inputAim(false);
    });
    window.addEventListener('blur', () => this.releaseAll());

    // ---------------- touch ----------------
    const opts = { passive: false };
    c.addEventListener('touchstart', (e) => { e.preventDefault(); for (const t of e.changedTouches) this.touchBegin(t); }, opts);
    c.addEventListener('touchmove', (e) => { e.preventDefault(); for (const t of e.changedTouches) this.touchMove(t); }, opts);
    c.addEventListener('touchend', (e) => { e.preventDefault(); for (const t of e.changedTouches) this.touchEnd(t); }, opts);
    c.addEventListener('touchcancel', (e) => { e.preventDefault(); for (const t of e.changedTouches) this.touchEnd(t); }, opts);
  }

  look(dYaw, dPitch) {
    const me = this.me();
    if (!me) return;
    const T = this.game.T;
    const z = 1 + (me.W.Zoom - 1) * me.aim; // slower turning when zoomed in
    me.yaw = normAxis(me.yaw + dYaw / z);
    me.pitch = clamp(me.pitch + dPitch / z, -T.PitchDownLimit, T.PitchUpLimit);
  }

  releaseAll() {
    this.keys.clear();
    this.scoreHeld = false;
    const me = this.me();
    if (me) { me.inputStopFire(); me.inputAim(false); me.inputCrouch(false, this.game.now()); me.inputMove(0, 0); me.inputSprint(false); }
  }

  /** Continuous inputs, every frame. */
  apply() {
    const me = this.me();
    if (!me) return;
    if (this.touch) {
      me.inputMove(this.stickValue.x, this.stickValue.y);
      me.inputSprint(this.stickSprint);
      return;
    }
    const k = this.keys;
    const x = (k.has('KeyD') ? 1 : 0) - (k.has('KeyA') ? 1 : 0);
    const y = (k.has('KeyW') ? 1 : 0) - (k.has('KeyS') ? 1 : 0);
    const l = Math.hypot(x, y) || 1;
    me.inputMove(x / l, y / l);
    me.inputSprint(k.has('ShiftLeft') || k.has('ShiftRight'));
  }

  // ---- touch (port of FBASTouchControls) ----
  layout() { return touchLayout(window.innerWidth, window.innerHeight); }

  hitButton(L, x, y) {
    for (const b of L.buttons) if (Math.hypot(x - b.x, y - b.y) <= b.r * 1.15) return b;
    return null;
  }

  touchBegin(t) {
    if (!this.game.active) return;
    const L = this.layout();
    const x = t.clientX, y = t.clientY;
    const f = { last: { x, y }, role: 'look', button: null };
    const b = this.hitButton(L, x, y);
    if (b) {
      f.role = 'button'; f.button = b.id;
      this.fingers.set(t.identifier, f);
      this.press(b.id, true);
    } else if (x < L.leftZoneMaxX && this.stickFinger === null) {
      f.role = 'stick';
      this.fingers.set(t.identifier, f);
      this.stickFinger = t.identifier;
      this.stickCenter = { x, y };
      this.updateStick(x, y, L.stickRadius);
    } else {
      this.fingers.set(t.identifier, f);
    }
  }

  touchMove(t) {
    const f = this.fingers.get(t.identifier);
    if (!f) return;
    const x = t.clientX, y = t.clientY;
    const dx = x - f.last.x, dy = y - f.last.y;
    f.last = { x, y };
    const L = this.layout();
    if (f.role === 'stick') this.updateStick(x, y, L.stickRadius);
    else if (f.role === 'look' || (f.role === 'button' && (f.button === 'fire' || f.button === 'aim' || f.button === 'wall'))) {
      const me = this.me();
      if (!me || me.dead) return;
      const s = this.game.T.TouchLookSensitivity / L.scale;
      this.look(dx * s, -dy * s);
    }
  }

  touchEnd(t) {
    const f = this.fingers.get(t.identifier);
    if (!f) return;
    this.fingers.delete(t.identifier);
    if (f.role === 'stick') {
      this.stickFinger = null;
      this.stickValue = { x: 0, y: 0 };
      this.stickSprint = false;
    } else if (f.role === 'button') {
      const still = [...this.fingers.values()].some((o) => o.role === 'button' && o.button === f.button);
      if (!still) this.press(f.button, false);
    }
  }

  updateStick(x, y, R) {
    let vx = (x - this.stickCenter.x) / Math.max(R, 1);
    let vy = -(y - this.stickCenter.y) / Math.max(R, 1);
    const l = Math.hypot(vx, vy);
    if (l > 1) { vx /= l; vy /= l; }
    this.stickValue = { x: vx, y: vy };
    this.stickSprint = Math.hypot(vx, vy) >= this.game.T.TouchSprintThreshold && vy > 0.7;
  }

  isDown(id) { return [...this.fingers.values()].some((f) => f.role === 'button' && f.button === id); }

  press(id, down) {
    if (id === 'score') { this.scoreHeld = down; return; }
    const me = this.me();
    if (!me) return;
    const now = this.game.now();
    switch (id) {
      case 'fire': if (down) me.inputStartFire(); else me.inputStopFire(); break;
      case 'wall': if (down) this.game.drawWall(); else this.game.drawWallRelease(); break;
      case 'jump': if (down) me.inputJump(now); break;
      case 'crouch': me.inputCrouch(down, now); break;
      case 'reload': if (down) me.inputReload(now); break;
      case 'aim': me.inputAim(down); break;
      default: break;
    }
  }

  resetTouch() {
    this.fingers.clear();
    this.stickFinger = null;
    this.stickValue = { x: 0, y: 0 };
    this.stickSprint = false;
  }
}
