// One room: waiting room (lobby) -> match -> results -> back to the waiting room.
// The server is authoritative for health, kills, respawns, walls and bots. Human players move on their
// own device and report their position; shots are checked here against the server's view of the world.

import { World, makeBox, capsuleVsShape } from '../shared/physics.js';
import { Character, damageFor } from '../shared/character.js';
import { WEAPON_IDS, DEFAULT_WEAPON } from '../shared/weapons.js';
import { BotBrain } from '../shared/bot.js';
import { getMap, THEMES, spawnPoint, NUM_SPAWNS } from '../shared/maps.js';
import { SHAPE } from '../shared/tuning.js';
import { v3, vadd, vsub, vscale, vdot, vnorm, vdist, vdist2d, rotAxes } from '../shared/math.js';

export const MAX_PLAYERS = 8;
const TICK = 1 / 60;
const SNAP_EVERY = 3; // 20 snapshots per second
const r1 = (x) => Math.round(x * 10) / 10;
const pack = (p) => [r1(p.x), r1(p.y), r1(p.z)];
const unpack = (a) => v3(+a[0] || 0, +a[1] || 0, +a[2] || 0);

export class Room {
  constructor(code, tuning, clock, onEmpty) {
    this.code = code;
    this.T = tuning;
    this.clock = clock;           // () => server time in seconds
    this.onEmpty = onEmpty;
    this.members = [];            // humans: { id, name, ws, joinedAt, kills, deaths }
    this.hostId = null;
    this.phase = 'lobby';
    this.cfg = { bots: Math.min(tuning.BotCount, MAX_PLAYERS - 1), map: 'Random' };
    this.chars = new Map();       // id -> { ch, bot?: BotBrain, human?: member, kills, deaths, name, respawnAt, seq }
    this.world = null;
    this.theme = null;
    this.matchStart = 0;
    this.timer = null;
    this.tickCount = 0;
    this.nextBotId = 1000;
    this.resultsUntil = 0;
  }

  // ------------------------------------------------------------------------------------------
  // Membership
  // ------------------------------------------------------------------------------------------
  humans() { return this.members.length; }

  add(member) {
    if (this.humans() >= MAX_PLAYERS) return 'full';
    member.joinedAt = this.clock() + Math.random() * 1e-6;
    member.room = this;
    this.members.push(member);
    if (!this.hostId) this.hostId = member.id;
    if (this.phase === 'game') {
      this.fitBots();
      this.addHumanChar(member);
      this.chars.get(member.id).waitingPick = true; // spawns once the gun is picked
      this.assignColors();
      this.sendStart(member, true);
    }
    this.broadcastRoom();
    return null;
  }

  remove(member) {
    const i = this.members.indexOf(member);
    if (i < 0) return;
    this.members.splice(i, 1);
    member.room = null;
    if (this.chars.has(member.id)) this.removeChar(member.id);
    if (this.hostId === member.id) {
      // The host role goes to whoever has been in the room longest.
      const next = [...this.members].sort((a, b) => a.joinedAt - b.joinedAt)[0];
      this.hostId = next ? next.id : null;
    }
    if (!this.members.length) { this.stop(); this.onEmpty(this); return; }
    if (this.phase === 'game') this.fitBots();
    this.broadcastRoom();
  }

  /** A player picks the gun for their next life (lobby, death screen, or before the first spawn). */
  setGun(member, id, ready) {
    member.gun = WEAPON_IDS.includes(id) ? id : DEFAULT_WEAPON;
    const c = this.chars.get(member.id);
    if (c) {
      c.gun = member.gun;
      if (ready && c.waitingPick) {
        c.waitingPick = false;
        if (c.ch.dead) this.respawn(c);
      }
    }
    this.broadcastRoom();
  }

  setConfig(member, cfg) {
    if (member.id !== this.hostId || this.phase !== 'lobby') return;
    if (Number.isFinite(+cfg.bots)) this.cfg.bots = Math.max(0, Math.min(MAX_PLAYERS - 1, Math.round(+cfg.bots)));
    if (cfg.map === 'Random' || THEMES.includes(cfg.map)) this.cfg.map = cfg.map;
    this.broadcastRoom();
  }

