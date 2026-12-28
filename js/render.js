// Draws one frame of the match into a 360-line scene, then hands it to the finishing pass.
(function (QS) {
  'use strict';
  const { F, clamp, lerp } = QS, { TOP, KY, H } = QS.VIEW, { S, OX, OY } = QS.SPR, G = QS.PHYS.GRAV;
  const PEN = { f: 640, d: 7.2, cam: 2.45, hz: 108, half: 3.9, bar: 2.5, dist: 11 };   // penalty camera, in metres

  class Renderer {
    constructor(canvas, set) {
      this.cv = canvas; this.set = set; this.scene = document.createElement('canvas'); this.light = document.createElement('canvas');
      // Both layers stay in main memory: they are uploaded as textures every frame, and a GPU-backed
      // canvas would have to be copied back first, which stalls integrated graphics.
      const cpu = { alpha: false, willReadFrequently: true }; this.g = this.scene.getContext('2d', cpu); this.e = this.light.getContext('2d', cpu);
      try { this.post = new QS.Post(canvas); } catch (err) { console.warn('[iron-volley] shaders unavailable, using plain drawing', err); const c = canvas.cloneNode(); canvas.replaceWith(c); this.cv = canvas = c; c.getContext('2d'); this.post = new QS.Post(c); }
      this.cam = F.LEN / 2 - 320; this.zoom = 1; this.zx = 0.5; this.zy = 0.5; this.quality = 1; this.slow = 0; this.balls = [0, 1, 2, 3].map((i) => this.makeBall(i)); this.resize();
    }
    resize() {
      const w = Math.max(2, this.cv.clientWidth), h = Math.max(2, this.cv.clientHeight); this.W = clamp(Math.round(H * w / h / 2) * 2, 420, 860);
      const k = Math.min(window.devicePixelRatio || 1, 2, 2200 / w) * this.quality, cw = Math.round(w * k), ch = Math.round(h * k); if (this.cv.width !== cw || this.cv.height !== ch) { this.cv.width = cw; this.cv.height = ch; }
      if (this.scene.width !== this.W) { this.scene.width = this.W; this.scene.height = H; this.light.width = this.W / 2; this.light.height = H / 2; }
    }
    // Drop output resolution (not gameplay) when a device can't keep up.
    pace(ms) { this.slow = this.slow * 0.97 + (ms > 34 ? 0.03 : 0); if (this.slow > 0.6 && this.quality > 0.5) { this.quality -= 0.25; this.slow = 0; this.resize(); } }
    makeBall(k) {
      const c = document.createElement('canvas'); c.width = c.height = 9; const g = c.getContext('2d'), a = k * 0.39; for (let y = -4; y <= 4; y++) for (let x = -4; x <= 4; x++) { const d = Math.hypot(x, y); if (d > 4.2) continue; let col = d > 3.3 ? '#15131a' : y < -1 ? '#ffffff' : y > 1 ? '#c3c8d2' : '#eef0f4'; if (d <= 3.2) { const u = x * Math.cos(a) + y * Math.sin(a), v = -x * Math.sin(a) + y * Math.cos(a); if (Math.hypot(u, v) < 1.1 || Math.hypot(u - 3, v) < 1.1 || Math.hypot(u + 1.6, v - 2.6) < 1.1 || Math.hypot(u + 1.6, v + 2.6) < 1.1) col = '#2b2a35'; } g.fillStyle = col; g.fillRect(x + 4, y + 4, 1, 1); } return c;
    }
    begin(look) {
      const g = this.g, e = this.e; this.look = look; g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.imageSmoothingEnabled = false;
      e.setTransform(1, 0, 0, 1, 0, 0); e.globalCompositeOperation = 'source-over'; e.fillStyle = '#000'; e.fillRect(0, 0, this.light.width, this.light.height); e.setTransform(0.5, 0, 0, 0.5, 0, 0); e.globalCompositeOperation = 'lighter';
    }
    end(fx) {
      const s = this.set.shake ? fx.shake : 0, R = Math.random, cx = this.flat ? 0 : this.cam - Math.floor(this.cam); this.shift = [cx + (R() - 0.5) * s, (R() - 0.5) * s]; this.zoomNow = Math.max(1.006, this.zoom + (this.set.shake ? fx.punch : 0) + s * 0.004);
      this.post.render(this.scene, this.light, { look: this.look, zoom: this.zoomNow, zc: [this.zx, 1 - this.zy], shift: this.shift, ab: this.set.shake ? fx.ab : 0, flash: this.set.flash ? fx.flash : 0, scan: this.set.crt ? 1 : 0, bloom: this.set.bloom });
    }
    uv(cx, cy) { const r = this.cv.getBoundingClientRect(), z = this.zoomNow || 1; return [((cx - r.left) / r.width - this.zx) / z + this.zx, ((cy - r.top) / r.height - this.zy) / z + this.zy]; }
    toWorld(cx, cy) { const [u, v] = this.uv(cx, cy); return { x: u * this.W + this.cam, y: (v * H - TOP) / KY }; }
    toGoal(cx, cy) { const [u, v] = this.uv(cx, cy), s = PEN.f / (PEN.dist + PEN.d), y = PEN.hz + PEN.cam * s; return { x: (u * this.W - this.W / 2) / (PEN.half * s), h: (y - v * H) / (PEN.bar * s) }; }
    follow(x, zoom, zx, zy, k) { const t = clamp(x, -120, F.LEN + 120 - this.W); this.cam += (t - this.cam) * (k || 0.07); this.zoom += (zoom - this.zoom) * 0.05; this.zx += (clamp(zx, 0.1, 0.9) - this.zx) * 0.08; this.zy += (clamp(zy, 0.15, 0.85) - this.zy) * 0.08; }

    // actors: [{x,y,z,anim,ph,face,kit,skin,hair,num}], ball: {x,y,z,roll,trail,hot}
    world(st, fx, actors, ball, o) {
      const { g, e, W } = this, cam = Math.floor(this.cam), L = this.look; this.flat = false; st.draw(g, e, cam, W, o.info); this.bench(st, cam); if (o.under) o.under(g, e, cam);
      actors.sort((a, b) => a.y - b.y); const [sl, sa] = L.sh; g.fillStyle = `rgba(6,12,18,${sa})`;
      // Shadows first so nobody's shadow falls on somebody else.
      for (const p of actors) {
        const x = p.x - cam, y = TOP + p.y * KY; if (x < -40 || x > W + 40) continue; const lie = p.anim === 'fall' && p.ph > 2 || p.anim === 'slide' || p.anim === 'save', w = (lie ? 13 : 6.5) - Math.min(4, p.z * 0.25); g.beginPath(); g.ellipse(Math.round(x) + sl * 0.7, Math.round(y) + 1, w + sl * 0.7, 2.6, 0, 0, 7); g.fill();
        if (L.lamp > 0.8 && !lie) { g.globalAlpha = 0.4; g.beginPath(); g.ellipse(Math.round(x) - 9, Math.round(y) - 1, 10, 2, 0.2, 0, 7); g.fill(); g.beginPath(); g.ellipse(Math.round(x) + 9, Math.round(y) - 1, 10, 2, -0.2, 0, 7); g.fill(); g.globalAlpha = 1; }
      }
      g.beginPath(); g.ellipse(ball.x - cam + sl * 0.3 * Math.min(3, ball.z * 0.06), TOP + ball.y * KY + 1, clamp(4.4 - ball.z * 0.012, 2, 4.4), 1.8, 0, 0, 7); g.fill();
      fx.drawRings(g, e, cam); for (const s of [0, 1]) { st.goal(g, cam, s, false); st.flag(g, cam, s, 0, st.t); }
      let front = false, done = false; const over = () => { st.goal(g, cam, 0, true); st.goal(g, cam, 1, true); front = true; }, edge = F.MID + F.GH, inNet = ball.x < 0 || ball.x > F.LEN;
      for (const p of actors) { if (!done && ball.y + (inNet ? -2 : 0) < p.y - (p.own ? 7 : 0) && (ball.y <= edge || front || !(p.y > edge))) { this.ball(ball, cam); done = true; } if (!front && p.y > edge) over(); if (!done && front && ball.y < p.y) { this.ball(ball, cam); done = true; } this.actor(p, cam, st.weather === 'rain'); }
      if (!done && ball.y <= edge) { this.ball(ball, cam); done = true; } if (!front) over(); if (!done) this.ball(ball, cam); for (const s of [0, 1]) st.flag(g, cam, s, F.W, st.t);
      fx.draw(g, e, cam, W); fx.weather(g, st.weather); if (o.over) o.over(g, e, cam);
    }
    actor(p, cam, wet) {
      const g = this.g, x = Math.round(p.x) - cam, y = Math.round(TOP + p.y * KY - p.z); if (x < -30 || x > this.W + 30) return; const f = QS.frame(p.kit, p.skin, p.hair, p.anim, p.ph, p.face);
      if (wet) { g.save(); g.globalAlpha = 0.14; g.translate(x - OX, y + 2 + p.z + OY * 0.7); g.scale(1, -0.7); g.drawImage(f.cv, f.sx, f.sy, S, S, 0, 0, S, S); g.restore(); }
      if (p.hot) { this.e.globalAlpha = 0.5; this.e.fillStyle = '#ff7a1a'; this.e.beginPath(); this.e.ellipse(x, y - 14, 11, 18, 0, 0, 7); this.e.fill(); this.e.globalAlpha = 1; }
      g.drawImage(f.cv, f.sx, f.sy, S, S, x - OX, y - OY, S, S); if (p.num && !f.flat && p.anim !== 'spin') QS.tinyDigit(g, p.num, Math.round(x + f.cx) - 1, Math.round(y + f.cy) - 2, p.kit.num);
      if (p.card) { g.fillStyle = '#15131a'; g.fillRect(x + f.hx - 3, y + f.hy - 8, 7, 9); g.fillStyle = p.card === 'red' ? '#ff4b3e' : '#ffd23f'; g.fillRect(x + f.hx - 2, y + f.hy - 7, 5, 7); this.e.fillStyle = g.fillStyle; this.e.globalAlpha = 0.5; this.e.fillRect(x + f.hx - 5, y + f.hy - 10, 11, 13); this.e.globalAlpha = 1; }
    }
    ball(b, cam) {
      const { g, e } = this, x = Math.round(b.x - cam), y = Math.round(TOP + b.y * KY - b.z - 3), T = b.trail;
      if (T) for (let i = 0; i < T.length; i++) { const t = T[i], k = (i + 1) / T.length, s = b.hot ? 2 + Math.round(k * 3) : k > 0.6 ? 2 : 1, X = Math.round(t.x - cam), Y = Math.round(TOP + t.y * KY - t.z - 3); g.globalAlpha = k * (b.hot ? 0.75 : 0.4); g.fillStyle = b.hot ? (i % 3 ? (i % 2 ? '#ffb13d' : '#ff5a1f') : '#fff1b8') : '#ffffff'; g.fillRect(X - (s >> 1), Y - (s >> 1), s, s); if (b.hot) { e.globalAlpha = k * 0.6; e.fillStyle = '#ff7a1a'; e.fillRect(X - 4, Y - 4, 9, 9); } }
      g.globalAlpha = e.globalAlpha = 1; if (b.hot) { e.fillStyle = 'rgba(255,170,60,.8)'; e.fillRect(x - 6, y - 6, 13, 13); } g.drawImage(this.balls[Math.floor(b.roll || 0) & 3], x - 4, y - 4);
    }
    bench(st, cam) {
      const g = this.g, W = this.W; for (const bx of [520, 860]) { const X = bx - cam; if (X < -140 || X > W + 20) continue; g.fillStyle = 'rgba(0,0,0,.3)'; g.fillRect(X, 114, 124, 3); g.fillStyle = '#2a2f3a'; g.fillRect(X, 92, 124, 4); g.fillStyle = 'rgba(190,220,235,.16)'; g.fillRect(X, 96, 124, 18); g.fillStyle = '#2a2f3a'; g.fillRect(X, 92, 3, 22); g.fillRect(X + 121, 92, 3, 22);
        for (let i = 0; i < 7; i++) { const x = X + 9 + i * 16, up = st.cheer > 0.75 && Math.floor(st.t * 3 + i * 1.3) % 2 ? 3 : 0; g.fillStyle = '#14121a'; g.fillRect(x - 1, 98 - up, 8, 16 + up); g.fillStyle = bx === 520 ? st.home.jersey : st.awayHex || '#8891a0'; g.fillRect(x, 103 - up, 6, 7); g.fillStyle = ['#f0c39a', '#c98d5e', '#8d5a3a', '#5b3826'][(i * 7 + bx) % 4]; g.fillRect(x + 1, 99 - up, 4, 4); g.fillStyle = '#17171d'; g.fillRect(x, 110, 6, 4); } }
    }

    // ----- on-pitch overlays --------------------------------------------------------------------------------
    marker(g, x, y, t, col, big) { x = Math.round(x); y = Math.round(y + Math.sin(t * 8) * 1.5); g.fillStyle = '#12131a'; g.fillRect(x - 5, y - 1, 11, 4); g.fillRect(x - 3, y + 3, 7, 2); g.fillStyle = col; g.fillRect(x - 4, y, 9, 2); g.fillRect(x - 2, y + 2, 5, 1); g.fillRect(x, y + 3, 1, 1); void big; }
    foot(g, x, y, col) { g.strokeStyle = col; g.lineWidth = 1.5; g.beginPath(); g.ellipse(x, y, 11, 5, 0, 0, 7); g.stroke(); }
    bar(g, x, y, k, col) { x = Math.round(x) - 15; y = Math.round(y); g.fillStyle = '#12131a'; g.fillRect(x - 1, y - 1, 32, 6); g.fillStyle = '#4a4f5e'; g.fillRect(x, y, 30, 4); g.fillStyle = k > 0.9 ? '#ff5b4a' : col; g.fillRect(x, y, Math.round(30 * k), 4); g.fillStyle = '#12131a'; g.fillRect(x + 27, y, 1, 4); }
    // The volley ring closes in as the ball arrives and turns gold in the perfect window.
    ring(g, e, x, y, t, primed) { const hot = t >= 3 && t <= 12, r = 11 + Math.min(60, Math.max(0, t - 3)) * 0.75; for (const c of [g, e]) { c.strokeStyle = primed ? '#ffffff' : hot ? '#ffd23f' : '#dff3ff'; c.globalAlpha = c === e ? (hot ? 0.8 : 0.2) : hot ? 1 : 0.65; c.lineWidth = hot ? 2.5 : 1.5; c.beginPath(); c.ellipse(x, y, r, r * 0.55, 0, 0, 7); c.stroke(); c.globalAlpha = 1; } }
    landing(g, x, y, t) { g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = 1; const r = 4 + (t * 14 % 6); g.beginPath(); g.ellipse(x, y, r, r * 0.55, 0, 0, 7); g.stroke(); g.fillStyle = '#fff'; g.fillRect(Math.round(x) - 1, Math.round(y), 2, 1); }
    pointer(g, W, x, y, col, t) { const L = x < 0, X = L ? 10 : W - 11, k = Math.round(Math.sin(t * 8)); g.fillStyle = '#12131a'; for (let i = 0; i < 9; i++) g.fillRect(X + (L ? i - 5 + k : 4 - i + k), y - i - 1, 1, i * 2 + 3); g.fillStyle = col; for (let i = 0; i < 7; i++) g.fillRect(X + (L ? i - 4 + k : 3 - i + k), y - i, 1, i * 2 + 1); }
    radar(g, m, kits, ctrl) {
      const w = 126, h = 32, X = Math.round(this.W / 2 - w / 2), Y = H - h - 6; g.globalAlpha = 0.78; g.fillStyle = '#0c1a22'; g.fillRect(X - 2, Y - 2, w + 4, h + 4); g.fillStyle = '#28583c'; g.fillRect(X, Y, w, h); g.globalAlpha = 1; g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(X + w / 2, Y, 1, h); g.fillRect(X, Y + 6, 12, 1); g.fillRect(X, Y + h - 7, 12, 1); g.fillRect(X + 12, Y + 6, 1, h - 12); g.fillRect(X + w - 12, Y + 6, 12, 1); g.fillRect(X + w - 12, Y + h - 7, 12, 1); g.fillRect(X + w - 13, Y + 6, 1, h - 12);
      for (const p of m.players) { if (p.off) continue; const x = X + clamp(p.x / F.LEN, 0, 1) * (w - 2) | 0, y = Y + clamp(p.y / F.W, 0, 1) * (h - 2) | 0; if (p === ctrl) { g.fillStyle = '#fff'; g.fillRect(x - 1, y - 1, 4, 4); } g.fillStyle = kits[p.team].hex; g.fillRect(x, y, 2, 2); }
      g.fillStyle = '#12131a'; const bx = X + clamp(m.ball.x / F.LEN, 0, 1) * (w - 2) | 0, by = Y + clamp(m.ball.y / F.W, 0, 1) * (h - 2) | 0; g.fillRect(bx - 1, by - 1, 4, 4); g.fillStyle = '#ffd23f'; g.fillRect(bx, by, 2, 2);
    }

    // ----- the penalty, from behind the ball -----------------------------------------------------------------------
    penalty(st, k, kits, look, fx) {
      const { g, e, W } = this, cx = W / 2; this.flat = true; const pr = (x, dep, h) => { const s = PEN.f / (dep + PEN.d); return [cx + x * s, PEN.hz + (PEN.cam - h) * s, s]; };
      g.drawImage(st.sky, 200, 0, W, 100, 0, -30, W, 100); const n = Math.ceil(W / 640), fr = (i, v) => st.crowd[(Math.floor(st.t * v + i) % 2 + 2) % 2 && st.cheer > 0.25 ? 1 : 0]; for (let i = -1; i <= n; i++) { g.drawImage(fr(i, 3), i * 640, 20); g.drawImage(fr(i, 4), i * 640 + 330, 50); g.drawImage(fr(i, 3.4), i * 640 + 90, 82); }
      const snow = st.weather === 'snow', wet = st.weather === 'rain', A = snow ? '#c4d3d2' : wet ? '#2f6f45' : '#4f9b47', B = snow ? '#b4c7c4' : wet ? '#28633c' : '#43893e', by = 158; g.drawImage(st.ads, 0, 0, st.ads.width, 13, cx - 1050 * 0.8, by - 16, st.ads.width * 1.6, 20); g.fillStyle = `rgba(8,8,20,${(1 - look.dim) * 1.1})`; g.fillRect(0, by - 16, W, 20); g.fillStyle = A; g.fillRect(0, by + 4, W, H);
      for (let d = 24; d > -6; d -= 2) { const y0 = Math.max(by + 4, pr(0, d, 0)[1]), y1 = d - 2 <= -6.5 ? H : pr(0, d - 2, 0)[1]; g.fillStyle = (d / 2) % 2 ? A : B; g.fillRect(0, y0, W, Math.max(1, y1 - y0) + 1); }
      const line = snow ? 'rgba(60,92,150,.7)' : 'rgba(250,250,240,.88)', quad = (x0, d0, x1, d1) => { const a = pr(x0, d0, 0), b = pr(x1, d0, 0), c = pr(x1, d1, 0), d = pr(x0, d1, 0); g.fillStyle = line; g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.lineTo(c[0], c[1]); g.lineTo(d[0], d[1]); g.fill(); };
      const D = PEN.dist; quad(-30, D + 0.06, 30, D - 0.12); quad(-7, D - 5.4, 7, D - 5.55); quad(-7.1, D, -6.95, D - 5.5); quad(6.95, D, 7.1, D - 5.5); quad(-0.14, 0.1, 0.14, -0.1); if (look.lamp > 0.2) for (const x of [cx - W * 0.42, cx + W * 0.42]) { g.fillStyle = '#4a505a'; g.fillRect(x - 2, 10, 4, 60); g.fillStyle = '#fffbe6'; g.fillRect(x - 20, 2, 40, 11); e.drawImage(st.lamp, x - 95, -88, 190, 190); }
      // Goal and net.
      const hw = PEN.half, bar = PEN.bar, bz = k.phase === 'fly' && k.res === 'goal' ? Math.exp(-(k.t - k.T) * 0.07) * Math.cos((k.t - k.T) * 0.4) : 0; g.strokeStyle = 'rgba(240,244,250,.4)'; g.lineWidth = 1; g.beginPath();
      const net = (u, v) => { let q = 0; if (bz) { const d = ((u - k.end.x) * 3.6) ** 2 + ((v - k.end.h) * 2.4) ** 2; q = bz * 1.1 * Math.exp(-d); } return pr(u * hw * 0.98, D + 2.2 - v * 0.7 + q, v * bar * 0.97); }; for (let i = -9; i <= 9; i++) for (let j = 0; j <= 7; j++) { const p = net(i / 9, j / 7); if (j) g.lineTo(p[0], p[1]); else g.moveTo(p[0], p[1]); } for (let j = 0; j <= 7; j++) for (let i = -9; i <= 9; i++) { const p = net(i / 9, j / 7); if (i > -9) g.lineTo(p[0], p[1]); else g.moveTo(p[0], p[1]); } for (let i = -6; i <= 6; i++) { const a = pr(i / 6 * hw, D, bar), b = net(i / 6, 1); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); } g.stroke();
      const p0 = pr(-hw, D, 0), p1 = pr(hw, D, bar), th = 4; const ball = k.phase === 'fly' || k.phase === 'done', inNet = ball && k.res && k.res === 'goal';
      const put = (kit, pl, anim, ph, face, x, y, s) => { const f = QS.frame(kit, pl.skin, pl.hair, anim, ph, face); g.drawImage(f.cv, f.sx, f.sy, S, S, Math.round(x - OX * s), Math.round(y - OY * s), S * s, S * s); return f; };
      // Where the ball is now.
      let B3 = pr(0, 0, 0.11), bs = 1; if (ball) { const q = k.p, after = Math.max(0, k.t - k.T), en = k.end; let x = en.x * hw * q, h = 0.11 + (en.h * bar - 0.11) * q + Math.sin(q * Math.PI) * 0.35, d = D * q; if (after) { if (k.res === 'goal') { d = D + Math.min(1.7, after * 0.4); h = Math.max(0.11, en.h * bar - after * after * 0.0028); } else if (k.res === 'saved' || k.res === 'post') { x += Math.sign(en.x || 1) * after * 0.055; d = D - after * 0.07; h = Math.max(0.11, en.h * bar + after * 0.03 - after * after * 0.003); } else { d = D + after * 0.35; h += after * 0.05; } } B3 = pr(x, d, h); bs = clamp(B3[2] / 89, 0.3, 1); const sh = pr(x, d, 0); g.fillStyle = 'rgba(6,12,18,.3)'; g.beginPath(); g.ellipse(sh[0], sh[1], 9 * bs, 3 * bs, 0, 0, 7); g.fill(); }
      const post = () => { g.fillStyle = '#12151c'; g.fillRect(p0[0] - th / 2 - 1, p1[1] - th / 2 - 1, p1[0] - p0[0] + th + 2, th + 2); for (const x of [p0[0], p1[0]]) g.fillRect(x - th / 2 - 1, p1[1], th + 2, p0[1] - p1[1]); g.fillStyle = '#fbfcff'; g.fillRect(p0[0] - th / 2, p1[1] - th / 2, p1[0] - p0[0] + th, th); for (const x of [p0[0], p1[0]]) g.fillRect(x - th / 2, p1[1], th, p0[1] - p1[1]); };
      if (inNet && k.t > k.T) this.big(B3, bs, k.t); post();
      // Keeper: leans on the line, then flies.
      const dv = k.dive, now = k.phase === 'fly' ? k.t : k.phase === 'run' ? k.t - 34 : -99, go = dv && now >= dv.at ? Math.min(1, (now - dv.at) / 14) : 0, side = dv ? Math.sign(Math.round(dv.x * 1.5)) : 0, kx = go ? dv.x * hw * 0.62 * go : Math.sin(st.t * 2.1) * 0.35, kp = pr(kx, D - 0.3, go && side ? Math.sin(Math.min(1, go) * 2.2) * (0.25 + dv.h * 0.75) : 0); g.fillStyle = 'rgba(6,12,18,.32)'; const ks = pr(kx, D - 0.3, 0); g.beginPath(); g.ellipse(ks[0], ks[1], 18, 4, 0, 0, 7); g.fill(); put(k.kits.keeper, k.gk, go && side ? 'kleap' : go ? 'kstand' : 'kstand', go && side ? go * 3.4 : st.t * 6, side < 0 ? -1 : 1, kp[0], kp[1], 2);
      if (!inNet || k.t <= k.T) { if (k.phase !== 'fly' && k.phase !== 'done') { g.fillStyle = 'rgba(6,12,18,.3)'; g.beginPath(); g.ellipse(B3[0], B3[1] + 6, 10, 3, 0, 0, 7); g.fill(); } if (!(ball && k.t < 3)) this.big(B3, bs, k.t); }
      if (ball && k.power > 0.7 && k.t < k.T) { e.fillStyle = 'rgba(255,170,80,.5)'; e.beginPath(); e.arc(B3[0], B3[1], 15 * bs, 0, 7); e.fill(); }
      // Taker: in from the left, eyes on the ball.
      const rn = k.phase === 'run' ? k.t / 34 : k.phase === 'fly' || k.phase === 'done' ? 1 : 0, tx = cx - 128 + rn * 96, ty = 352 - rn * 4, tell = k.tell && k.phase === 'run' ? k.tell * 5 * rn : 0; put(k.kits.kicker, k.tk, k.phase === 'run' ? 'brun' : rn === 1 ? (k.phase === 'fly' && k.t < 22 ? 'bkick' : k.res === 'goal' && k.t > k.T + 8 ? 'cele' : 'bidle') : 'bidle', k.phase === 'run' ? k.t / 4 : k.phase === 'fly' && k.t < 22 ? k.t / 4 : st.t * 6, 1, tx + tell, ty, 4);
      // Aim.
      if (k.human === 'kick' && (k.phase === 'aim' || k.phase === 'power')) { const s = k.phase === 'power' ? k.spot : k.spot, a = pr(s.x * hw, D, s.h * bar), r = 11; for (const c of [g, e]) { c.strokeStyle = '#ffd23f'; c.globalAlpha = c === e ? 0.4 : 1; c.lineWidth = 2; c.beginPath(); c.arc(a[0], a[1], r, 0, 7); c.stroke(); c.globalAlpha = 1; } g.fillStyle = '#ffd23f'; g.fillRect(a[0] - 1, a[1] - r - 4, 2, 7); g.fillRect(a[0] - 1, a[1] + r - 3, 2, 7); g.fillRect(a[0] - r - 4, a[1] - 1, 7, 2); g.fillRect(a[0] + r - 3, a[1] - 1, 7, 2);
        if (k.phase === 'power') { const x = cx + 96, y = 224, h = 104; g.fillStyle = '#12131a'; g.fillRect(x - 3, y - 3, 22, h + 6); g.fillStyle = '#c8473b'; g.fillRect(x, y, 16, h); g.fillStyle = '#e8b93a'; g.fillRect(x, y + h * 0.18, 16, h * 0.82); g.fillStyle = '#5bb35a'; g.fillRect(x, y + h * 0.28, 16, h * 0.4); g.fillStyle = '#ffffff'; g.fillRect(x - 6, y + h * (1 - k.power) - 2, 28, 4); } }
      if (k.human === 'keep' && !k.dive && k.phase !== 'done') for (const x of [-0.72, 0, 0.72]) { const a = pr(x * hw, D, bar * 0.42); g.strokeStyle = 'rgba(255,210,63,.55)'; g.lineWidth = 1.5; g.setLineDash([4, 4]); g.beginPath(); g.arc(a[0], a[1], 20, 0, 7); g.stroke(); g.setLineDash([]); }
      const P = fx.p; for (const q of P) { const k2 = q.life / q.max; g.globalAlpha = Math.min(1, k2 * 2); g.fillStyle = q.c; g.fillRect(q.x | 0, q.y - q.z | 0, 2, 2); } g.globalAlpha = 1; fx.weather(g, st.weather); void kits;
    }
    big(p, s, t) { const g = this.g; g.save(); g.translate(p[0], p[1]); g.rotate(t * 0.35); g.scale(s, s); g.fillStyle = '#12131a'; g.beginPath(); g.arc(0, 0, 11, 0, 7); g.fill(); g.fillStyle = '#f4f5f8'; g.beginPath(); g.arc(0, 0, 9.6, 0, 7); g.fill(); g.fillStyle = '#2b2a35'; for (const [x, y, r] of [[0, 0, 3.4], [7, 2, 2.4], [-3.6, 6.6, 2.4], [-5.8, -4.4, 2.4], [2.6, -7.2, 2.4]]) { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); } g.restore(); }
  }
  void G; void lerp; QS.Renderer = Renderer;
})(globalThis.QS);
