// End-to-end check of the server: two fake players create/join a room, the host starts a match
// with 6 bots, bots fight, a wall is placed, the host leaves and the role moves on.
// Run: node test/server_test.js   (starts its own server on port 18080)

import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import WebSocket from 'ws';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PORT = 18080;
const results = [];
let fail = 0;
const check = (name, ok, d = '') => { results.push(`${ok ? 'PASS' : 'FAIL'}  ${name}${d ? '  (' + d + ')' : ''}`); if (!ok) fail++; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const srv = spawn(process.execPath, [path.join(HERE, '..', 'server', 'index.js')], { env: { ...process.env, PORT: String(PORT),
  // Fights must finish within the test: old (stronger) bot and health values.
  BAS_TEST_TUNING: JSON.stringify({ MaxHealth: 100, BotReactionTime: 0.35, BotAimErrorDeg: 2, BotTurnSpeed: 300, BotHeadAimChance: 0.2 }) }, stdio: 'pipe' });
let srvOut = '';
srv.stdout.on('data', (d) => (srvOut += d));
srv.stderr.on('data', (d) => (srvOut += d));

function client(name) {
  return new Promise((resolve) => {
    const ws = new WebSocket(`ws://localhost:${PORT}`);
    const c = { ws, name, msgs: [], last: {}, on: {} };
    ws.on('message', (d) => {
      const m = JSON.parse(d);
      c.msgs.push(m);
      c.last[m.t] = m;
      if (m.t === 'welcome') { c.id = m.id; resolve(c); }
    });
    c.send = (m) => ws.send(JSON.stringify(m));
  });
}
const waitFor = async (c, pred, ms = 3000) => {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    const m = c.msgs.find(pred);
    if (m) return m;
    await sleep(20);
  }
  return null;
};