  // ------------------------------------------------------------------------------------------
  // Messaging
  // ------------------------------------------------------------------------------------------
  send(member, msg) {
    if (member.ws && member.ws.readyState === 1) member.ws.send(JSON.stringify(msg));
  }
  broadcast(msg, except = null) {
    const s = JSON.stringify(msg);
    for (const m of this.members) if (m !== except && m.ws && m.ws.readyState === 1) m.ws.send(s);
  }
  roomInfo() {
    const players = [];
    for (const m of this.members) {
      const c = this.chars.get(m.id);
      players.push({ id: m.id, name: m.name, bot: false, k: c ? c.kills : 0, d: c ? c.deaths : 0, gun: m.gun || DEFAULT_WEAPON, col: c ? c.color : -1 });
    }
    for (const [id, c] of this.chars) if (c.bot) players.push({ id, name: c.name, bot: true, k: c.kills, d: c.deaths, gun: c.gun, col: c.color });
    return { t: 'room', code: this.code, hostId: this.hostId, phase: this.phase, cfg: this.cfg, players,
      botsActive: this.botTarget(), theme: this.theme };
  }
  broadcastRoom() { this.broadcast(this.roomInfo()); }

  // ------------------------------------------------------------------------------------------
  // Match flow
  // ------------------------------------------------------------------------------------------
  botTarget() { return Math.max(0, Math.min(this.cfg.bots, MAX_PLAYERS - this.humans())); }

  start(member) {
    if (member.id !== this.hostId || this.phase !== 'lobby') return;
    this.theme = this.cfg.map === 'Random' ? THEMES[Math.floor(Math.random() * THEMES.length)] : this.cfg.map;
    this.world = new World(getMap(this.theme));
    this.matchStart = this.clock();
    this.world.setTime(0);
    this.phase = 'game';
    this.chars.clear();
    this.nextBotId = 1000;
    for (const m of this.members) this.addHumanChar(m);
    this.fitBots();
    this.assignColors();
    for (const m of this.members) this.sendStart(m);
    for (const c of this.chars.values()) this.respawn(c, true);
    this.broadcastRoom();
    this.stop();
    this.timer = setInterval(() => this.tick(), TICK * 1000);
  }

  stop() { if (this.timer) clearInterval(this.timer); this.timer = null; }

  matchTime() { return this.clock() - this.matchStart; }

  sendStart(m, pick = false) {
    this.send(m, { t: 'start', theme: this.theme, matchStart: this.matchStart, you: m.id, pick,
      walls: [...this.chars.values()].filter((c) => c.wall).map((c) => ({ id: c.ch.id, w: c.wall })) });
  }

  addHumanChar(m) {
    const ch = new Character(m.id, this.T);
    ch.dead = true;
    this.chars.set(m.id, { ch, human: m, name: m.name, kills: 0, deaths: 0, respawnAt: 0, seq: 0, wall: null, lastStateAt: 0,
      gun: m.gun || DEFAULT_WEAPON, color: 0, waitingPick: false });
  }

  addBot() {
    const id = this.nextBotId++;
    const ch = new Character(id, this.T);
    const used = new Set([...this.chars.values()].filter((c) => c.bot).map((c) => c.name));
    let n = 1;
    while (used.has(`Bot ${n}`)) n++;
    const entry = { ch, bot: null, name: `Bot ${n}`, kills: 0, deaths: 0, respawnAt: 0, seq: 0, wall: null, gun: DEFAULT_WEAPON, color: 0 };
    entry.bot = new BotBrain(ch, this.T);
    ch.autoTrigger = true;
    ch.onShot = (o, dirs) => this.handleShot(entry, o, dirs);
    ch.onWall = (w) => this.placeWall(entry, w);
    this.chars.set(id, entry);
    return entry;
  }

  /** Keep the bot count at the host's setting, never above 8 players in total. */
  fitBots() {
    if (this.phase !== 'game') return;
    const bots = [...this.chars.entries()].filter(([, c]) => c.bot);
    const want = this.botTarget();
    for (let i = bots.length - 1; i >= want; i--) this.removeChar(bots[i][0]);
    for (let i = bots.length; i < want; i++) this.respawn(this.addBot(), true);
    this.assignColors();
  }

