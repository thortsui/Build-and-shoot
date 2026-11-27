// Offline (single-player) mode: the same Room the Node server runs, but inside the browser.
// LocalLink looks like a WebSocket to main.js (readyState / send / onmessage), so the rest of the
// game does not know whether it plays against the home server or against bots on this device.

import { Room } from './server/room.js';
import { DEFAULT_TUNING } from './shared/tuning.js';
import { DEFAULT_WEAPONS } from './shared/weapons.js';

const t0 = performance.now();
const raw = () => (performance.now() - t0) / 1000;

/** Tuning from tuning.json (written from Config/DefaultGame.ini), or the built-in defaults. */
export async function loadLocalTuning() {
  try {
    const r = await fetch('tuning.json', { cache: 'no-cache' });
    if (r.ok) {
      const t = await r.json();
      return { ...DEFAULT_TUNING, ...t, Weapons: { ...DEFAULT_WEAPONS, ...(t.Weapons || {}) } };
    }
  } catch { /* static copy without tuning.json */ }
  return { ...DEFAULT_TUNING };
}

export class LocalLink {
  constructor(tuning) {
    this.readyState = 1;
    this.onmessage = null;
    this.tuning = tuning;
    this.room = null;
    // Pausing a single-player match stops the room and freezes its clock.
    this.pausedTotal = 0;
    this.pausedAt = null;
    this.clock = () => (this.pausedAt ?? raw()) - this.pausedTotal;
    const clock = this.clock;
    // The single human player. Room talks to it through member.ws.
    this.member = { id: 1, name: '玩家', room: null, ws: { readyState: 1, send: (s) => this.deliver(s) } };
    this.deliver(JSON.stringify({ t: 'welcome', id: 1, tuning, st: clock() }));
  }

  /** Freeze (true) or continue (false) the whole match: bots, respawns, moving platforms. */
  freeze(on) {
    if (on && this.pausedAt == null) {
      this.pausedAt = raw();
      if (this.room) this.room.stop();
    } else if (!on && this.pausedAt != null) {
      this.pausedTotal += raw() - this.pausedAt;
      this.pausedAt = null;
      const r = this.room;
      if (r && !r.timer && r.phase !== 'lobby') r.timer = setInterval(() => r.tick(), 1000 / 60);
    }
  }

  deliver(s) {
    // Asynchronous like a real socket, so message order and re-entrancy match the online game.
    queueMicrotask(() => { if (this.readyState === 1 && this.onmessage) this.onmessage({ data: s }); });
  }

  send(s) {
    const m = JSON.parse(s);
    const me = this.member;
    const room = me.room;
    const clock = this.clock;
    switch (m.t) {
      case 'ping': this.deliver(JSON.stringify({ t: 'pong', ct: m.ct, st: clock() })); break;
      case 'name': me.name = String(m.name || '玩家').slice(0, 12); if (room) room.broadcastRoom(); break;
      case 'create':
        if (room) room.remove(me);
        me.name = String(m.name || me.name).slice(0, 12) || '玩家';
        if (typeof m.gun === 'string') me.gun = m.gun;
        this.room = new Room('單人', this.tuning, clock, () => { this.room = null; });
        this.room.add(me);
        break;
      case 'join': this.deliver(JSON.stringify({ t: 'err', msg: '單人練習不能加入別人的房間' })); break;
      case 'leave': if (room) room.remove(me); this.deliver(JSON.stringify({ t: 'left' })); break;
      case 'cfg': if (room) room.setConfig(me, m); break;
      case 'gun': if (room) room.setGun(me, m.id, !!m.ready); else me.gun = m.id; break;
      case 'start': if (room) room.start(me); break;
      case 'st': if (room) room.onState(me, m); break;
      case 'shot': if (room) room.onShot(me, m); break;
      case 'wall': if (room) room.onWall(me, m); break;
      default: break;
    }
  }

  close() {
    if (this.member.room) this.member.room.remove(this.member);
    this.readyState = 3;
  }
}
