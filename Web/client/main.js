// App: home -> waiting room -> match -> results. Owns the WebSocket, the local player (simulated
// here, reported to the server), interpolation of everyone else, and the frame loop.

import { Renderer, THREE } from './render.js';
import { Controls, isTouchDevice } from './input.js';
import { Hud } from './hud.js';
import { Settings } from './settings.js';
import { Character } from './shared/character.js';
import { World } from './shared/physics.js';
import { getMap, THEME_NAMES } from './shared/maps.js';
import { DEFAULT_TUNING, SHAPE } from './shared/tuning.js';
import { v3, vadd, vscale, vsub, vlerp, normAxis } from './shared/math.js';
import { WEAPON_IDS, DEFAULT_WEAPON } from './shared/weapons.js';
import { LocalLink, loadLocalTuning } from './local.js';

const $ = (id) => document.getElementById(id);
const screens = ['home', 'lobby', 'loading', 'paused', 'results', 'rotate'];
function show(...ids) { for (const s of screens) $(s).classList.toggle('hidden', !ids.includes(s)); }
const unpack = (a) => v3(a[0], a[1], a[2]);
const pack = (p) => [Math.round(p.x * 10) / 10, Math.round(p.y * 10) / 10, Math.round(p.z * 10) / 10];
const INTERP_DELAY = 0.1; // seconds behind the newest snapshot

class App {
  constructor() {
    this.T = { ...DEFAULT_TUNING };
    this.touch = isTouchDevice();
    this.renderer = new Renderer($('view'), this.touch);
    this.hud = new Hud($('hud'));
    this.controls = new Controls($('view'), this);
    this.settings = new Settings(this); // gear button: key bindings / touch layout
    this.ws = null;          // WebSocket to the home server (null when there is none)
    this.link = null;        // what send() talks to: the WebSocket, or a LocalLink in offline mode
    this.offline = false;    // single-player mode running entirely in this browser
    this.hasServer = false;
    this.netId = null;
    this.netT = null;
    this.myId = null;
    this.room = null;
    this.active = false;     // in a match with the 3D view running
    this.paused = false;
    this.me = null;
    this.world = null;
    this.remotes = new Map(); // id -> { snaps: [{t, pos, yaw, pitch, cr, dead, pr}], last }
    this.messages = [];
    this.offset = 0;          // server time - local time
    this.ping = null;
    this.seq = 0;
    this.lastSend = 0;
    this.lastDamaged = -10;
    this.hitTime = -10;
    this.hitHead = false;
    this.killedBy = '';
    this.respawnAt = 0;
    this.eyeZ = SHAPE.eyeStand;
    this.loadingTheme = null;
    this.gun = WEAPON_IDS.includes(localStorage.getItem('bas_gun')) ? localStorage.getItem('bas_gun') : DEFAULT_WEAPON;
    this.setupUi();
    this.connect();
    requestAnimationFrame((t) => this.frame(t));
  }

  // ---------------------------------------------------------------------------------------
  // Clock: server time estimate (seconds)
  // ---------------------------------------------------------------------------------------
  wall() { return performance.now() / 1000; }
  serverNow() { return this.wall() + this.offset; }
  now() { return this.serverNow() - this.matchStart; } // match time

  // ---------------------------------------------------------------------------------------
  // Network
  // ---------------------------------------------------------------------------------------
  connect() {
    // A copy of the game on a plain web host (no game server) only offers single-player.
    if (window.BAS_OFFLINE_ONLY) { $('onlineBox').classList.add('hidden'); $('netState').textContent = ''; return; }
    if (!/^https?:$/.test(location.protocol) || /[?&]offline=1/.test(location.search)) { this.setServer(false, true); return; }
    const proto = location.protocol === 'https:' ? 'wss' : 'ws';
    if (!this.hasServer) $('netState').textContent = '連線中…';
    let ws;
    try { ws = new WebSocket(`${proto}://${location.host}`); } catch { this.setServer(false, true); return; }
    this.ws = ws;
    let opened = false;
    ws.onopen = () => {
      opened = true;
      this.setServer(true);
      if (!this.offline) this.link = ws;
      this.pingTimer = setInterval(() => this.netSend({ t: 'ping', ct: this.wall() }), 1000);
      this.netSend({ t: 'ping', ct: this.wall() });
    };
    ws.onmessage = (e) => {
      const m = JSON.parse(e.data);
      if (m.t === 'welcome') { this.netId = m.id; this.netT = m.tuning; }
      if (!this.offline) this.onMessage(m);
    };
    ws.onclose = () => {
      clearInterval(this.pingTimer);
      if (this.link === ws) this.link = null;
      this.ws = null;
      this.setServer(false, !opened && !this.everConnected);
      if (this.room && !this.offline) this.leaveToHome('和伺服器的連線中斷了');
      // A page that never reached a game server is a static copy: don't keep knocking.
      if (opened || this.everConnected) setTimeout(() => this.connect(), 3000);
    };
  }

