// 設定: the gear button in the top-right corner of the match screen.
// Desktop: rebind every action (key or mouse button). Phones: move / resize the touch buttons.
// Single-player pauses while it is open; online the match keeps running.

import {
  ACTIONS, DEFAULT_BINDINGS, RESERVED_CODES, TOUCH_ITEMS, bindingLabel, codeLabel, defaultTouchSpec, gearBox, touchLayout,
} from './input.js';
import { clamp } from './shared/math.js';

const $ = (id) => document.getElementById(id);
const actName = (id) => ACTIONS.find((a) => a.id === id)?.name || id;
const itemName = (id) => TOUCH_ITEMS.find((t) => t.id === id)?.name || id;

export class Settings {
  constructor(game) {
    this.game = game;
    this.ctl = game.controls;
    this.touch = this.ctl.touch;
    this.isOpen = false;
    this.editing = false;
    this.capture = null; // action waiting for a key
    $('btnSettings').onclick = (e) => { e.stopPropagation(); this.open(); };
    $('btnPauseSettings').onclick = (e) => { e.stopPropagation(); this.open(); };
    $('btnSettingsClose').onclick = () => this.close();
    $('btnKeysReset').onclick = () => { this.ctl.setBindings(structuredClone(DEFAULT_BINDINGS)); this.note('已恢復預設按鍵'); this.renderKeys(); };
    $('btnEditTouch').onclick = () => this.startEdit();
    $('setKeys').classList.toggle('hidden', this.touch);
    $('setTouch').classList.toggle('hidden', !this.touch);
    this.setupCapture();
    this.setupEdit();
    this.renderKeys();
    const loop = () => { this.tick(); requestAnimationFrame(loop); };
    requestAnimationFrame(loop);
  }

  /** Keep the gear button sized like the HUD expects, visible only in a match. */
  tick() {
    const active = this.game.active;
    if (!active && (this.isOpen || this.editing)) this.close(true);
    const b = $('btnSettings');
    b.classList.toggle('hidden', !active || this.isOpen || this.editing);
    const gb = gearBox(window.innerWidth, window.innerHeight);
    if (b._size !== gb.size) {
      b._size = gb.size;
      Object.assign(b.style, { width: gb.size + 'px', height: gb.size + 'px', top: gb.y + 'px', right: '10px' });
    }
  }

  open() {
    if (this.isOpen || !this.game.active) return;
    this.isOpen = true;
    const ctl = this.ctl;
    ctl.suspended = true;           // before releasing the pointer: no pause screen on top
    ctl.releaseAll();
    ctl.resetTouch();
    if (document.pointerLockElement) document.exitPointerLock();
    this.game.paused = true;        // no movement input while the menu is open
    $('paused').classList.add('hidden');
    this.game.setFrozen(true);      // single-player only: the match clock stops
    $('setMode').textContent = this.game.offline ? '單人練習：設定開著的時候遊戲暫停' : '連線對戰：遊戲不會暫停，小心被打';
    this.note('');
    this.renderKeys();
    $('settings').classList.remove('hidden');
  }

  /** gone: the match ended underneath us. */
  close(gone = false) {
    this.cancelCapture();
    if (this.editing) this.endEdit(false);
    if (!this.isOpen) return;
    this.isOpen = false;
    $('settings').classList.add('hidden');
    this.ctl.suspended = false;
    if (gone || !this.game.active) return;
    if (!this.touch) {
      this.game.paused = false;
      this.game.onPause(true);      // desktop: back to the pause screen, click to play
    } else {
      this.game.paused = false;
      if (!document.hidden) this.game.setFrozen(false);
    }
  }

  note(t, warn = false) {
    const n = $('setNote');
    n.textContent = t;
    n.classList.toggle('warn', warn);
  }

  // ---------------------------------------------------------------------------------------
  // Desktop key bindings
  // ---------------------------------------------------------------------------------------
  renderKeys() {
    if (this.touch) return;
    const box = $('bindList');
    box.innerHTML = '';
    for (const a of ACTIONS) {
      const row = document.createElement('div');
      row.className = 'bindRow';
      const name = document.createElement('span');
      name.textContent = a.name;
      const btn = document.createElement('button');
      btn.dataset.act = a.id;
      btn.textContent = this.capture === a.id ? '請按下按鍵或滑鼠按鍵…（Esc 取消）' : bindingLabel(this.ctl.bindings[a.id]);
      btn.classList.toggle('capturing', this.capture === a.id);
      btn.onclick = (e) => { e.stopPropagation(); this.startCapture(a.id); };
      row.append(name, btn);
      box.appendChild(row);
    }
  }

