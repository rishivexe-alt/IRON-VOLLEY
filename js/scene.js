// The stadium: sky, skyline, crowd, boards and turf. Built once per game into canvases, then blitted.
(function (QS) {
  'use strict';
  const { F } = QS;
  const H = 360, TOP = 118, KY = 0.62, PADX = 260;
  QS.VIEW = { H, TOP, KY };

  // sky top/bottom, crowd light, grade: tint, lift, saturation, contrast, glow; shadow offset
  const LOOK = {
    day:   { sky: ['#3f93c9', '#cfe9e4'], hill: '#7fb0b8', city: '#9cc3c9', lamp: 0,    tint: [1.04, 1.01, 0.94], lift: [0.0, 0.005, 0.02], sat: 1.12, con: 1.05, glow: 0.7, sh: [5, 0.32], dim: 1 },
    dusk:  { sky: ['#4a2f6b', '#ffa45c'], hill: '#8a4a5e', city: '#5b3558', lamp: 0.55, tint: [1.1, 0.95, 0.86], lift: [0.03, 0.0, 0.035], sat: 1.15, con: 1.08, glow: 1.0, sh: [13, 0.36], dim: 0.9 },
    night: { sky: ['#0a1024', '#2b3a63'], hill: '#141c38', city: '#1b2547', lamp: 1,    tint: [0.98, 1.0, 1.06], lift: [0.0, 0.004, 0.025], sat: 1.1, con: 1.14, glow: 1.2, sh: [3, 0.4], dim: 0.82 },
    rain:  { sky: ['#28333d', '#64757c'], hill: '#3d4c53', city: '#48575e', lamp: 0.9,  tint: [0.9, 0.98, 1.03], lift: [0.0, 0.012, 0.025], sat: 0.86, con: 1.08, glow: 1.15, sh: [2, 0.25], dim: 0.75 },
    snow:  { sky: ['#8896a6', '#d9dfe2'], hill: '#a5b2bd', city: '#94a3b0', lamp: 0.6,  tint: [0.98, 1.0, 1.05], lift: [0.012, 0.014, 0.03], sat: 0.92, con: 1.02, glow: 0.9, sh: [3, 0.22], dim: 0.9 },
  };
  QS.LOOK = LOOK;

  const mk = (w, h) => { const c = document.createElement('canvas'); c.width = Math.ceil(w); c.height = h; c.getContext('2d', { willReadFrequently: true }); return c; };

  class Stadium {
    constructor(home, weather, seed) {
      this.home = home; this.weather = weather; this.look = LOOK[weather] || LOOK.day;
      this.rng = QS.makeRng(seed || 7); this.cheer = 0.2; this.t = 0;
      this.board = ''; this.boardT = 0;
      this.buildField(); this.buildSky(); this.buildCrowd(); this.buildLamp(); this.strips = new Map();
    }

    buildField() {
      const w = F.LEN + PADX * 2, h = H - TOP + 22, c = mk(w, h), g = c.getContext('2d'), r = this.rng;
      const snow = this.weather === 'snow', wet = this.weather === 'rain', y0 = 22, fh = Math.round(F.W * KY), px = (x) => PADX + x, py = (y) => y0 + y * KY;
      const A = snow ? '#c4d3d2' : wet ? '#2f6f45' : '#4f9b47', B = snow ? '#b4c7c4' : wet ? '#28633c' : '#43893e', edge = snow ? '#a9bbb6' : wet ? '#235236' : '#357337';
      g.fillStyle = edge; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 20; i++) { g.fillStyle = i % 2 ? A : B; g.fillRect(px(i * 75), y0, 75, fh); }
      g.fillStyle = 'rgba(255,255,230,.045)'; for (let j = 0; j < 6; j += 2) g.fillRect(px(0), y0 + j * fh / 6, F.LEN, fh / 6);
      for (let i = 0; i < 22000; i++) { g.fillStyle = r() < 0.5 ? 'rgba(255,255,220,.07)' : 'rgba(0,20,10,.09)'; g.fillRect(r() * w | 0, r() * h | 0, r() < 0.3 ? 2 : 1, 1); }
      // Worn goalmouths and centre.
      if (!snow) for (const [X, Y, n, sx, sy] of [[18, F.MID, 700, 40, 60], [F.LEN - 18, F.MID, 700, 40, 60], [F.LEN / 2, F.MID, 260, 34, 34]]) for (let i = 0; i < n; i++) { g.fillStyle = r() < 0.5 ? 'rgba(122,92,48,.2)' : 'rgba(84,66,30,.16)'; g.fillRect(px(X + r.gauss() * sx * 0.5) | 0, py(Y + r.gauss() * sy * 0.6) | 0, 2, 1); }
      const T = this.home, mx = px(F.LEN / 2), my = py(F.MID), white = snow ? 'rgba(60,92,150,.7)' : 'rgba(250,250,240,.88)';
      g.globalAlpha = snow ? 0.25 : 0.2; QS.pixText(g, T.id, mx - QS.textWidth(T.id, 5) / 2 + 2, my - 17, T.jersey === '#23262e' ? T.trim : T.jersey, 5); g.globalAlpha = 1;
      g.fillStyle = g.strokeStyle = white; const R = (x, y, ww, hh) => g.fillRect(Math.round(x), Math.round(y), ww, hh), box = (gx, d, dep, half) => { const X = px(gx), e = X + d * dep, a = py(F.MID - half), b = py(F.MID + half); R(Math.min(X, e), a, dep, 2); R(Math.min(X, e), b, dep + (d > 0 ? 2 : 0), 2); R(e, a, 2, b - a); };
      R(px(0), y0, F.LEN, 2); R(px(0), y0 + fh - 2, F.LEN, 2); R(px(0), y0, 3, fh); R(px(F.LEN) - 3, y0, 3, fh); R(mx - 1, y0, 2, fh);
      const oval = (x, y, rad, a0, a1) => { const n = Math.ceil(rad * (a1 - a0) * 1.4); for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n; R(x + Math.cos(a) * rad - 1, y + Math.sin(a) * rad * KY - 0.5, 2, 1); R(x + Math.cos(a) * (rad - 1) - 1, y + Math.sin(a) * (rad - 1) * KY - 0.5, 2, 1); } };
      oval(mx, my, 92, 0, 6.284); R(mx - 3, my - 2, 6, 4);
      for (const [gx, d] of [[0, 1], [F.LEN, -1]]) { box(gx, d, F.BD, F.BW); box(gx, d, 78, 78); R(px(gx + d * F.SPOT) - 2, my - 1, 4, 3); const k = Math.acos((F.BD - F.SPOT) / 92); oval(px(gx + d * F.SPOT), my, 92, d > 0 ? -k : Math.PI - k, d > 0 ? k : Math.PI + k); for (const [y, s] of [[0, 1], [F.W, -1]]) { const a = d > 0 ? (s > 0 ? 0 : -Math.PI / 2) : (s > 0 ? Math.PI / 2 : Math.PI); oval(px(gx), py(y), 16, a, a + Math.PI / 2); } }
      if (snow) for (let i = 0; i < 160; i++) { g.fillStyle = 'rgba(255,255,255,.16)'; const s = r.range(8, 46); g.beginPath(); g.ellipse(r() * w, y0 + r() * h, s, s * 0.28, 0, 0, 7); g.fill(); }
      if (wet) for (let i = 0; i < 60; i++) { g.fillStyle = 'rgba(150,195,215,.17)'; const s = r.range(8, 34); g.beginPath(); g.ellipse(r() * w, y0 + r() * fh, s, s * 0.22, 0, 0, 7); g.fill(); }
      this.field = c; this.fg = g; this.fy = TOP - y0; this.decals = 0; this.net = [{ a: 0 }, { a: 0 }];
      // Advertising boards, drawn once and scrolled with the pitch.
      const ads = [['ANVIL BOOTS', '#f4efe0', '#a3342c'], ['IRON CUP', '#1a1410', '#ffd23f'], ['VOLLEY COLA', '#ffffff', '#1c5fa8'], ['HAVOC FM 98', '#ffe27a', '#3b1d5c'], [T.city, T.trim, T.jersey], ['OLD FORGE PIES', '#2a1a12', '#e9c48a'], ['GRIT & SONS', '#dff5e6', '#1f5f46']];
      const ad = this.ads = mk(ads.length * 150, 13), ag = ad.getContext('2d'); ads.forEach(([s, fg, bg], i) => { ag.fillStyle = bg; ag.fillRect(i * 150, 0, 149, 13); ag.fillStyle = 'rgba(255,255,255,.22)'; ag.fillRect(i * 150, 0, 149, 1); ag.fillStyle = '#0d0d12'; ag.fillRect(i * 150 + 149, 0, 1, 13); QS.pixText(ag, s, i * 150 + (150 - QS.textWidth(s, 1)) / 2 | 0, 3, fg, 1); });
    }

    // Permanent marks: divots, slush trails, skids. They stay for the whole game.
    scuff(x, y, big) {
      if (this.decals > 9000) return;
      this.decals++;
      const g = this.fg, r = this.rng, X = PADX + x, Y = 22 + y * KY;
      g.fillStyle = this.weather === 'snow' ? 'rgba(92,128,104,.30)' : this.weather === 'rain' ? 'rgba(62,44,26,.34)' : 'rgba(70,52,24,.22)';
      if (big) for (let i = 0; i < 9; i++) g.fillRect(X + r.range(-9, 9) | 0, Y + r.range(-3, 3) | 0, r.int(1, 4), 1); else g.fillRect(X | 0, Y | 0, 2, 1);
    }

    buildSky() {
      const L = this.look, w = 1400, c = mk(w, 100), g = c.getContext('2d'), r = this.rng;
      const a = L.sky[0], b = L.sky[1], bands = 14;
      const mix = (t) => { const p = (h, i) => parseInt(h.substr(1 + i * 2, 2), 16); return `rgb(${[0, 1, 2].map((i) => Math.round(p(a, i) + (p(b, i) - p(a, i)) * t)).join()})`; };
      for (let i = 0; i < bands; i++) { g.fillStyle = mix(i / (bands - 1)); g.fillRect(0, i * 7, w, 8); if (i) for (let x = i % 2; x < w; x += 2) g.fillRect(x, i * 7 - 1, 1, 1); }
      if (this.weather === 'night') for (let i = 0; i < 160; i++) { g.fillStyle = `rgba(255,255,255,${r.range(0.2, 0.9)})`; g.fillRect(r() * w | 0, r() * 60 | 0, 1, 1); }
      if (this.weather === 'dusk') { g.fillStyle = '#ffd98a'; g.beginPath(); g.arc(520, 70, 17, 0, 7); g.fill(); }
      if (this.weather === 'night') { g.fillStyle = '#e8ecff'; g.beginPath(); g.arc(450, 24, 9, 0, 7); g.fill(); g.fillStyle = L.sky[0]; g.beginPath(); g.arc(454, 21, 8, 0, 7); g.fill(); }
      g.fillStyle = this.weather === 'day' ? 'rgba(255,255,255,.75)' : 'rgba(255,220,220,.16)';
      for (let i = 0; i < 16; i++) { const x = r() * w, y = r.range(8, 46); for (let k = 0; k < 6; k++) { const s = r.range(8, 22); g.fillRect(x + r.range(-24, 24) | 0, y + r.range(-3, 3) | 0, s | 0, r.int(2, 5)); } }
      g.fillStyle = L.hill; for (let x = 0; x < w; x++) { const y = 66 + Math.sin(x * 0.011) * 9 + Math.sin(x * 0.031) * 4; g.fillRect(x, y | 0, 1, 100); }
      for (let x = 0; x < w;) { const bw = r.int(10, 30), bh = r.int(14, 50); g.fillStyle = L.city; g.fillRect(x, 92 - bh, bw, bh + 8); if (r() < 0.3) g.fillRect(x + bw / 2 | 0, 92 - bh - 8, 1, 8);
        if (L.lamp > 0.3) for (let y = 95 - bh; y < 90; y += 4) for (let k = 2; k < bw - 2; k += 3) if (r() < 0.35) { g.fillStyle = r() < 0.7 ? '#ffd98a' : '#bfe3ff'; g.fillRect(x + k, y, 1, 2); }
        x += bw + r.int(0, 9); }
      this.sky = c;
    }

    // Two poses of a 640px crowd tile: seated and arms up. Columns bob between them.
    buildCrowd() {
      const w = 640, h = 74, r = this.rng, L = this.look, T = this.home;
      const cols = [T.jersey, T.jersey, T.jersey, T.trim, T.jersey, '#d9d3c4', '#4d5563', '#8d5a4a', '#c9b38a'];
      const skins = ['#f0c39a', '#c98d5e', '#8d5a3a', '#5b3826'], seats = [];
      for (let row = 0; row < 11; row++) for (let x = 1 + (row % 2) * 2; x < w; x += 5) if (r() < 0.93) seats.push([x + r.int(0, 1), row, QS.shade(r.pick(cols), (0.5 + row * 0.055) * L.dim), QS.shade(r.pick(skins), (0.6 + row * 0.045) * L.dim), r()]);
      const make = (up) => {
        const c = mk(w, h), g = c.getContext('2d');
        g.fillStyle = QS.shade('#3b3b46', L.dim * 0.8); g.fillRect(0, 0, w, h);
        for (let row = 0; row < 11; row++) { g.fillStyle = QS.shade('#4a4a57', (0.5 + row * 0.05) * L.dim); g.fillRect(0, 6 + row * 6, w, 2); }
        for (const [x, row, col, sk, q] of seats) {
          const y = 3 + row * 6 - (up ? 1 : 0);
          g.fillStyle = col; g.fillRect(x, y + 3, 4, 4); g.fillStyle = sk; g.fillRect(x + 1, y, 2, 3);
          if (up && q < 0.75) { g.fillRect(x - 1, y - 1, 1, 4); g.fillRect(x + 4, y - 1, 1, 4); if (q < 0.1) { g.fillStyle = T.trim; g.fillRect(x - 2, y - 5, 7, 4); } }
        }
        for (let x = 0; x < w; x += 160) { g.fillStyle = QS.shade('#6a6a76', L.dim * 0.8); g.fillRect(x, 0, 6, h); for (let y = 2; y < h; y += 4) { g.fillStyle = 'rgba(0,0,0,.3)'; g.fillRect(x, y, 6, 1); } }
        return c;
      };
      this.crowd = [make(false), make(true)];
    }

    buildLamp() {
      const c = this.lamp = mk(74, 74), g = c.getContext('2d'), k = this.look.lamp, gr = g.createRadialGradient(37, 37, 0, 37, 37, 37);
      gr.addColorStop(0, `rgba(255,246,214,${0.75 * k})`); gr.addColorStop(0.25, `rgba(255,240,200,${0.2 * k})`); gr.addColorStop(1, 'rgba(255,240,200,0)'); g.fillStyle = gr; g.fillRect(0, 0, 74, 74);
    }
    // Ribbon messages are drawn once and then scrolled as an image.
    strip(msg, col) {
      const key = msg + col; let c = this.strips.get(key); if (c) return c;
      if (this.strips.size > 12) this.strips.clear();
      c = mk(msg.length * 7, 7); QS.pixText(c.getContext('2d'), msg, 0, 0, col, 1); this.strips.set(key, c); return c;
    }

    step(dt) { this.t += dt; for (const n of this.net) if (n.a) { n.t += dt; if (n.t > 1.6) n.a = 0; } this.cheer += ((this.want || 0.2) - this.cheer) * 0.03; if (this.boardT > 0) this.boardT -= dt; }
    say(text, secs) { this.board = text; this.boardT = secs || 3; }

    // cam = left edge in world units. g = scene, e = light layer (half resolution, additive).
    draw(g, e, cam, W, info) {
      const L = this.look, t = this.t;
      g.drawImage(this.sky, Math.round(QS.clamp(80 + cam * 0.12, 0, 1400 - W)), 0, W, 100, 0, -8, W, 100);
      // Floodlight towers behind the stands.
      for (let i = -1; i < 9; i++) {
        const x = Math.round(i * 330 + 60 - cam * 0.55);
        if (x < -80 || x > W + 80) continue;
        g.fillStyle = QS.shade('#59606b', L.dim * 0.8); g.fillRect(x - 2, 8, 4, 50); g.fillRect(x - 17, 4, 34, 13);
        for (let r = 0; r < 2; r++) for (let k = 0; k < 6; k++) { g.fillStyle = L.lamp > 0.2 ? '#fffbe6' : '#c8d3d6'; g.fillRect(x - 15 + k * 5, 6 + r * 5, 4, 4); }
        if (L.lamp > 0.2) {
          e.drawImage(this.lamp, x - 74, -64, 148, 148);
          e.fillStyle = `rgba(255,248,220,${0.035 * L.lamp})`; e.beginPath(); e.moveTo(x - 14, 14); e.lineTo(x + 14, 14); e.lineTo(x + 170, H); e.lineTo(x - 110, H); e.fill();
        }
      }
      // Stands: a wave of 20px columns.
      const off = ((cam * 0.92) % 640 + 640) % 640, c = this.cheer;
      for (let x = 0; x < W; x += 20) {
        const u = off + x, sx = u % 640, wave = Math.sin(t * (2 + c * 7) - u * 0.021) + Math.sin(t * 5.1 + (u / 20 | 0) * 2.4) * 0.6;
        const up = wave > 1.25 - c * 1.7, bob = up ? Math.round(Math.abs(Math.sin(t * 9 + u)) * 2 * c) : 0;
        const w1 = Math.min(20, 640 - sx);
        g.drawImage(this.crowd[up ? 1 : 0], sx, 0, w1, 74, x, 26 - bob, w1, 74);
        if (w1 < 20) g.drawImage(this.crowd[up ? 1 : 0], 0, 0, 20 - w1, 74, x + w1, 26 - bob, 20 - w1, 74);
      }
      if (c > 0.3 && !QS.calm) for (let i = 0; i < c * 3; i++) if (Math.random() < 0.3) { const x = Math.random() * W, y = 30 + Math.random() * 50; g.fillStyle = '#fff'; g.fillRect(x | 0, y | 0, 2, 2); e.fillStyle = 'rgba(255,255,255,.8)'; e.fillRect(x - 3, y - 3, 7, 7); }
      // Ribbon board and wall.
      g.fillStyle = '#120e12'; g.fillRect(0, 88, W, 13);
      const msg = this.boardT > 0 ? `   ${this.board}   +   ${this.board}   +` : `   ${this.home.city} ${this.home.name}   +   ${info || ''}   +`, mw = msg.length * 7;
      const col = this.boardT > 0 ? '#ffd23f' : '#ff9e6b', hot = this.boardT > 0 && Math.floor(t * 6) % 2 === 0;
      const ribbon = this.strip(msg, hot ? '#ffffff' : col);
      for (let x = -((cam * 0.95 + t * 28) % mw); x < W; x += mw) g.drawImage(ribbon, Math.round(x), 91);
      e.fillStyle = this.boardT > 0 ? 'rgba(255,200,70,.22)' : 'rgba(255,140,80,.10)'; e.fillRect(0, 86, W, 17);
      const aw = this.ads.width; for (let x = -((cam % aw + aw) % aw); x < W; x += aw) g.drawImage(this.ads, Math.round(x), 101); g.fillStyle = `rgba(8,8,20,${(1 - L.dim) * 1.1})`; g.fillRect(0, 101, W, 13); g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(0, 113, W, 3);
      // Turf.
      const fx = Math.round(cam) + PADX;
      g.fillStyle = '#23512b'; g.fillRect(0, 115, W, H - 115);
      g.drawImage(this.field, fx, 19, W, this.field.height - 19, 0, this.fy + 19, W, this.field.height - 19);
    }

    // The net kicks out where the ball lands and settles again.
    hitNet(side, y, z, a) { this.net[side] = { a, y, z, t: 0 }; }
    // Goals need depth: far post, back and floor behind the players; bar, near post and near netting in front.
    goal(g, cam, side, near) {
      const X = Math.round((side ? F.LEN : 0) - cam), s = side ? 1 : -1; if (X < -60 || X > 920) return;
      const Y0 = TOP + (F.MID - F.GH) * KY, Y1 = TOP + (F.MID + F.GH) * KY, Z = F.GZ, D = F.GD, top = 14, N = this.net[side], w = N.a ? N.a * Math.exp(-N.t * 3.2) * Math.cos(N.t * 15) : 0, line = 'rgba(245,245,250,.42)';
      const back = (u, v) => { let q = 0; if (w) { const y = F.MID - F.GH + u * F.GH * 2, z = v * Z, d = ((y - N.y) ** 2 + (z - N.z) ** 2) / 420; q = w * Math.exp(-d); } return [X + s * (D + (top - D) * v + q), Y0 + (Y1 - Y0) * u - v * (Z - 3)]; };
      g.lineWidth = 1; g.strokeStyle = line; g.beginPath();
      if (!near) {
        g.save(); g.fillStyle = 'rgba(8,14,20,.24)'; g.beginPath(); g.moveTo(X, Y0); g.lineTo(X + s * D, Y0); g.lineTo(X + s * D, Y1); g.lineTo(X, Y1); g.fill(); g.restore(); g.beginPath();
        for (let i = 0; i <= 12; i++) { const u = i / 12; for (let k = 0; k <= 6; k++) { const p = back(u, k / 6); if (k) g.lineTo(p[0], p[1]); else g.moveTo(p[0], p[1]); } } for (let k = 0; k <= 7; k++) for (let i = 0; i <= 12; i++) { const p = back(i / 12, k / 7); if (i) g.lineTo(p[0], p[1]); else g.moveTo(p[0], p[1]); }
        for (let i = 1; i < 6; i++) { const k = i / 6; g.moveTo(X + s * D * k, Y0); g.lineTo(X + s * Math.min(D * k, top + (D - top) * k * 0.6), Y0 - Z + 3); g.moveTo(X, Y0 - Z * k); g.lineTo(X + s * (D + (top - D) * k), Y0 - Z * k); } g.stroke();
        g.fillStyle = '#c9ced6'; g.fillRect(Math.min(X, X + s * D), Y0 - 1, D, 2); g.fillStyle = '#e9edf2'; g.fillRect(X - 1, Y0 - Z, 3, Z + 1); g.fillStyle = '#9aa3b0'; g.fillRect(X + (side ? 1 : -1), Y0 - Z, 1, Z); return;
      }
      for (let i = 1; i < 6; i++) { const k = i / 6; g.moveTo(X + s * D * k, Y1); g.lineTo(X + s * Math.min(D * k, top + (D - top) * k * 0.6), Y1 - Z + 3); g.moveTo(X, Y1 - Z * k); g.lineTo(X + s * (D + (top - D) * k), Y1 - Z * k); } for (let i = 0; i <= 12; i++) { const y = Y0 + (Y1 - Y0) * i / 12 - Z; g.moveTo(X, y); g.lineTo(X + s * top, y + 3); } g.moveTo(X + s * 7, Y0 - Z); g.lineTo(X + s * 7, Y1 - Z); g.stroke();
      g.fillStyle = '#c9ced6'; g.fillRect(Math.min(X, X + s * D), Y1 - 1, D, 2); g.fillStyle = '#12151c'; g.fillRect(X - 2, Y0 - Z - 1, 5, Y1 - Y0 + 2); g.fillRect(X - 2, Y1 - Z - 1, 5, Z + 2); g.fillStyle = '#fbfcff'; g.fillRect(X - 1, Y0 - Z, 3, Y1 - Y0); g.fillRect(X - 1, Y1 - Z, 3, Z); g.fillStyle = '#b4bcc8'; g.fillRect(X + 1, Y1 - Z + 2, 1, Z - 2);
    }
    flag(g, cam, side, y, t) { const X = Math.round((side ? F.LEN : 0) - cam), Y = Math.round(TOP + y * KY); if (X < -20 || X > 900) return; g.fillStyle = '#f0ede0'; g.fillRect(X, Y - 22, 2, 22); g.fillStyle = '#ff6a4d'; for (let i = 0; i < 9; i++) g.fillRect(X + 2 + i, Y - 22 + Math.round(Math.sin(t * 7 + i * 0.6) * (i / 9) * 1.6), 1, 7 - Math.floor(i / 2)); }
  }
  QS.Stadium = Stadium;
})(globalThis.QS);