try {
  await sleep(700);
  check('server prints its LAN address', /同一個 Wi-Fi/.test(srvOut) || /localhost/.test(srvOut));
  const res = await fetch(`http://localhost:${PORT}/`);
  check('serves the page', res.ok && (await res.text()).includes('BuildAndShoot'));
  const three = await fetch(`http://localhost:${PORT}/vendor/three/build/three.module.js`);
  check('serves three.js', three.ok);
  const glb = await fetch(`http://localhost:${PORT}/models/Candy.glb`, { method: 'GET' });
  check('serves map models', glb.ok);
  const shared = await fetch(`http://localhost:${PORT}/shared/maps.js`);
  check('serves shared code', shared.ok);
  const esc = await fetch(`http://localhost:${PORT}/../server/index.js`);
  check('no path escape', !esc.ok || !(await esc.text()).includes('WebSocketServer'));

  const a = await client('Alice');
  const b = await client('Bob');
  check('tuning arrives with welcome (KillsToWin 20)', a.last.welcome.tuning.KillsToWin === 20, String(a.last.welcome.tuning.KillsToWin));
  a.send({ t: 'create', name: 'Alice' });
  const room = await waitFor(a, (m) => m.t === 'room');
  check('room created with a 4-digit code', room && /^\d{4}$/.test(room.code), room && room.code);
  check('creator is host', room && room.hostId === a.id);
  b.send({ t: 'join', code: '0000', name: 'Bob' });
  check('wrong code is rejected', !!(await waitFor(b, (m) => m.t === 'err')));
  b.send({ t: 'join', code: room.code, name: 'Bob' });
  const rb = await waitFor(b, (m) => m.t === 'room' && m.players.length === 2);
  check('second player joins', !!rb);
  b.send({ t: 'cfg', bots: 3 });
  await sleep(200);
  check('only the host can change settings', a.last.room.cfg.bots !== 3);
  a.send({ t: 'cfg', bots: 6, map: 'Factory' });
  await sleep(200);
  check('host sets bots and map', a.last.room.cfg.bots === 6 && a.last.room.cfg.map === 'Factory');
  b.send({ t: 'start' });
  await sleep(200);
  check('only the host can start', !a.msgs.some((m) => m.t === 'start'));
  a.send({ t: 'start' });
  const st = await waitFor(a, (m) => m.t === 'start');
  check('match starts on the chosen map', st && st.theme === 'Factory');
  const sp = await waitFor(a, (m) => m.t === 'spawn');
  check('player gets a spawn point', !!sp);
  const snap = await waitFor(a, (m) => m.t === 'snap' && m.c.length === 8, 2000);
  check('8 characters (2 players + 6 bots)', !!snap, snap ? String(snap.c.length) : '');

  // Report standing at the spawn point, then draw a wall right in front.
  const p = sp.p;
  const sendState = () => a.send({ t: 'st', tp: sp.seq, p, v: [0, 0, 0], yaw: sp.yaw, pitch: 0, cr: 0, sl: 0, dr: 0, g: 1 });
  sendState();
  await sleep(100);
  const yawR = (sp.yaw * Math.PI) / 180;
  const wc = [p[0] + Math.cos(yawR) * 150, p[1] + Math.sin(yawR) * 150, p[2]];
  a.send({ t: 'wall', c: wc, sx: 200, sy: 200, yaw: sp.yaw });
  const wm = await waitFor(b, (m) => m.t === 'wall' && m.id === a.id && m.w);
  check('wall is broadcast to others', !!wm);
  a.send({ t: 'wall', c: wc, sx: 10, sy: 10, yaw: sp.yaw });
  await sleep(150);
  check('too-small wall is refused', b.msgs.filter((m) => m.t === 'wall' && m.id === a.id).length === 1);
  // A wall drawn on top of yourself pushes you back.
  a.send({ t: 'wall', c: [p[0], p[1], p[2]], sx: 200, sy: 200, yaw: sp.yaw });
  const push = await waitFor(a, (m) => m.t === 'push', 1500);
  check('wall over yourself pushes you out', !!push);

  // Shoot at a bot.
  const bot = snap.c.find((c) => c.id >= 1000);
  const eye = [p[0], p[1], p[2] + 70];
  const dx = bot.p[0] - eye[0], dy = bot.p[1] - eye[1], dz = bot.p[2] - eye[2];
  const dl = Math.hypot(dx, dy, dz);
  a.send({ t: 'shot', o: eye, d: [[dx / dl, dy / dl, dz / dl]] });
  const fx = await waitFor(b, (m) => m.t === 'fx' && m.id === a.id);
  check('shot effect is broadcast', !!fx);

  // Let the bots fight for a while.
  const t0 = Date.now();
  while (Date.now() - t0 < 25000) { sendState(); await sleep(100); if (a.msgs.filter((m) => m.t === 'kill').length >= 3 && a.msgs.some((m) => m.t === 'wall' && m.id >= 1000 && m.w)) break; }
  const kills = a.msgs.filter((m) => m.t === 'kill');
  check('bots fight and kill (within 25 s)', kills.length >= 1, `${kills.length} kills`);
  // The last kills may have happened just now: give them time to respawn before checking.
  if (kills.length) await waitFor(a, (m) => m.t === 'alive' && kills.some((k) => k.victim === m.id && a.msgs.indexOf(m) > a.msgs.indexOf(k)), 6000);
  const respawned = a.msgs.some((m) => m.t === 'alive' && kills.some((k) => k.victim === m.id && a.msgs.indexOf(m) > a.msgs.indexOf(k)));
  check('killed characters respawn', respawned || kills.length === 0);
  const botWalls = a.msgs.filter((m) => m.t === 'wall' && m.id >= 1000 && m.w);
  check('bots draw walls when shot', botWalls.length >= 1, `${botWalls.length} walls`);

  // Host leaves -> Bob becomes host, the match goes on.
  a.ws.close();
  const nr = await waitFor(b, (m) => m.t === 'room' && m.hostId === b.id, 2000);
  check('host role moves to the next player', !!nr);
  check('a bot fills the free place', nr && nr.players.filter((x) => x.bot).length === 6, nr ? String(nr.players.filter((x) => x.bot).length) : '');
  check('match continues', nr && nr.phase === 'game');

  // A third player joins mid-match.
  const c = await client('Cara');
  c.send({ t: 'join', code: room.code, name: 'Cara' });
  const cs = await waitFor(c, (m) => m.t === 'start', 2000);
  check('joining mid-match asks for a gun first', !!cs && cs.pick === true);
  await sleep(300);
  check('no spawn before the gun is picked', !c.msgs.some((m) => m.t === 'spawn'));
  c.send({ t: 'gun', id: 'Sniper', ready: 1 });
  const csp = await waitFor(c, (m) => m.t === 'spawn', 2000);
  check('spawns with the picked gun', !!csp && csp.gun === 'Sniper');
  const snap2 = await waitFor(c, (m) => m.t === 'snap' && m.c.some((x) => x.id === c.id && x.w === 'Sniper'), 2000);
  check('others see the gun and a colour', !!snap2 && snap2.c.every((x) => typeof x.col === 'number'));
  b.ws.close(); c.ws.close();
} catch (e) {
  check('no exception', false, e.stack);
} finally {
  srv.kill();
}
console.log(results.join('\n'));
console.log(`\n${results.length - fail} passed, ${fail} failed`);
if (/Error|TypeError/.test(srvOut)) console.log('--- server output ---\n' + srvOut);
process.exit(fail ? 1 : 0);