  /** Show or hide the online buttons. noServerHere: this page was not served by the game server. */
  setServer(up, noServerHere = false) {
    this.hasServer = up;
    if (up) this.everConnected = true;
    $('onlineBox').classList.toggle('disabled', !up);
    $('netState').textContent = up ? '' : noServerHere
      ? '這個網址沒有連線伺服器，只能單人練習'
      : '和伺服器的連線中斷，重試中…（單人練習照樣可以玩）';
  }

  netSend(m) { if (this.ws && this.ws.readyState === 1) this.ws.send(JSON.stringify(m)); }
  send(m) { if (this.link && this.link.readyState === 1) this.link.send(JSON.stringify(m)); }

  /** Single-player: run the room in this browser and talk to it instead of the server. */
  async startOffline(name) {
    $('homeErr').textContent = '';
    const tuning = await loadLocalTuning();
    if (this.link && this.link !== this.ws) this.link.close();
    const link = new LocalLink(tuning);
    link.onmessage = (e) => this.onMessage(JSON.parse(e.data));
    this.offline = true;
    this.link = link;
    this.offset = 0; this.ping = null; this.bestRtt = null;
    this.pingTimer2 = setInterval(() => this.send({ t: 'ping', ct: this.wall() }), 1000);
    this.send({ t: 'create', name, gun: this.gun });
  }

  stopOffline() {
    if (!this.offline) return;
    this.frozenAt = null;
    clearInterval(this.pingTimer2);
    if (this.link) this.link.close();
    this.offline = false;
    this.link = this.ws && this.ws.readyState === 1 ? this.ws : null;
    this.ping = null; this.bestRtt = null;
    if (this.netId != null) { this.myId = this.netId; this.T = { ...DEFAULT_TUNING, ...this.netT }; this.renderPickers(); }
  }

  onMessage(m) {
    switch (m.t) {
      case 'welcome':
        this.myId = m.id;
        this.T = { ...DEFAULT_TUNING, ...m.tuning };
        if (this.renderPickers) this.renderPickers();
        this.offset = m.st - this.wall();
        break;
      case 'pong': {
        if (this.frozenAt != null) break; // the local clock is stopped
        const rtt = this.wall() - m.ct;
        this.ping = this.ping == null ? rtt * 1000 : this.ping * 0.8 + rtt * 200;
        const off = m.st + rtt / 2 - this.wall();
        // Smoothly follow the best (lowest-latency) estimate.
        if (this.bestRtt == null || rtt < this.bestRtt * 1.3) { this.bestRtt = Math.min(this.bestRtt ?? rtt, rtt); this.offset = this.offset * 0.7 + off * 0.3; }
        break;
      }
      case 'err': $('homeErr').textContent = m.msg; break;
      case 'room': this.onRoom(m); break;
      case 'left': break;
      case 'start': this.onStart(m); break;
      case 'lobby': this.endMatchView(); break;
      case 'spawn': this.onSpawn(m); break;
      case 'push': this.onPush(m); break;
      case 'snap': this.onSnap(m); break;
      case 'wall': this.onWall(m.id, m.w); break;
      case 'gone': this.remotes.delete(m.id); this.renderer.removeChar(m.id); break;
      case 'alive': break;
      case 'fx': this.onFx(m); break;
      case 'fxo': break; // we already drew our own tracer
      case 'hit': this.hitTime = this.wall(); this.hitHead = !!m.head; break;
      case 'dmg': if (this.me) { this.me.health = m.hp; this.lastDamaged = this.wall(); } break;
      case 'kill': this.onKill(m); break;
      case 'results': this.onResults(m); break;
      default: break;
    }
  }

