// 2D HUD on a canvas, laid out like ABASHUD (1080p reference, scaled to the screen height).

import { gearBox } from './input.js';

const FONT = '"Microsoft JhengHei", "PingFang TC", "Noto Sans TC", sans-serif';

export class Hud {
  constructor(canvas) {
    this.c = canvas;
    this.g = canvas.getContext('2d');
    this.resize();
    window.addEventListener('resize', () => this.resize());
  }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.dpr = dpr;
    this.W = window.innerWidth; this.H = window.innerHeight;
    this.c.width = Math.round(this.W * dpr); this.c.height = Math.round(this.H * dpr);
  }

  text(s, x, y, color, size, center = false) {
    const g = this.g;
    g.font = `bold ${Math.max(11, Math.round(size * this.S * (this.S < 0.6 ? 1.35 : 1)))}px ${FONT}`;
    g.textAlign = center === 'right' ? 'right' : center ? 'center' : 'left';
    g.textBaseline = 'top';
    g.fillStyle = 'rgba(0,0,0,0.8)';
    g.fillText(s, x + 1.5, y + 1.5);
    g.fillStyle = color;
    g.fillText(s, x, y);
  }
  rect(x, y, w, h, color) { this.g.fillStyle = color; this.g.fillRect(x, y, w, h); }
  line(x1, y1, x2, y2, color, w = 1.5) {
    const g = this.g; g.strokeStyle = color; g.lineWidth = w; g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke();
  }
  disc(x, y, r, color) { const g = this.g; g.fillStyle = color; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); }
  ring(x, y, r, color, w = 2) { const g = this.g; g.strokeStyle = color; g.lineWidth = w; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.stroke(); }

  clear() {
    this.g.setTransform(1, 0, 0, 1, 0, 0);
    this.g.clearRect(0, 0, this.c.width, this.c.height);
  }

  /** s: snapshot of everything the HUD shows (built by main.js each frame). */
  draw(s) {
    this.clear();
    const g = this.g;
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    const W = this.W, H = this.H, CX = W / 2, CY = H / 2;
    const S = (this.S = H / 1080);
    const T = s.T, me = s.me, now = s.now, touch = s.touch, ctl = s.controls;
    if (!me) return;
    const key = (a) => (ctl && ctl.label ? ctl.label(a) : a);

    if (!me.dead) {
      // Scope for the sniper and marksman rifle when fully aimed.
      if ((me.weaponId === 'Sniper' || me.weaponId === 'DMR') && s.aim > 0.95) {
        const r = Math.min(W, H) * 0.46;
        g.fillStyle = 'rgba(0,0,0,0.92)';
        g.beginPath(); g.rect(0, 0, W, H); g.arc(CX, CY, r, 0, Math.PI * 2, true); g.fill();
        this.ring(CX, CY, r, 'rgba(40,20,30,1)', 6);
        this.line(CX - r, CY, CX + r, CY, 'rgba(0,0,0,0.85)', 1.5);
        this.line(CX, CY - r, CX, CY + r, 'rgba(0,0,0,0.85)', 1.5);
      }
      const sinceDmg = s.wallNow - s.lastDamaged;
      if (sinceDmg < 0.3) this.rect(0, 0, W, H, `rgba(204,0,0,${0.25 * (1 - sinceDmg / 0.3)})`);

      // Crosshair: the gap shows the current spread.
      const halfFov = (T.FieldOfView * Math.PI) / 360;
      const spreadPx = (Math.tan((me.spreadDeg() * Math.PI) / 180) / Math.tan(halfFov)) * CX;
      const gap = 4 * S + spreadPx, len = Math.max(9 * S, 6);
      const cc = 'rgba(255,255,255,0.9)';
      this.line(CX - gap - len, CY, CX - gap, CY, cc);
      this.line(CX + gap, CY, CX + gap + len, CY, cc);
      this.line(CX, CY - gap - len, CX, CY - gap, cc);
      this.line(CX, CY + gap, CX, CY + gap + len, cc);
      this.rect(CX - 1, CY - 1, 2, 2, cc);

      // While drawing a wall: its size, and how to place it.
      if (me.drawing) {
        const r = me.drawRect();
        if (r) {
          const ok = r.valid;
          this.text(`寬 ${(r.sx / 100).toFixed(1)} × 高 ${(r.sy / 100).toFixed(1)} × 厚 ${(r.thick / 100).toFixed(1)} 公尺`, CX, CY + 46 * S, ok ? '#fff' : 'rgb(255,128,102)', 20, true);
          this.text(ok ? (touch ? '放開「畫牆」生成' : `放開${key('wall')}（或再按一次）生成`) : '斜著拉大一點（同時往上下和左右）', CX, CY + 72 * S, 'rgba(255,255,255,0.75)', 14, true);
        }
      }

      if (s.wallNow - s.hitTime < 0.15) {
        const hc = s.hitHead ? 'rgb(255,51,26)' : '#fff';
        const a = 7 * S + 3, b = 14 * S + 5;
        this.line(CX - b, CY - b, CX - a, CY - a, hc, 2.5);
        this.line(CX + b, CY - b, CX + a, CY - a, hc, 2.5);
        this.line(CX - b, CY + b, CX - a, CY + a, hc, 2.5);
        this.line(CX + b, CY + b, CX + a, CY + a, hc, 2.5);
      }

      if (me.drawing) {
        this.text(touch ? '畫牆中　按住畫牆鍵拖動轉頭拉大小，放開生成　開火鍵：取消並開槍' : `畫牆中　按住${key('wall')}轉頭拉大小，放開生成　${key('fire')}：取消並開槍`,
          CX, H - 190 * S, 'rgb(204,235,255)', 20, true);
      }

      // Health / ammo (phones: top corners, away from the thumbs).
      const hp = Math.max(0, s.health);
      const HPY = touch ? 150 * S : H - 70 * S;
      const AX = touch ? W - 420 * S : W - 260 * S;
      const AY = touch ? 112 * S : H - 70 * S;
      this.rect(40 * S, HPY, 300 * S, 22 * S, 'rgba(0,0,0,0.45)');
      this.rect(40 * S, HPY, (300 * S * hp) / T.MaxHealth, 22 * S, 'rgba(89,230,115,0.9)');
      this.text(String(Math.ceil(hp)), 40 * S, HPY - 42 * S, '#fff', 30);
      if (me.reloading) {
        this.text('換彈中', AX, AY - 42 * S, 'rgb(255,217,77)', 30);
        this.rect(AX, AY, 220 * S, 22 * S, 'rgba(0,0,0,0.45)');
        this.rect(AX, AY, 220 * S * me.reloadProgress(now), 22 * S, 'rgba(255,217,77,0.9)');
      } else {
        this.text(`${me.ammo} / ∞`, AX, AY - 42 * S, me.ammo <= Math.max(1, Math.round(me.W.Mag / 6)) ? 'rgb(255,102,77)' : '#fff', 30);
        if (!touch) this.text(`${key('reload')} 換彈`, AX, H - 66 * S, '#ccc', 16);
      }
      this.text(s.gunName, AX, touch ? AY + 30 * S : AY - 78 * S, 'rgba(255,255,255,0.85)', 18);
      // Aim toggle (user decision 2026-11-28): on until pressed again; sprint / slide / drawing only pause it.
      const paused = me.aimHeld && me.aimPaused();
      const why = me.drawing ? '畫牆中' : me.sliding ? '滑鏟中' : '衝刺中';
      if (!touch) {
        if (!me.aimHeld) this.text(`${key('aim')} 瞄準（按一下切換）`, 40 * S, H - 150 * S, 'rgba(255,255,255,0.45)', 14);
        else if (paused) this.text(`瞄準暫停（${why}，結束後自動恢復）`, 40 * S, H - 150 * S, 'rgb(255,217,102)', 16);
        else this.text(`瞄準中（${key('aim')} 取消）`, 40 * S, H - 150 * S, 'rgb(128,220,255)', 16);
      } else if (paused) this.text(`瞄準暫停（${why}）`, CX, H - 150 * S, 'rgb(255,217,102)', 18, true);
      if (me.isSpawnProtected(now)) this.text('重生保護中（開槍解除）', CX, H - 240 * S, 'rgb(153,255,179)', 20, true);
    } else {
      this.rect(0, 0, W, H, 'rgba(0,0,0,0.35)');
      this.text(`被 ${s.killedBy} 擊殺`, CX, CY - 60 * S, 'rgb(255,102,77)', 40, true);
      this.text(`${Math.max(0, s.respawnIn).toFixed(1)} 秒後重生`, CX, CY, '#fff', 26, true);
    }

    this.text(`擊殺 ${s.kills}　死亡 ${s.deaths}　（${T.KillsToWin} 殺獲勝）`, 40 * S, 30 * S, '#fff', 24);
    if (!touch) this.text(`${key('score')} 排行榜　Esc 暫停／設定`, 40 * S, 66 * S, '#bfbfbf', 14);
    const room = (s.code ? `房號 ${s.code}` : '單人練習') + (s.ping != null && s.code ? `　${Math.round(s.ping)} ms` : '');
    if (touch) {
      // Phones: the top-right holds ammo, the gear and the score button; the room line goes under the health bar.
      this.text(room, 40 * S, 150 * S + 34 * S, 'rgba(255,255,255,0.75)', 14);
    } else {
      const gb = gearBox(W, H); // right-aligned, left of the settings (gear) button
      this.text(room, gb.x - 14, gb.y + gb.size / 2 - 11, 'rgba(255,255,255,0.75)', 18, 'right');
    }

    // Messages (top centre).
    let my = 110 * S;
    for (const m of s.messages) {
      const age = s.wallNow - m.time;
      if (age > 3) continue;
      g.globalAlpha = Math.max(0, Math.min(1, 3 - age));
      this.text(m.text, CX, my, m.color, 22, true);
      g.globalAlpha = 1;
      my += 32 * S;
    }

    if (touch && (!me.dead || (ctl && ctl.editSpec))) this.drawTouch(s);
    if (s.scoreboard) this.drawScoreboard(s);
  }

  drawTouch(s) {
    const ctl = s.controls;
    const L = ctl.layout(); // the same layout the touch hit test uses (saved, or being edited)
    const editing = !!ctl.editSpec;
    const g = this.g;
    g.globalAlpha = L.opacity;
    const live = !editing && ctl.stickCenter && ctl.stickFinger !== null;
    const base = live ? ctl.stickCenter : L.stickHome;
    const v = editing ? { x: 0, y: 0 } : ctl.stickValue;
    this.disc(base.x, base.y, L.stickRadius, 'rgba(0,0,0,0.25)');
    this.ring(base.x, base.y, L.stickRadius, 'rgba(255,255,255,0.45)', 2);
    this.ring(base.x, base.y, L.stickRadius * s.T.TouchSprintThreshold, 'rgba(255,255,255,0.15)', 1);
    this.disc(base.x + v.x * L.stickRadius, base.y - v.y * L.stickRadius, L.stickRadius * 0.42,
      ctl.stickSprint && !editing ? 'rgba(255,204,77,0.75)' : 'rgba(255,255,255,0.55)');
    if (ctl.stickSprint && !editing) this.text('衝刺', base.x, base.y - L.stickRadius - 40 * L.scale - 20 * L.scale, 'rgb(255,217,102)', 20, true);
    if (editing) {
      g.globalAlpha = 1;
      this.text('移動', base.x, base.y - 12 * Math.max(L.scale, 0.6), 'rgba(255,255,255,0.95)', 18, true);
      if (ctl.editSel === 'stick') this.ring(base.x, base.y, L.stickRadius + 5, 'rgb(255,217,77)', 4);
      g.globalAlpha = L.opacity;
    }
    const me = s.me;
    for (const b of L.buttons) {
      const down = !editing && ctl.isDown(b.id);
      let fill = `rgba(0,0,0,${down ? 0.5 : 0.3})`;
      if (b.id === 'fire') fill = `rgba(204,38,26,${down ? 0.65 : 0.4})`;
      if (b.id === 'wall' && me.drawing && !editing) fill = 'rgba(77,153,255,0.6)';
      const aimOn = b.id === 'aim' && me.aimHeld && !editing;
      if (aimOn) fill = me.aimPaused() ? 'rgba(200,160,40,0.55)' : 'rgba(40,170,255,0.65)';
      this.disc(b.x, b.y, b.r, fill);
      this.ring(b.x, b.y, b.r, aimOn ? 'rgba(200,240,255,1)' : `rgba(255,255,255,${down ? 0.9 : 0.5})`, aimOn ? 3.5 : 2);
      const size = Math.max(14, Math.min(34, (b.r / L.scale) * 0.26));
      this.text(b.label, b.x, b.y - size * 0.65 * L.scale, 'rgba(255,255,255,0.95)', size, true);
      if (aimOn) this.text(me.aimPaused() ? '暫停' : '開', b.x, b.y + b.r * 0.32, 'rgba(255,255,255,0.95)', 13, true);
      if (editing && ctl.editSel === b.id) { g.globalAlpha = 1; this.ring(b.x, b.y, b.r + 5, 'rgb(255,217,77)', 4); g.globalAlpha = L.opacity; }
    }
    g.globalAlpha = 1;
  }

  drawScoreboard(s) {
    const S = this.S;
    const list = [...s.players].sort((a, b) => b.k - a.k || a.d - b.d);
    const w = 520 * S, x = this.W / 2 - w / 2;
    let y = 180 * S;
    this.rect(x, y, w, (70 + 40 * list.length) * S, 'rgba(0,0,0,0.6)');
    this.text('玩家', x + 24 * S, y + 16 * S, '#ccc', 18);
    this.text('擊殺', x + 320 * S, y + 16 * S, '#ccc', 18);
    this.text('死亡', x + 420 * S, y + 16 * S, '#ccc', 18);
    y += 58 * S;
    for (const p of list) {
      const col = p.id === s.myId ? 'rgb(255,217,77)' : '#fff';
      this.text(p.name + (p.bot ? '（電腦）' : ''), x + 24 * S, y, col, 20);
      this.text(String(p.k), x + 320 * S, y, col, 20);
      this.text(String(p.d), x + 420 * S, y, col, 20);
      y += 40 * S;
    }
  }
}
