// Keyboard + mouse (desktop, pointer lock) and the touch layout (phones).
// Desktop: every key / mouse button goes through a binding table the player can change in 設定
// (saved in localStorage). Phones: the button layout can be moved / resized in 設定 as well.

import { clamp, normAxis } from './shared/math.js';
import { WEAPON_IDS } from './shared/weapons.js';

// UE: Mouse2D x AxisConfig 0.07 x legacy InputYawScale 2.5 = 0.175 degrees per mouse count.
const MOUSE_DEG = 0.175;

export function isTouchDevice() {
  return (navigator.maxTouchPoints > 0 && matchMedia('(pointer: coarse)').matches) || /[?&]touch=1/.test(location.search);
}

const lsGet = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const lsSet = (k, v) => { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch { /* storage blocked */ } };

// =========================================================================================
// Desktop bindings
// =========================================================================================
/** Every rebindable action, in the order the settings list shows them. */
export const ACTIONS = [
  { id: 'forward', name: '前進' },
  { id: 'back', name: '後退' },
  { id: 'left', name: '左移' },
  { id: 'right', name: '右移' },
  { id: 'jump', name: '跳' },
  { id: 'crouch', name: '蹲／滑鏟' },
  { id: 'sprint', name: '衝刺' },
  { id: 'reload', name: '換彈' },
  { id: 'aim', name: '瞄準（切換）' },
  { id: 'wall', name: '畫牆' },
  { id: 'fire', name: '開火' },
  { id: 'score', name: '排行榜（按住）' },
];

/** Codes: KeyboardEvent.code, or 'Mouse0'..'Mouse4' (left, middle, right, back, forward). */
export const DEFAULT_BINDINGS = {
  forward: ['KeyW'], back: ['KeyS'], left: ['KeyA'], right: ['KeyD'],
  jump: ['Space'], crouch: ['ControlLeft', 'ControlRight'], sprint: ['ShiftLeft', 'ShiftRight'],
  reload: ['KeyR'], aim: ['KeyQ', 'Mouse1'], wall: ['Mouse2'], fire: ['Mouse0'], score: ['Tab'],
};
const BIND_KEY = 'bas_keys_v1';
/** Esc releases the mouse / closes menus, and the number keys pick a gun while dead: not bindable. */
export const RESERVED_CODES = new Set(['Escape']);

export function loadBindings() {
  const b = structuredClone(DEFAULT_BINDINGS);
  try {
    const s = JSON.parse(lsGet(BIND_KEY) || 'null');
    if (s && typeof s === 'object') for (const a of ACTIONS) if (Array.isArray(s[a.id]) && s[a.id].every((c) => typeof c === 'string')) b[a.id] = s[a.id];
  } catch { /* corrupt: defaults */ }
  return b;
}
export function saveBindings(b) { lsSet(BIND_KEY, JSON.stringify(b)); }

const MOUSE_NAMES = ['滑鼠左鍵', '滑鼠中鍵', '滑鼠右鍵', '滑鼠側鍵（後）', '滑鼠側鍵（前）'];
const KEY_NAMES = {
  Space: '空白鍵', Tab: 'Tab', Enter: 'Enter', Backspace: 'Backspace', CapsLock: 'Caps Lock',
  ShiftLeft: '左 Shift', ShiftRight: '右 Shift', ControlLeft: '左 Ctrl', ControlRight: '右 Ctrl',
  AltLeft: '左 Alt', AltRight: '右 Alt', MetaLeft: '左 Win', MetaRight: '右 Win',
  ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Backquote: '`', Minus: '-', Equal: '=',
  BracketLeft: '[', BracketRight: ']', Backslash: '\\', Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Slash: '/',
  Insert: 'Insert', Delete: 'Delete', Home: 'Home', End: 'End', PageUp: 'Page Up', PageDown: 'Page Down',
};
/** Short name of one code, for the HUD and the settings list. */
export function codeLabel(code) {
  const m = /^Mouse(\d)$/.exec(code);
  if (m) return MOUSE_NAMES[+m[1]] || `滑鼠按鍵 ${+m[1] + 1}`;
  if (KEY_NAMES[code]) return KEY_NAMES[code];
  if (/^Key[A-Z]$/.test(code)) return code.slice(3);
  if (/^Digit\d$/.test(code)) return code.slice(5);
  if (/^Numpad/.test(code)) return '數字鍵盤 ' + code.slice(6);
  return code;
}
/** "左 Shift / 右 Shift" → "Shift" when both sides are bound. */
export function bindingLabel(codes) {
  if (!codes || !codes.length) return '（未設定）';
  const set = new Set(codes);
  const out = [];
  for (const c of codes) {
    const pair = /^(Shift|Control|Alt|Meta)(Left|Right)$/.exec(c);
    if (pair && set.has(pair[1] + 'Left') && set.has(pair[1] + 'Right')) {
      if (pair[2] === 'Left') out.push(pair[1] === 'Control' ? 'Ctrl' : pair[1] === 'Meta' ? 'Win' : pair[1]);
      continue;
    }
    out.push(codeLabel(c));
  }
  return out.join(' / ');
}