  // ---------------------------------------------------------------------------------------
  // Home / waiting room UI
  // ---------------------------------------------------------------------------------------
  setupUi() {
    const saved = localStorage.getItem('bas_name') || '';
    $('name').value = saved;
    const name = () => {
      const n = $('name').value.trim().slice(0, 12);
      localStorage.setItem('bas_name', n);
      return n;
    };
    $('btnCreate').onclick = () => {
      if (!name()) { $('homeErr').textContent = '請先輸入名字'; return; }
      $('homeErr').textContent = '';
      if (!this.hasServer) { $('homeErr').textContent = '目前沒有連線伺服器，請用「單人練習」'; return; }
      this.send({ t: 'create', name: name(), gun: this.gun });
    };
    $('btnSolo').onclick = () => this.startOffline(name() || '玩家');
    const join = () => {
      if (!name()) { $('homeErr').textContent = '請先輸入名字'; return; }
      const code = $('code').value.trim();
      if (!/^\d{4,5}$/.test(code)) { $('homeErr').textContent = '請輸入 4 位數房號'; return; }
      $('homeErr').textContent = '';
      if (!this.hasServer) { $('homeErr').textContent = '目前沒有連線伺服器，請用「單人練習」'; return; }
      this.send({ t: 'join', code, name: name(), gun: this.gun });
    };
    $('btnJoin').onclick = join;
    $('code').addEventListener('keydown', (e) => { if (e.key === 'Enter') join(); });
    const params = new URLSearchParams(location.search);
    if (params.get('room')) $('code').value = params.get('room');
    $('btnLeave').onclick = () => { this.send({ t: 'leave' }); this.leaveToHome(); };
    $('btnQuit').onclick = () => { this.send({ t: 'leave' }); this.leaveToHome(); };
    $('btnResume').onclick = () => {
      this.onPause(false);
      $('view').requestPointerLock?.();
    };
    $('botCount').onchange = () => this.send({ t: 'cfg', bots: +$('botCount').value });
    $('mapSel').onchange = () => this.send({ t: 'cfg', map: $('mapSel').value });
    $('btnStart').onclick = () => this.send({ t: 'start' });
    $('btnGo').onclick = () => {
      this.send({ t: 'gun', id: this.gun, ready: 1 });
      $('btnGo').classList.add('hidden');
      $('deathPick').classList.add('hidden');
      if (!this.touch) $('view').requestPointerLock?.();
    };
    this.renderPickers();
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.setFrozen(true);
      else if (!this.paused) this.setFrozen(false);
    });
    const orient = () => this.checkOrientation();
    window.addEventListener('resize', orient);
    show('home');
  }

  /** Gun buttons for the waiting room and the death screen. */
  renderPickers() {
    const W = this.T.Weapons;
    for (const [boxId, small] of [['lobbyGuns', false], ['deathGuns', true]]) {
      const box = $(boxId);
      box.innerHTML = '';
      WEAPON_IDS.forEach((id, i) => {
        const w = W[id];
        const b = document.createElement('button');
        b.dataset.gun = id;
        const key = i < 9 ? String(i + 1) : i === 9 ? '0' : '-';
        const mode = w.Mode === 'Auto' ? '全自動' : w.Mode === 'Burst' ? `${w.BurstCount} 連發` : '單發';
        const dmg = w.Pellets > 1 ? `${w.Pellets}×${w.Damage}` : String(w.Damage);
        b.innerHTML = `${small && !this.touch ? `<span class="key">${key}</span>` : ''}<b></b><small></small>`;
        b.querySelector('b').textContent = w.Name;
        b.querySelector('small').textContent = small ? `${w.Class}` : `${w.Class}・${mode}・傷害 ${dmg}・彈匣 ${w.Mag}`;
        b.onclick = (e) => { e.stopPropagation(); this.pickGun(id); };
        box.appendChild(b);
      });
    }
    this.markPicked();
  }

  markPicked() {
    for (const b of document.querySelectorAll('.gunpick button')) b.classList.toggle('sel', b.dataset.gun === this.gun);
  }

  pickGun(id) {
    if (!WEAPON_IDS.includes(id)) return;
    this.gun = id;
    localStorage.setItem('bas_gun', id);
    this.markPicked();
    this.send({ t: 'gun', id });
  }

  showDeathPick(firstSpawn) {
    $('deathPickTitle').textContent = firstSpawn ? '選好槍之後按「出發」' : (this.touch ? '下一條命用哪把槍？' : '下一條命用哪把槍？（數字鍵 1～0、- 也可以選）');
    $('btnGo').classList.toggle('hidden', !firstSpawn);
    $('deathPick').classList.remove('hidden');
    this.markPicked();
  }

  checkOrientation() {
    const portrait = this.touch && window.innerHeight > window.innerWidth;
    $('rotate').classList.toggle('hidden', !(portrait && this.active));
  }

  onRoom(m) {
    const first = !this.room;
    this.room = m;
    if (first && !this.offline) try { history.replaceState(null, '', `?room=${m.code}`); } catch { /* sandboxed page */ }
    $('roomCode').textContent = m.code;
    $('codeBox').classList.toggle('hidden', this.offline);
    $('soloTitle').classList.toggle('hidden', !this.offline);
    const isHost = m.hostId === this.myId;
    const ul = $('players');
    ul.innerHTML = '';
    const humans = m.players.filter((p) => !p.bot);
    for (const p of humans) {
      const li = document.createElement('li');
      if (p.id === this.myId) li.className = 'me';
      li.textContent = p.name;
      const tags = document.createElement('span');
      if (p.id === m.hostId) { const t = document.createElement('span'); t.className = 'tag'; t.textContent = '房主'; tags.appendChild(t); }
      li.appendChild(tags);
      ul.appendChild(li);
    }
    const botsShown = m.phase === 'lobby' ? Math.min(m.cfg.bots, 8 - humans.length) : m.players.filter((p) => p.bot).length;
    if (botsShown > 0) {
      const li = document.createElement('li');
      li.innerHTML = `<span>機器人 × ${botsShown}</span><span><span class="tag bot">電腦</span></span>`;
      ul.appendChild(li);
    }
    const sel = $('botCount');
    if (sel.options.length !== 8) {
      sel.innerHTML = '';
      for (let i = 0; i <= 7; i++) { const o = document.createElement('option'); o.value = i; o.textContent = String(i); sel.appendChild(o); }
    }
    sel.value = String(m.cfg.bots);
    $('mapSel').value = m.cfg.map;
    $('hostCtl').classList.toggle('hidden', !isHost);
    const mapName = m.cfg.map === 'Random' ? '隨機' : THEME_NAMES[m.cfg.map];
    $('guestInfo').textContent = this.offline ? `你 + ${botsShown} 個機器人，全部在這台裝置上跑，不用網路` : isHost
      ? `人數上限 8 人；機器人會自動讓位給真人（目前 ${humans.length} 人 + ${botsShown} 個機器人）`
      : `等待房主開始…（地圖：${mapName}，機器人 ${m.cfg.bots} 個）`;
    if (m.phase === 'lobby' && !this.active && this.loadingTheme == null) show('lobby');
  }

  leaveToHome(msg) {
    this.endMatchView();
    this.room = null;
    this.stopOffline();
    try { history.replaceState(null, '', location.pathname + (/[?&]offline=1/.test(location.search) ? '?offline=1' : '')); } catch { /* sandboxed page */ }
    $('homeErr').textContent = msg || '';
    show('home');
  }

  // ---------------------------------------------------------------------------------------
  // Match lifecycle
  // ---------------------------------------------------------------------------------------
  async onStart(m) {
    this.matchStart = m.matchStart;
    this.theme = m.theme;
    this.loadingTheme = m.theme;
    show('loading');
    $('loadText').textContent = `載入地圖：${THEME_NAMES[m.theme]}…`;
    const map = getMap(m.theme);
    this.world = new World(map);
    this.me = new Character(this.myId, this.T);
    this.me.dead = true;
    this.me.setWeapon(this.gun);
    this.me.onShot = (o, dirs) => this.onMyShot(o, dirs);
    this.me.onWall = (w) => this.send({ t: 'wall', c: pack(w.c), sx: w.sx, sy: w.sy, th: w.thick, yaw: w.yaw });
    this.me.onMessage = (text, color) => this.addMessage(text, color);
    this.remotes.clear();
    this.pendingWalls = m.walls || [];
    this.kills = 0; this.deaths = 0;
    try {
      await this.renderer.buildMap(map, (f) => { $('loadText').textContent = `載入地圖：${THEME_NAMES[m.theme]}… ${Math.round(f * 100)}%`; });
    } catch (e) {
      console.error(e);
      $('loadText').textContent = '地圖載入失敗，請重新整理頁面';
      return;
    }
    if (this.loadingTheme !== m.theme) return; // left meanwhile
    this.loadingTheme = null;
    this.renderer.setFov(this.T.FieldOfView);
    for (const w of this.pendingWalls) this.onWall(w.id, w.w);
    if (this.pendingSpawn) { this.onSpawn(this.pendingSpawn); this.pendingSpawn = null; }
    this.active = true;
    if (m.pick) this.showDeathPick(true);
    this.controls.resetTouch();
    show();
    this.checkOrientation();
    this.addMessage(`地圖：${THEME_NAMES[m.theme]}　先拿到 ${this.T.KillsToWin} 殺的人獲勝`, '#ffd94d');
    if (!this.touch) this.onPause(true);
    else this.requestFullscreen();
  }

  requestFullscreen() {
    const el = document.documentElement;
    if (!document.fullscreenElement && el.requestFullscreen) el.requestFullscreen({ navigationUI: 'hide' }).catch(() => {});
    try { screen.orientation?.lock?.('landscape').catch(() => {}); } catch { /* not supported */ }
  }

  onPause(p) {
    if (!this.active || this.touch) return;
    this.paused = p;
    $('paused').classList.toggle('hidden', !p);
    if (p) this.controls.releaseAll();
    this.setFrozen(p);
  }

  /** Single-player only: stop the match clock while paused or while the page is in the background. */
  setFrozen(on) {
    if (!this.offline || !this.link || !this.link.freeze) return;
    if (on && this.frozenAt == null) { this.frozenAt = this.wall(); this.link.freeze(true); }
    else if (!on && this.frozenAt != null) {
      this.offset -= this.wall() - this.frozenAt; // match time picks up where it stopped
      this.frozenAt = null;
      this.link.freeze(false);
    }
  }

  endMatchView() {
    this.active = false;
    this.paused = false;
    this.loadingTheme = null;
    this.me = null;
    this.world = null;
    this.remotes.clear();
    if (document.pointerLockElement) document.exitPointerLock();
    if (this.room) show('lobby');
  }

  onSpawn(m) {
    if (!this.me || this.loadingTheme) { this.pendingSpawn = m; return; }
    const me = this.me;
    me.setWeapon(m.gun || this.gun);
    me.spawn(unpack(m.p), m.yaw, this.now());
    $('deathPick').classList.add('hidden');
    $('btnGo').classList.add('hidden');
    me.spawnProtEnd = m.prot;
    this.seq = m.seq;
    this.eyeZ = SHAPE.eyeStand;
  }

  onPush(m) {
    if (!this.me) return;
    this.me.pos = unpack(m.p);
    this.me.vel.x = 0; this.me.vel.y = 0;
    this.seq = m.seq;
  }

  onSnap(m) {
    const t = m.mt;
    for (const c of m.c) {
      if (c.id === this.myId) {
        if (this.me) {
          if (!this.me.dead) this.me.health = c.hp;
          if (!c.pr && this.me.spawnProtEnd > this.now()) this.me.spawnProtEnd = -1;
        }
        continue;
      }
      let r = this.remotes.get(c.id);
      if (!r) { r = { snaps: [] }; this.remotes.set(c.id, r); }
      r.snaps.push({ t, pos: unpack(c.p), yaw: c.y, pitch: c.pi, cr: !!c.cr, dead: !!c.dead, pr: !!c.pr, w: c.w, col: c.col, ad: !!c.ad,
        vel: c.v ? unpack(c.v) : null, g: c.g == null ? 1 : c.g, sl: !!c.sl, sp: !!c.sp, rl: c.rl || 0 });
      if (r.snaps.length > 30) r.snaps.shift();
    }
  }

  /** Interpolated state of a remote character at match time t. */
  remoteState(r, t) {
    const s = r.snaps;
    if (!s.length) return null;
    if (t <= s[0].t) return s[0];
    for (let i = s.length - 1; i >= 0; i--) {
      if (s[i].t <= t) {
        const a = s[i], b = s[i + 1];
        if (!b || a.dead || b.dead) return a;
        const k = (t - a.t) / Math.max(1e-3, b.t - a.t);
        const pos = vlerp(a.pos, b.pos, k);
        // Crouch changes move the capsule centre (feet stay): interpolate the feet so the body does not pop.
        if (a.cr !== b.cr) {
          const ha = a.cr ? SHAPE.crouchHalf : SHAPE.standHalf, hb = b.cr ? SHAPE.crouchHalf : SHAPE.standHalf;
          pos.z = (a.pos.z - ha) + ((b.pos.z - hb) - (a.pos.z - ha)) * k + hb;
        }
        return { pos, yaw: a.yaw + normAxis(b.yaw - a.yaw) * k, pitch: a.pitch + (b.pitch - a.pitch) * k, cr: b.cr, dead: false, pr: b.pr, w: b.w, col: b.col, ad: b.ad,
          vel: a.vel && b.vel ? vlerp(a.vel, b.vel, k) : null, g: b.g, sl: b.sl, sp: b.sp, rl: b.rl ? a.rl + (b.rl - a.rl) * k : 0 };
      }
    }
    return s[s.length - 1];
  }

  onWall(id, w) {
    if (!this.world) return;
    const wall = w ? { c: unpack(w.c), sx: w.sx, sy: w.sy, yaw: w.yaw, thick: w.thick } : null;
    this.world.setWall(id, wall);
    if (!this.loadingTheme) this.renderer.setWall(id, wall);
    else if (wall) this.pendingWalls.push({ id, w });
  }

  onKill(m) {
    const now = this.wall();
    if (m.victim === this.myId && this.me) {
      this.me.dead = true;
      this.me.health = 0;
      this.me.cancelDraw();
      this.me.inputStopFire();
      this.killedBy = m.kn;
      this.respawnAt = now + m.respawnIn;
      this.showDeathPick(false);
    }
    if (m.killer === this.myId && m.victim !== this.myId) this.addMessage(`擊殺 ${m.vn}${m.head ? '（爆頭）' : ''}`, '#ffd94d');
    const r = this.remotes.get(m.victim);
    if (r && this.renderer.scene) {
      const st = this.remoteState(r, this.now() - INTERP_DELAY);
      if (st) this.renderer.puff(st.pos, 0xf26b1f, 90, 0.35, now);
      r.snaps.push({ ...(r.snaps[r.snaps.length - 1] || {}), t: this.now(), dead: true });
    }
  }

  onResults(m) {
    this.active = false;
    if (document.pointerLockElement) document.exitPointerLock();
    $('paused').classList.add('hidden');
    $('winner').textContent = `${m.wn} 獲勝！`;
    const tbl = $('ranking');
    tbl.innerHTML = '<tr><th>名次</th><th>玩家</th><th>擊殺</th><th>死亡</th></tr>';
    m.ranking.forEach((p, i) => {
      const tr = document.createElement('tr');
      if (p.id === this.myId) tr.className = 'me';
      if (p.id === m.winner) tr.classList.add('win');
      tr.innerHTML = `<td>${i + 1}</td><td></td><td>${p.k}</td><td>${p.d}</td>`;
      tr.children[1].textContent = p.name + (p.bot ? '（電腦）' : '');
      tbl.appendChild(tr);
    });
    this.resultsEnd = this.wall() + m.seconds;
    show('results');
  }

  addMessage(text, color = '#fff') {
    this.messages.push({ text, color, time: this.wall() });
    if (this.messages.length > 6) this.messages.shift();
  }

  // ---------------------------------------------------------------------------------------
  // Shooting and walls (local player)
  // ---------------------------------------------------------------------------------------
  drawWall() {
    if (!this.me) return;
    this.me.inputDrawWall(this.now());
  }
  drawWallRelease() {
    if (!this.me) return;
    this.me.inputDrawWallRelease(this.now());
  }

  onMyShot(o, dirs) {
    const T = this.T;
    const tt = this.now() - INTERP_DELAY;
    const tmp = this.proxy || (this.proxy = new Character(-1, T));
    const targets = [];
    for (const r of this.remotes.values()) {
      const st = this.remoteState(r, tt);
      if (st && !st.dead) targets.push(st);
    }
    const w = this.wall();
    const muzzle = this.renderer.muzzleFP();
    for (const d of dirs) {
      // Predict each impact locally for instant feedback; the server decides the real hit.
      const seg = vscale(d, T.Range);
      const end = vadd(o, seg);
      const wh = this.world.raycast(o, end);
      let best = wh ? { t: wh.t, kind: wh.shape.kind === 'wall' ? 'wall' : 'map' } : null;
      for (const st of targets) {
        tmp.pos = st.pos; tmp.yaw = st.yaw; tmp.crouched = st.cr; tmp.dead = false;
        const h = tmp.rayHit(o, seg);
        if (h && (!best || h.t < best.t)) best = { t: h.t, kind: 'char' };
      }
      const hit = best ? vadd(o, vscale(seg, best.t)) : end;
      this.renderer.tracer(muzzle, hit, w);
      if (best) this.impact(hit, best.kind, w);
    }
    const r5 = (x) => Math.round(x * 1e5) / 1e5;
    this.send({ t: 'shot', o: pack(o), d: dirs.map((d) => [r5(d.x), r5(d.y), r5(d.z)]) });
  }

  impact(at, kind, w) {
    if (kind === 'char') this.renderer.puff(at, 0xff1a0d, 8, 0.12, w);
    else if (kind === 'wall') this.renderer.puff(at, 0x4de6ff, 12, 0.2, w);
    else this.renderer.puff(at, 0xe6cc99, 6, 0.12, w);
  }

  onFx(m) {
    if (!this.active) return;
    const r = this.remotes.get(m.id);
    const w = this.wall();
    const ends = (m.e || []).map(unpack);
    const kinds = { c: 'char', w: 'wall', m: 'map', n: 'none' };
    this.renderer.charFired(m.id); // recoil kick on their model
    let muzzle = null;
    if (r) {
      const st = this.remoteState(r, this.now() - INTERP_DELAY);
      if (st && !st.dead) muzzle = this.renderer.muzzleOf(m.id) || st.pos;
    }
    ends.forEach((end, i) => {
      if (muzzle) this.renderer.tracer(muzzle, end, w);
      const k = kinds[(m.k || '')[i]] || 'none';
      if (k !== 'none') this.impact(end, k, w);
    });
  }

  // ---------------------------------------------------------------------------------------
  // Frame
  // ---------------------------------------------------------------------------------------
  frame(ts) {
    requestAnimationFrame((t) => this.frame(t));
    const wall = this.wall();
    const dt = Math.min(0.1, this.lastFrame ? wall - this.lastFrame : 1 / 60);
    this.lastFrame = wall;

    if (!this.active || !this.world) {
      this.hud.clear();
      if (this.resultsEnd && $('results').classList.contains('hidden') === false) {
        $('resultsHint').textContent = `${Math.max(0, Math.ceil(this.resultsEnd - wall))} 秒後回到等待室`;
      }
      return;
    }

    // Single-player paused: time stands still, the scene is still drawn.
    const frozen = this.frozenAt != null;
    const now = frozen ? this.frozenAt + this.offset - this.matchStart : this.now();
    this.world.setTime(now);
    const me = this.me;
    if (!this.paused) this.controls.apply();
    if (me && !me.dead && !frozen) {
      me.tick(dt, now, this.world);
      if (me.pos.z < -2000) { me.pos = v3(0, 0, 400); me.vel = v3(); } // never fall forever
    }

    // Report our state ~30 times a second.
    if (me && !me.dead && !frozen && wall - this.lastSend > 1 / 30) {
      this.lastSend = wall;
      this.send({ t: 'st', tp: this.seq, p: pack(me.pos), v: pack(me.vel), yaw: Math.round(me.yaw * 10) / 10,
        pitch: Math.round(me.pitch * 10) / 10, rl: Math.round(me.reloadProgress(now) * 100) / 100, sp: me.isSprinting() ? 1 : 0, cr: me.crouched ? 1 : 0, sl: me.sliding ? 1 : 0, dr: me.drawing ? 1 : 0, g: me.grounded ? 1 : 0, ad: me.aim > 0.5 ? 1 : 0 });
    }

    // View.
    const R = this.renderer;
    R.updateMovers(now);
    const tt = now - INTERP_DELAY;
    for (const [id, r] of this.remotes) {
      const st = this.remoteState(r, tt);
      if (st) {
        const W = st.w && this.T.Weapons[st.w];
        R.placeChar(id, { pos: st.pos, yaw: st.yaw, pitch: st.pitch, crouched: st.cr, dead: st.dead, prot: st.pr, gun: st.w, col: st.col,
          vel: st.vel, g: st.g, sl: st.sl, ad: st.ad, sp: st.sp, rl: st.rl, rlT: W ? W.Reload : 2 }, wall);
      }
    }
    if (me) {
      // Smooth the eye when crouching / standing (UE FInterpTo speed 14).
      const target = me.eyeOffset;
      const k = 1 - Math.exp(-14 * dt);
      const prevHalf = this.prevHalf ?? me.half;
      if (prevHalf !== me.half) this.eyeZ += prevHalf - me.half; // keep the eye where it was, then ease
      this.prevHalf = me.half;
      this.eyeZ += (target - this.eyeZ) * k;
      const eye = v3(me.pos.x, me.pos.y, me.pos.z + this.eyeZ);
      R.setView(eye, me.pitch, me.yaw, !me.dead);
      // Aiming down sights: zoom in and bring the gun to the centre.
      const zoom = 1 + (me.W.Zoom - 1) * me.aim;
      R.setZoom(this.T.FieldOfView, zoom);
      R.setFirstPerson(me.weaponId, me.aim, this.myColor(), {
        dt, t: wall, speed: Math.hypot(me.vel.x, me.vel.y) / 100, vz: me.vel.z / 100, sprint: me.isSprinting() && me.grounded,
        grounded: me.grounded, crouched: me.crouched, sliding: me.sliding, reload: me.reloadProgress(now), shot: me.lastShotTime,
        yaw: me.yaw, pitch: me.pitch,
      });
      R.setPreview(me.drawing ? me.drawRect() : null);
    }
    R.tickFx(wall);
    R.render();

    this.hud.draw({
      T: this.T, me, now, wallNow: wall, touch: this.touch, controls: this.controls,
      lastDamaged: this.lastDamaged, hitTime: this.hitTime, hitHead: this.hitHead,
      health: me ? me.health : 0, killedBy: this.killedBy, respawnIn: this.respawnAt - wall,
      gunName: me ? me.W.Name : '', aim: me ? me.aim : 0,
      kills: this.myStats().k, deaths: this.myStats().d, messages: this.messages, code: this.room && !this.offline ? this.room.code : '',
      scoreboard: this.controls.scoreHeld, players: this.room ? this.room.players : [], myId: this.myId, ping: this.ping,
    });
  }

  myColor() {
    const p = this.room && this.room.players.find((x) => x.id === this.myId);
    return p && p.col >= 0 ? p.col : 0;
  }

  myStats() {
    const p = this.room && this.room.players.find((x) => x.id === this.myId);
    return p ? p : { k: 0, d: 0 };
  }
}

window.app = new App();
export { THREE };