  /** Eight colours: humans in joining order first, then bots. */
  assignColors() {
    const humans = [...this.chars.values()].filter((c) => c.human).sort((a, b) => a.human.joinedAt - b.human.joinedAt);
    const bots = [...this.chars.values()].filter((c) => c.bot).sort((a, b) => a.ch.id - b.ch.id);
    [...humans, ...bots].forEach((c, i) => { c.color = i % 8; });
  }

  removeChar(id) {
    const c = this.chars.get(id);
    if (!c) return;
    if (c.wall) { this.world.setWall(id, null); this.broadcast({ t: 'wall', id, w: null }); }
    this.chars.delete(id);
    this.broadcast({ t: 'gone', id });
  }

  pickSpawn() {
    const free = [];
    for (let i = 0; i < NUM_SPAWNS; i++) {
      const p = spawnPoint(i).loc;
      let busy = false;
      for (const c of this.chars.values()) if (!c.ch.dead && vdist2d(c.ch.pos, p) < 300) { busy = true; break; }
      if (!busy) free.push(i);
    }
    const i = free.length ? free[Math.floor(Math.random() * free.length)] : Math.floor(Math.random() * NUM_SPAWNS);
    return spawnPoint(i);
  }

  respawn(c, first = false) {
    if (c.waitingPick) return;
    if (c.bot) c.gun = WEAPON_IDS[Math.floor(Math.random() * WEAPON_IDS.length)]; // bots: random gun each life
    c.ch.setWeapon(c.gun);
    const s = this.pickSpawn();
    const now = this.matchTime();
    c.ch.spawn(s.loc, s.yaw, now);
    c.respawnAt = 0;
    if (c.bot) c.bot.reset();
    if (c.human) {
      c.seq++;
      this.send(c.human, { t: 'spawn', p: pack(s.loc), yaw: s.yaw, seq: c.seq, prot: c.ch.spawnProtEnd, gun: c.gun });
    }
    this.broadcast({ t: 'alive', id: c.ch.id });
    void first;
  }

  // ------------------------------------------------------------------------------------------
  // Messages from a human in the match
  // ------------------------------------------------------------------------------------------
  onState(m, s) {
    const c = this.chars.get(m.id);
    if (!c || this.phase !== 'game' || c.ch.dead) return;
    if ((s.tp | 0) !== c.seq) return; // position from before our last teleport
    const ch = c.ch;
    ch.pos = unpack(s.p);
    ch.vel = unpack(s.v || [0, 0, 0]);
    ch.yaw = +s.yaw || 0;
    ch.pitch = +s.pitch || 0;
    ch.crouched = !!s.cr;
    ch.sliding = !!s.sl;
    ch.drawing = !!s.dr;
    ch.grounded = !!s.g;
    ch.aim = s.ad ? 1 : 0;
    c.netReload = Math.max(0, Math.min(1, +s.rl || 0)); // animation only (reload gesture on other screens)
    c.netSprint = !!s.sp;
    c.lastStateAt = this.clock();
  }

  onShot(m, s) {
    const c = this.chars.get(m.id);
    if (!c || this.phase !== 'game' || c.ch.dead || !Array.isArray(s.d)) return;
    const W = c.ch.W;
    // Light rate limit: the gun's fire rate plus slack for network bunching.
    const now = this.clock();
    c.shotTimes = (c.shotTimes || []).filter((t) => now - t < 1);
    if (c.shotTimes.length > W.RPM / 60 * 1.5 + 4) return;
    c.shotTimes.push(now);
    let o = unpack(s.o);
    if (vdist(o, c.ch.eye()) > 150) o = c.ch.eye();
    const dirs = s.d.slice(0, Math.max(1, W.Pellets)).map((d) => vnorm(unpack(d))).filter((d) => d.x || d.y || d.z);
    if (dirs.length) this.handleShot(c, o, dirs);
  }