// =========================================================================================
// Touch layout
// =========================================================================================
export const TOUCH_ITEMS = [
  { id: 'fire', name: '開火' }, { id: 'wall', name: '畫牆' }, { id: 'jump', name: '跳' }, { id: 'crouch', name: '蹲' },
  { id: 'reload', name: '換彈' }, { id: 'aim', name: '瞄準' }, { id: 'score', name: '排行' }, { id: 'stick', name: '移動搖桿' },
];
const TOUCH_KEY = 'bas_touch_layout_v1';

/** The settings (gear) button in the top-right corner, in CSS px; the HUD keeps clear of it. */
export function gearBox(W, H) {
  const size = Math.round(clamp(H * 0.065, 40, 64));
  return { x: W - 10 - size, y: 10, size };
}

/**
 * Default layout: same proportions as BASTouch::MakeLayout (1080p reference), as a normalized spec:
 * x = fraction of the width, y = fraction of the height, r = radius / height (survives rotation / resizing).
 */
export function defaultTouchSpec(W = window.innerWidth, H = window.innerHeight) {
  const U = H / 1080;
  const gb = gearBox(W, H);
  const px = { // [x, y, r] in px
    fire: [W - 250 * U, H - 340 * U, 115 * U],
    wall: [W - 500 * U, H - 250 * U, 85 * U],
    jump: [W - 130 * U, H - 120 * U, 72 * U],
    crouch: [W - 330 * U, H - 105 * U, 72 * U],
    reload: [W - 450 * U, H - 480 * U, 60 * U],
    aim: [W - 140 * U, H - 560 * U, 75 * U],
    score: [W - 90 * U, gb.y + gb.size + 14 + 50 * U, 50 * U], // below the gear button
    stick: [260 * U, H - 280 * U, 150 * U],
  };
  const items = {};
  for (const [id, [x, y, r]] of Object.entries(px)) items[id] = { x: x / W, y: y / H, r: r / H };
  return { opacity: 1, items };
}

export function loadTouchSpec() {
  try {
    const s = JSON.parse(lsGet(TOUCH_KEY) || 'null');
    if (!s || !s.items) return null;
    const d = defaultTouchSpec();
    for (const it of TOUCH_ITEMS) {
      const v = s.items[it.id];
      if (!v || ![v.x, v.y, v.r].every(Number.isFinite)) s.items[it.id] = d.items[it.id];
    }
    s.opacity = Number.isFinite(s.opacity) ? clamp(s.opacity, 0.15, 1) : 1;
    return s;
  } catch { return null; }
}
export function saveTouchSpec(spec) { lsSet(TOUCH_KEY, spec ? JSON.stringify(spec) : null); }

const LABELS = { fire: '開火', wall: '畫牆', jump: '跳', crouch: '蹲', reload: '換彈', aim: '瞄準', score: '排行' };