  startCapture(id) { this.capture = id; this.note(`替「${actName(id)}」按下新的按鍵`); this.renderKeys(); }
  cancelCapture() { if (this.capture) { this.capture = null; this.renderKeys(); } }

  setupCapture() {
    window.addEventListener('keydown', (e) => {
      if (!this.isOpen || this.editing) return;
      if (!this.capture) {
        if (e.code === 'Escape') { e.preventDefault(); this.close(); }
        return;
      }
      e.preventDefault(); e.stopImmediatePropagation();
      if (e.code === 'Escape') { this.capture = null; this.note('已取消'); this.renderKeys(); return; }
      this.assign(this.capture, e.code);
    }, true);
    document.addEventListener('mousedown', (e) => {
      if (!this.isOpen || !this.capture) return;
      e.preventDefault(); e.stopImmediatePropagation();
      // The click that follows this press must not also press whatever button is under the mouse.
      const eat = (ev) => { ev.preventDefault(); ev.stopImmediatePropagation(); };
      window.addEventListener('click', eat, { capture: true, once: true });
      window.addEventListener('auxclick', eat, { capture: true, once: true });
      setTimeout(() => { window.removeEventListener('click', eat, true); window.removeEventListener('auxclick', eat, true); }, 600);
      this.assign(this.capture, 'Mouse' + e.button);
    }, true);
  }

  /** Bind one code to an action; a code used elsewhere is swapped, never duplicated. */
  assign(id, code) {
    this.capture = null;
    if (RESERVED_CODES.has(code)) { this.note(`${codeLabel(code)} 固定用來暫停，不能設定`, true); this.renderKeys(); return; }
    const b = structuredClone(this.ctl.bindings);
    const old = b[id] || [];
    let msg = `「${actName(id)}」改為 ${codeLabel(code)}`;
    for (const a of ACTIONS) {
      if (a.id === id || !(b[a.id] || []).includes(code)) continue;
      b[a.id] = b[a.id].filter((c) => c !== code);
      if (!b[a.id].length) {
        b[a.id] = old.filter((c) => c !== code);
        msg += `；${codeLabel(code)} 原本是「${a.name}」，已互換，「${a.name}」改為 ${bindingLabel(b[a.id])}`;
      } else msg += `；「${a.name}」不再使用 ${codeLabel(code)}`;
    }
    b[id] = [code];
    if (/^(Digit\d|Minus)$/.test(code)) msg += '（死亡時數字鍵仍然用來選槍）';
    this.ctl.setBindings(b);
    this.note(msg);
    this.renderKeys();
  }

  // ---------------------------------------------------------------------------------------
  // Phone layout editor
  // ---------------------------------------------------------------------------------------
  startEdit() {
    const ctl = this.ctl;
    this.editing = true;
    this.editDefault = !ctl.touchSpec;
    ctl.editSpec = structuredClone(ctl.touchSpec || defaultTouchSpec());
    ctl.editSel = 'fire';
    $('settings').classList.add('hidden');
    $('touchEdit').classList.remove('hidden');
    this.syncEditUi();
  }

  endEdit(save) {
    const ctl = this.ctl;
    if (save) ctl.setTouchSpec(this.editDefault ? null : ctl.editSpec);
    ctl.editSpec = null;
    ctl.editSel = null;
    this.editing = false;
    this.pointers.clear();
    $('touchEdit').classList.add('hidden');
    if (this.isOpen) $('settings').classList.remove('hidden');
    if (save) this.note('按鍵位置已儲存');
  }