  onWall(m, w) {
    const c = this.chars.get(m.id);
    if (!c || this.phase !== 'game' || c.ch.dead) return;
    const sx = +w.sx, sy = +w.sy, th = Math.max(this.T.WallThickness, +w.th || 0);
    // Both corners are at most WallDrawDistance from the eye, so the block is at most 2D across.
    const maxSide = this.T.WallDrawDistance * 2 + 20;
    if (!(sx > 0 && sy > 0) || sx * sy < this.T.WallMinArea || sx > maxSide || sy > maxSide || th > maxSide) return;
    const cpos = unpack(w.c);
    // Both corners within reach of the eye: |c-e|^2 + |diag|^2/4 = (|A-e|^2+|B-e|^2)/2 <= reach^2.
    const reach = this.T.WallDrawDistance + 150, dc = vdist(cpos, c.ch.eye());
    const thd = th <= this.T.WallThickness ? 0 : th;
    if (dc * dc + (sx * sx + sy * sy + thd * thd) / 4 > reach * reach) return;
    this.placeWall(c, { c: cpos, sx, sy, thick: th, yaw: +w.yaw || 0 });
  }

  // ------------------------------------------------------------------------------------------
  // Rules
  // ------------------------------------------------------------------------------------------
  handleShot(c, o, dirs) {
    const T = this.T;
    const shooter = c.ch;
    const W = shooter.W;
    shooter.spawnProtEnd = -1; // firing ends spawn protection
    const ends = [], kinds = [];
    const hits = new Map(); // victim entry -> { dmg, head }
    for (const d of dirs) {
      const seg = vscale(d, T.Range);
      const end = vadd(o, seg);
      const wh = this.world.raycast(o, end);
      let best = wh ? { t: wh.t, kind: wh.shape.kind === 'wall' ? 'wall' : 'map' } : null;
      let victim = null;
      for (const v of this.chars.values()) {
        if (v === c || v.ch.dead) continue;
        const h = v.ch.rayHit(o, seg);
        if (h && (!best || h.t < best.t)) { best = { t: h.t, kind: 'char', part: h.part }; victim = v; }
      }
      ends.push(pack(best ? vadd(o, vscale(seg, best.t)) : end));
      kinds.push(best ? best.kind[0] : 'n');
      if (victim) {
        const h = hits.get(victim) || { dmg: 0, head: false };
        h.dmg += damageFor(W, best.part);
        h.head = h.head || best.part === 'head';
        hits.set(victim, h);
      }
    }
    this.broadcast({ t: 'fx', id: shooter.id, e: ends, k: kinds.join('') }, c.human || null);
    for (const [v, h] of hits) this.applyHit(v, h.dmg, h.head, c);
  }

  applyHit(v, dmg, head, attacker) {
    const now = this.matchTime();
    if (v.ch.dead || v.ch.isSpawnProtected(now)) return;
    v.ch.health -= dmg;
    if (attacker.human) this.send(attacker.human, { t: 'hit', head: head ? 1 : 0 });
    if (v.human) this.send(v.human, { t: 'dmg', hp: Math.max(0, v.ch.health), from: attacker.ch.id });
    if (v.bot) v.bot.onDamaged(attacker.ch, now);
    if (v.ch.health <= 0) this.kill(v, attacker, head);
  }

  kill(v, killer, head) {
    v.ch.dead = true;
    v.ch.health = 0;
    v.ch.drawing = false;
    v.ch.wantsFire = false;
    v.deaths++;
    if (killer && killer !== v) killer.kills++;
    // The owner's wall disappears on death.
    if (v.wall) { v.wall = null; this.world.setWall(v.ch.id, null); this.broadcast({ t: 'wall', id: v.ch.id, w: null }); }
    v.respawnAt = this.clock() + this.T.RespawnDelay;
    this.broadcast({ t: 'kill', killer: killer ? killer.ch.id : null, victim: v.ch.id, head: head ? 1 : 0,
      kn: killer ? killer.name : '?', vn: v.name, respawnIn: this.T.RespawnDelay });
    this.broadcastRoom();
    if (killer && killer.kills >= this.T.KillsToWin) this.endMatch(killer);
  }