/** Button layout in CSS px. spec: a saved / edited normalized layout, or null for the default. */
export function touchLayout(W, H, spec = null) {
  const sp = spec || defaultTouchSpec(W, H);
  const U = H / 1080;
  const st = sp.items.stick;
  const L = { scale: U, opacity: sp.opacity ?? 1, stickHome: { x: st.x * W, y: st.y * H }, stickRadius: st.r * H, W, H, buttons: [] };
  for (const it of TOUCH_ITEMS) {
    if (it.id === 'stick') continue;
    const v = sp.items[it.id];
    L.buttons.push({ id: it.id, x: v.x * W, y: v.y * H, r: v.r * H, label: LABELS[it.id] });
  }
  return L;
}

/** Does a touch at (x, y) grab the (floating) move stick? Its half of the screen, or near its home. */
export function inStickZone(L, x, y) {
  const h = L.stickHome;
  if (Math.hypot(x - h.x, y - h.y) <= L.stickRadius * 1.6) return true;
  return h.x < L.W / 2 ? x < L.W * 0.4 : x > L.W * 0.6;
}

// =========================================================================================
// Controls
// =========================================================================================
export class Controls {
  constructor(canvas, game) {
    this.canvas = canvas;
    this.game = game;            // provides .me, .now(), .T, .active, .paused, onPause()
    this.touch = isTouchDevice();
    this.bindings = loadBindings();
    this.rebuildCodeMap();
    this.held = new Set();       // codes held down (keys and mouse buttons)
    this.scoreHeld = false;
    this.locked = false;
    this.suspended = false;      // settings open: ignore gameplay input
    // touch state
    this.touchSpec = loadTouchSpec(); // null = default layout
    this.editSpec = null;        // while editing the layout in 設定
    this.editSel = null;
    this.fingers = new Map();
    this.stickFinger = null;
    this.stickCenter = null;
    this.stickValue = { x: 0, y: 0 };
    this.stickSprint = false;
    this.bind();
  }

  me() { return this.game.active ? this.game.me : null; }

  // ---------------- bindings ----------------
  rebuildCodeMap() {
    this.codeMap = new Map(); // code -> action id
    for (const a of ACTIONS) for (const c of this.bindings[a.id] || []) this.codeMap.set(c, a.id);
  }
  setBindings(b) { this.bindings = b; this.rebuildCodeMap(); saveBindings(b); }
  /** HUD text for an action's key(s). */
  label(action) { return bindingLabel(this.bindings[action]); }
  actionHeld(action) { return (this.bindings[action] || []).some((c) => this.held.has(c)); }

  /** A bound code went down / up (keyboard or mouse). */
  codeDown(code, e) {
    if (this.held.has(code)) return; // key repeat
    this.held.add(code);
    const a = this.codeMap.get(code);
    if (!a) return;
    if (e && (code === 'Tab' || code === 'Space' || /^(Control|Alt)/.test(code) || /^Mouse/.test(code))) e.preventDefault();
    if (a === 'score') { this.scoreHeld = true; return; }
    const me = this.me();
    if (!me || me.dead || this.game.paused) return;
    const now = this.game.now();
    switch (a) {
      case 'fire': me.inputStartFire(); break;
      case 'wall': this.game.drawWall(); break;
      case 'jump': me.inputJump(now); break;
      case 'crouch': me.inputCrouch(true, now); break;
      case 'reload': me.inputReload(now); break;
      case 'aim': me.inputToggleAim(); break;
      default: break; // movement / sprint are read every frame in apply()
    }
  }
  codeUp(code) {
    if (!this.held.delete(code)) return;
    const a = this.codeMap.get(code);
    if (!a) return;
    if (a === 'score') { this.scoreHeld = this.actionHeld('score'); return; }
    const me = this.me();
    if (!me || this.actionHeld(a)) return; // another key for the same action is still down
    const now = this.game.now();
    if (a === 'fire') me.inputStopFire();
    if (a === 'wall') this.game.drawWallRelease();
    if (a === 'crouch') me.inputCrouch(false, now);
  }

