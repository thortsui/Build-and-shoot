// The 20-kill win: results are sent, then everyone is back in the waiting room.
import { Room } from '../server/room.js';
import { DEFAULT_TUNING } from '../shared/tuning.js';
let t = 0; const clock = () => t;
const T = { ...DEFAULT_TUNING, ResultsSeconds: 3 };
const sent = [];
const mk = (id) => ({ id, name: 'P' + id, ws: { readyState: 1, send: (s) => sent.push([id, JSON.parse(s)]) } });
const a = mk(1), b = mk(2);
const room = new Room('1234', T, clock, () => {});
room.add(a); room.add(b);
room.setConfig(a, { bots: 2, map: 'Ice' });
room.start(a);
room.stop(); // drive ticks by hand
const ca = room.chars.get(1), cb = room.chars.get(2);
let ok = true; const chk = (n, c) => { console.log((c ? 'PASS ' : 'FAIL ') + n); ok = ok && c; };
chk('4 characters', room.chars.size === 4);
for (let i = 0; i < 19; i++) { cb.ch.dead = false; cb.ch.spawnProtEnd = -1; room.kill(cb, ca, false); }
chk('19 kills: still playing', room.phase === 'game' && ca.kills === 19);
cb.ch.dead = false; room.kill(cb, ca, true);
chk('20th kill ends the match', room.phase === 'results');
const res = sent.find(([id, m]) => id === 2 && m.t === 'results');
chk('results sent with the winner first', res && res[1].wn === 'P1' && res[1].ranking[0].k === 20);
t = 3.5; room.tick();
chk('back to the waiting room after ResultsSeconds', room.phase === 'lobby' && sent.some(([, m]) => m.t === 'lobby'));
room.start(a); room.stop();
chk('a new match starts from 0 kills', room.chars.get(1).kills === 0);
process.exit(ok ? 0 : 1);
