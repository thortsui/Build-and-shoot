// BuildAndShoot web server: serves the game files and runs the rooms over WebSocket.
// Start:  node server/index.js   (or double-click Web/Start-Server.bat)
// Players on the same Wi-Fi open http://<this PC's LAN IP>:8080 in a browser.

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import { Room } from './room.js';
import { parseTuningIni, DEFAULT_TUNING } from '../shared/tuning.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const WEB = path.resolve(HERE, '..');
const PROJECT = path.resolve(WEB, '..');
const PORT = +process.env.PORT || 8080;

// ---- tuning: same file as the Unreal version ----
// Automated tests can override single values (JSON in BAS_TEST_TUNING), e.g. to make fights end quickly.
const TEST_OVERRIDES = process.env.BAS_TEST_TUNING ? JSON.parse(process.env.BAS_TEST_TUNING) : null;
function loadTuning() {
  try {
    const t = parseTuningIni(fs.readFileSync(path.join(PROJECT, 'Config', 'DefaultGame.ini'), 'utf8'));
    return TEST_OVERRIDES ? { ...t, ...TEST_OVERRIDES } : t;
  } catch (e) {
    console.warn('Could not read Config/DefaultGame.ini, using defaults:', e.message);
    return { ...DEFAULT_TUNING };
  }
}
let tuning = loadTuning();

// ---- static files ----
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.glb': 'model/gltf-binary', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml',
  '.webmanifest': 'application/manifest+json',
};
const ROUTES = [
  ['/vendor/three/', path.join(WEB, 'node_modules', 'three')],
  ['/shared/', path.join(WEB, 'shared')],
  ['/', path.join(WEB, 'client')],
];

function serveStatic(req, res) {
  let url = decodeURIComponent((req.url || '/').split('?')[0]);
  if (url === '/') url = '/index.html';
  // Offline (single-player) mode runs the room inside the browser: it needs room.js and the tuning.
  if (url === '/tuning.json') {
    res.writeHead(200, { 'Content-Type': MIME['.json'], 'Cache-Control': 'no-cache' });
    res.end(JSON.stringify(loadTuning()));
    return;
  }
  if (url === '/server/room.js') {
    res.writeHead(200, { 'Content-Type': MIME['.js'], 'Cache-Control': 'no-cache' });
    fs.createReadStream(path.join(HERE, 'room.js')).pipe(res);
    return;
  }
  for (const [prefix, dir] of ROUTES) {
    if (!url.startsWith(prefix)) continue;
    const file = path.resolve(dir, '.' + url.slice(prefix.length - 1));
    if (!file.startsWith(dir)) break; // no escaping the folder
    fs.stat(file, (err, st) => {
      if (err || !st.isFile()) { res.writeHead(404); res.end('not found'); return; }
      const ext = path.extname(file).toLowerCase();
      const headers = { 'Content-Type': MIME[ext] || 'application/octet-stream', 'Content-Length': st.size };
      // Models are big and never change between restarts: let phones cache them.
      headers['Cache-Control'] = ext === '.glb' ? 'public, max-age=86400' : 'no-cache';
      res.writeHead(200, headers);
      fs.createReadStream(file).pipe(res);
    });
    return;
  }
  res.writeHead(404); res.end('not found');
}

const server = http.createServer(serveStatic);

// ---- rooms ----
const t0 = performance.now();
const clock = () => (performance.now() - t0) / 1000;
const rooms = new Map();
let nextId = 1;

function newCode() {
  for (let i = 0; i < 1000; i++) {
    const code = String(1000 + Math.floor(Math.random() * 9000));
    if (!rooms.has(code)) return code;
  }
  return String(Date.now() % 100000);
}

const cleanName = (s) => String(s || '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 12) || '玩家';

const wss = new WebSocketServer({ server, maxPayload: 16 * 1024 });
wss.on('connection', (ws) => {
  const member = { id: nextId++, name: '玩家', ws, room: null };
  const send = (m) => ws.readyState === 1 && ws.send(JSON.stringify(m));
  send({ t: 'welcome', id: member.id, tuning, st: clock() });

  ws.on('message', (data) => {
    let m;
    try { m = JSON.parse(data); } catch { return; }
    const room = member.room;
    switch (m.t) {
      case 'ping': send({ t: 'pong', ct: m.ct, st: clock() }); break;
      case 'name': member.name = cleanName(m.name); if (room) room.broadcastRoom(); break;
      case 'create': {
        if (room) room.remove(member);
        member.name = cleanName(m.name ?? member.name);
        if (typeof m.gun === 'string') member.gun = m.gun;
        tuning = loadTuning(); // pick up changes to DefaultGame.ini for new rooms
        const code = newCode();
        const r = new Room(code, tuning, clock, (rr) => rooms.delete(rr.code));
        rooms.set(code, r);
        r.add(member);
        console.log(`room ${code} created by ${member.name}`);
        break;
      }
      case 'join': {
        const r = rooms.get(String(m.code || '').trim());
        if (!r) { send({ t: 'err', msg: '找不到這個房號' }); break; }
        if (room) room.remove(member);
        member.name = cleanName(m.name ?? member.name);
        if (typeof m.gun === 'string') member.gun = m.gun;
        if (r.T !== tuning) send({ t: 'welcome', id: member.id, tuning: r.T, st: clock() });
        const err = r.add(member);
        if (err === 'full') send({ t: 'err', msg: '房間已滿（最多 8 人）' });
        break;
      }
      case 'leave': if (room) room.remove(member); send({ t: 'left' }); break;
      case 'cfg': if (room) room.setConfig(member, m); break;
      case 'gun': if (room) room.setGun(member, m.id, !!m.ready); else member.gun = m.id; break;
      case 'start': if (room) room.start(member); break;
      case 'st': if (room) room.onState(member, m); break;
      case 'shot': if (room) room.onShot(member, m); break;
      case 'wall': if (room) room.onWall(member, m); break;
      default: break;
    }
  });
  ws.on('close', () => { if (member.room) member.room.remove(member); });
  ws.on('error', () => {});
});

function lanAddresses() {
  const out = [];
  for (const list of Object.values(os.networkInterfaces())) {
    for (const a of list || []) if (a.family === 'IPv4' && !a.internal) out.push(a.address);
  }
  return out;
}

server.listen(PORT, '0.0.0.0', () => {
  console.log('=================================================');
  console.log(' BuildAndShoot 網頁版伺服器已啟動');
  console.log(` 這台電腦：   http://localhost:${PORT}`);
  for (const ip of lanAddresses()) console.log(` 同一個 Wi-Fi： http://${ip}:${PORT}`);
  console.log(' 關掉這個視窗就會停止伺服器');
  console.log('=================================================');
});