  placeWall(c, w) {
    const T = this.T;
    const wall = { c: w.c, sx: w.sx, sy: w.sy, yaw: w.yaw, thick: w.thick ?? T.WallThickness };
    c.wall = wall;
    this.world.setWall(c.ch.id, wall); // replaces the old wall (one per player)
    this.broadcast({ t: 'wall', id: c.ch.id, w: { c: pack(wall.c), sx: r1(wall.sx), sy: r1(wall.sy), yaw: r1(wall.yaw), thick: r1(wall.thick) } });
    // Anyone standing where the wall appears (including the drawer) is pushed out of it.
    const probe = makeBox(wall.c, v3(wall.thick + 2, wall.sx, wall.sy), [0, wall.yaw, 0]);
    const normal = rotAxes(0, wall.yaw, 0).x;
    for (const o of this.chars.values()) {
      if (o.ch.dead) continue;
      if (!capsuleVsShape(probe, o.ch.pos, o.ch.half, SHAPE.radius)) continue;
      const side = vdot(vsub(o.ch.pos, wall.c), normal);
      const dir = o === c ? -1 : side >= 0 ? 1 : -1;
      const clear = wall.thick / 2 + SHAPE.radius + 2;
      const target = vadd(o.ch.pos, vscale(normal, dir * clear - side));
      o.ch.pos = target;
      if (o.human) {
        o.seq++;
        this.send(o.human, { t: 'push', p: pack(target), seq: o.seq });
      }
    }
  }

  endMatch(winner) {
    this.phase = 'results';
    this.resultsUntil = this.clock() + this.T.ResultsSeconds;
    const ranking = [...this.chars.values()].map((c) => ({ id: c.ch.id, name: c.name, bot: !!c.bot, k: c.kills, d: c.deaths }))
      .sort((a, b) => b.k - a.k || a.d - b.d);
    this.broadcast({ t: 'results', winner: winner.ch.id, wn: winner.name, ranking, seconds: this.T.ResultsSeconds });
    this.broadcastRoom();
  }

  backToLobby() {
    this.phase = 'lobby';
    this.stop();
    this.chars.clear();
    this.world = null;
    this.theme = null;
    this.broadcast({ t: 'lobby' });
    this.broadcastRoom();
  }

  // ------------------------------------------------------------------------------------------
  // Server tick: bots, respawns, snapshots
  // ------------------------------------------------------------------------------------------
  tick() {
    const now = this.clock();
    if (this.phase === 'results') {
      if (now >= this.resultsUntil) this.backToLobby();
      return;
    }
    if (this.phase !== 'game') return;
    const mt = this.matchTime();
    this.world.setTime(mt);
    const all = [...this.chars.values()];
    const chars = all.map((c) => c.ch);
    for (const c of all) {
      if (c.ch.dead) {
        if (c.respawnAt && now >= c.respawnAt) this.respawn(c);
        continue;
      }
      if (c.bot) {
        c.bot.think(TICK, mt, chars, this.world);
        c.ch.tick(TICK, mt, this.world);
        if (c.ch.pos.z < -2000) this.kill(c, null, false); // safety net: fell out of the world
      }
    }
    if (++this.tickCount % SNAP_EVERY === 0) this.sendSnapshot(mt);
  }

  sendSnapshot(mt) {
    const list = [];
    for (const c of this.chars.values()) {
      const ch = c.ch;
      list.push({
        id: ch.id, p: pack(ch.pos), y: r1(ch.yaw), pi: r1(ch.pitch), cr: ch.crouched ? 1 : 0, sl: ch.sliding ? 1 : 0,
        dr: ch.drawing ? 1 : 0, dead: ch.dead ? 1 : 0, pr: ch.isSpawnProtected(mt) ? 1 : 0, hp: Math.max(0, Math.round(ch.health)),
        fire: ch.wantsFire ? 1 : 0, w: c.gun, col: c.color, ad: ch.aim > 0.5 ? 1 : 0,
        // For the character animation on the other screens: velocity, on the ground, sprinting, reload progress.
        v: [Math.round(ch.vel.x), Math.round(ch.vel.y), Math.round(ch.vel.z)], g: ch.grounded ? 1 : 0,
        sp: (c.human ? c.netSprint : ch.isSprinting()) ? 1 : 0,
        rl: c.human ? (c.netReload || 0) : Math.round(ch.reloadProgress(mt) * 100) / 100,
      });
    }
    this.broadcast({ t: 'snap', mt: Math.round(mt * 1000) / 1000, c: list });
  }
}