  bind() {
    const c = this.canvas;
    // ---------------- desktop ----------------
    c.addEventListener('click', () => {
      if (!this.touch && this.game.active && !this.locked && !this.suspended) c.requestPointerLock?.();
    });
    document.addEventListener('pointerlockchange', () => {
      this.locked = document.pointerLockElement === c;
      if (!this.locked) { this.releaseAll(); if (this.game.active && !this.touch && !this.suspended) this.game.onPause(true); }
      else this.game.onPause(false);
    });
    document.addEventListener('mousemove', (e) => {
      const me = this.me();
      if (!me || !this.locked || me.dead) return;
      const s = MOUSE_DEG * this.game.T.MouseSensitivity;
      this.look(e.movementX * s, -e.movementY * s);
    });
    document.addEventListener('mousedown', (e) => {
      if (!this.me() || !this.locked || this.suspended) return;
      if (e.button === 1) e.preventDefault(); // no auto-scroll
      this.codeDown('Mouse' + e.button, e);
    });
    document.addEventListener('mouseup', (e) => this.codeUp('Mouse' + e.button));
    document.addEventListener('contextmenu', (e) => e.preventDefault());
    window.addEventListener('keydown', (e) => {
      if (!this.game.active || this.suspended || e.target.tagName === 'INPUT') return;
      const me = this.me();
      // While dead: number keys 1-9, 0, - pick the gun for the next life (fixed, not rebindable).
      if (me && me.dead && !this.held.has(e.code)) {
        const order = ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6', 'Digit7', 'Digit8', 'Digit9', 'Digit0', 'Minus'];
        const i = order.indexOf(e.code);
        if (i >= 0 && WEAPON_IDS[i]) { this.held.add(e.code); this.game.pickGun(WEAPON_IDS[i]); return; }
      }
      this.codeDown(e.code, e);
    });
    window.addEventListener('keyup', (e) => this.codeUp(e.code));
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

  /** Let go of everything held (pause, lost focus, settings). The aim toggle stays: only death ends it. */
  releaseAll() {
    this.held.clear();
    this.scoreHeld = false;
    const me = this.me();
    if (me) {
      me.inputStopFire(); me.inputCrouch(false, this.game.now()); me.inputMove(0, 0); me.inputSprint(false);
    }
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
    const x = (this.actionHeld('right') ? 1 : 0) - (this.actionHeld('left') ? 1 : 0);
    const y = (this.actionHeld('forward') ? 1 : 0) - (this.actionHeld('back') ? 1 : 0);
    const l = Math.hypot(x, y) || 1;
    me.inputMove(x / l, y / l);
    me.inputSprint(this.actionHeld('sprint'));
  }

  // ---- touch (port of FBASTouchControls) ----
  layout() { return touchLayout(window.innerWidth, window.innerHeight, this.editSpec || this.touchSpec); }
  setTouchSpec(spec) { this.touchSpec = spec; saveTouchSpec(spec); }

  hitButton(L, x, y) {
    let best = null, bd = Infinity;
    for (const b of L.buttons) {
      const d = Math.hypot(x - b.x, y - b.y);
      if (d <= b.r * 1.15 && d / b.r < bd) { best = b; bd = d / b.r; }
    }
    return best;
  }

  touchBegin(t) {
    if (!this.game.active || this.suspended) return;
    const L = this.layout();
    const x = t.clientX, y = t.clientY;
    const f = { last: { x, y }, role: 'look', button: null };
    const b = this.hitButton(L, x, y);
    if (b) {
      f.role = 'button'; f.button = b.id;
      this.fingers.set(t.identifier, f);
      this.press(b.id, true);
    } else if (inStickZone(L, x, y) && this.stickFinger === null) {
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
      case 'aim': if (down) me.inputToggleAim(); break;
      default: break;
    }
  }

  resetTouch() {
    for (const f of this.fingers.values()) if (f.role === 'button') this.press(f.button, false);
    this.fingers.clear();
    this.stickFinger = null;
    this.stickValue = { x: 0, y: 0 };
    this.stickSprint = false;
  }
}