  /** Size slider = this item's radius compared with its default radius. */
  syncEditUi() {
    const ctl = this.ctl, sel = ctl.editSel, spec = ctl.editSpec;
    if (!spec) return;
    $('teSel').textContent = sel ? `選取：${itemName(sel)}` : '點一下要調整的按鍵';
    const d = defaultTouchSpec().items[sel];
    const k = sel && d ? spec.items[sel].r / d.r : 1;
    $('teSize').value = String(Math.round(k * 100));
    $('teSizeVal').textContent = `${Math.round(k * 100)}%`;
    $('teOpacity').value = String(Math.round(spec.opacity * 100));
    $('teOpacityVal').textContent = `${Math.round(spec.opacity * 100)}%`;
  }

  setSize(sel, k) {
    const spec = this.ctl.editSpec, d = defaultTouchSpec().items[sel];
    if (!spec || !d) return;
    spec.items[sel].r = d.r * clamp(k, 0.5, 2);
    this.editDefault = false;
  }

  /** Item under a point: the closest button / stick whose circle contains it. */
  pick(x, y) {
    const L = touchLayout(window.innerWidth, window.innerHeight, this.ctl.editSpec);
    const all = [...L.buttons, { id: 'stick', x: L.stickHome.x, y: L.stickHome.y, r: L.stickRadius }];
    let best = null, bd = Infinity;
    for (const b of all) {
      const d = Math.hypot(x - b.x, y - b.y) / b.r;
      if (d <= 1.15 && d < bd) { best = b; bd = d; }
    }
    return best;
  }

  setupEdit() {
    this.pointers = new Map(); // pointerId -> {x, y}
    const layer = $('teLayer');
    let drag = null, pinch = null;
    layer.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      layer.setPointerCapture?.(e.pointerId);
      this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const ctl = this.ctl, H = window.innerHeight;
      if (this.pointers.size === 1) {
        const hit = this.pick(e.clientX, e.clientY);
        if (hit) {
          ctl.editSel = hit.id;
          drag = { id: hit.id, dx: hit.x - e.clientX, dy: hit.y - e.clientY };
        } else drag = null;
        pinch = null;
      } else if (this.pointers.size === 2 && ctl.editSel) {
        // Two fingers: pinch to resize the selected item.
        const [a, b] = [...this.pointers.values()];
        pinch = { id: ctl.editSel, d0: Math.max(10, Math.hypot(a.x - b.x, a.y - b.y)), r0: ctl.editSpec.items[ctl.editSel].r * H };
        drag = null;
      }
      this.syncEditUi();
    });
    layer.addEventListener('pointermove', (e) => {
      if (!this.pointers.has(e.pointerId)) return;
      this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const spec = this.ctl.editSpec, W = window.innerWidth, H = window.innerHeight;
      if (!spec) return;
      if (pinch && this.pointers.size >= 2) {
        const [a, b] = [...this.pointers.values()];
        const r = pinch.r0 * Math.hypot(a.x - b.x, a.y - b.y) / pinch.d0;
        const d = defaultTouchSpec().items[pinch.id];
        this.setSize(pinch.id, r / H / d.r);
        this.syncEditUi();
      } else if (drag) {
        const it = spec.items[drag.id];
        it.x = clamp((e.clientX + drag.dx) / W, 0, 1);
        it.y = clamp((e.clientY + drag.dy) / H, 0, 1);
        this.editDefault = false;
      }
    });
    const up = (e) => {
      this.pointers.delete(e.pointerId);
      if (this.pointers.size < 2) pinch = null;
      if (this.pointers.size === 0) drag = null;
    };
    layer.addEventListener('pointerup', up);
    layer.addEventListener('pointercancel', up);
    layer.addEventListener('lostpointercapture', up);

    $('teSize').addEventListener('input', () => {
      const sel = this.ctl.editSel;
      if (sel) this.setSize(sel, +$('teSize').value / 100);
      this.syncEditUi();
    });
    $('teOpacity').addEventListener('input', () => {
      if (!this.ctl.editSpec) return;
      this.ctl.editSpec.opacity = clamp(+$('teOpacity').value / 100, 0.15, 1);
      this.editDefault = false;
      this.syncEditUi();
    });
    $('teSave').onclick = () => this.endEdit(true);
    $('teCancel').onclick = () => this.endEdit(false);
    $('teReset').onclick = () => {
      this.ctl.editSpec = defaultTouchSpec();
      this.editDefault = true;
      this.syncEditUi();
    };
    $('teFlip').onclick = () => $('teBar').classList.toggle('bottom');
  }
}
