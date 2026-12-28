// One seven-a-side match: ball physics, players, AI, keepers, fouls and restarts. No DOM access.
(function (QS) {
  'use strict';
  const { F, PHYS, clamp, lerp, dist } = QS, G = PHYS.GRAV, PI = Math.PI;
  const DOWN = { slide: 1, fall: 1, save: 1 };

  class Match {
    // o: { teams:[{rat,form}], diff, weather, rng, half (seconds), human: 0 or -1, cup, training }
    constructor(o) {
      this.o = o; this.rng = o.rng; this.human = o.human == null ? 0 : o.human; this.diff = QS.DIFFS[o.diff] || QS.DIFFS.pro; this.wx = QS.WEATHER[o.weather] || QS.WEATHER.day;
      this.roll = PHYS.ROLL + this.wx.roll; this.t = 0; this.half = 1; this.clock = 0; this.len = o.half || 120; this.score = [0, 0]; this.iron = [0, 0]; this.events = [];
      this.stats = [0, 1].map(() => ({ shots: 0, on: 0, pass: 0, passOk: 0, tackles: 0, saves: 0, fouls: 0, corners: 0, poss: 0, volleys: 0, yellow: 0, red: 0 }));
      this.scorers = []; this.inp = { x: 0, y: 0, sprint: false }; this.players = []; this.path = []; this.auto = this.human < 0;
      for (let t = 0; t < 2; t++) {
        const r = Object.assign({}, o.teams[t].rat); if (this.human >= 0 && t !== this.human) for (const k in r) r[k] = clamp(r[k] + this.diff.add, 0, 12);
        o.teams[t].r = r; o.teams[t].slots = QS.FORMS[o.teams[t].form || '2-3-1'].s;
        for (let i = 0; i < 7; i++) this.players.push({
          id: t * 7 + i, team: t, ix: i, gk: i === 0, r, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, px: 0, py: 0, pz: 0, dx: 0, dy: 0, want: 0, ang: t ? PI : 0, face: t ? -1 : 1, anim: 'idle', ph: 0,
          act: null, at: 0, cd: 0, stun: 0, sta: 1, imm: 0, dec: 0, run: 0, tk: 0, cards: 0, off: false, trait: this.rng(), skin: this.rng.int(0, 3), hair: this.rng.int(0, 4), num: i === 0 ? 1 : [4, 5, 7, 8, 6, 9][i - 1],
        });
      }
      this.ball = { x: F.LEN / 2, y: F.MID, z: 0, vx: 0, vy: 0, vz: 0, px: F.LEN / 2, py: F.MID, pz: 0, curl: 0, owner: null, last: 0, lastP: null, target: null, shot: null };
      this.ctrl = this.players[6]; this.swT = 0; this.first = this.rng() < 0.5 ? 0 : 1; this.kickoff(this.first);
    }
    emit(type, d) { this.events.push(Object.assign({}, d, { type })); }
    dir(t) { return t ? -1 : 1; }
    goalX(t) { return t ? 0 : F.LEN; }                       // the goal team t attacks
    side(t) { return this.players.filter((p) => p.team === t && !p.off); }
    get minute() { const k = Math.min(1, this.clock / this.len); return this.half === 3 ? 90 + Math.floor(k * 15) : (this.half - 1) * 45 + Math.floor(k * 45); }
    get possession() { const a = this.stats[0].poss, b = this.stats[1].poss; return a + b ? Math.round(a / (a + b) * 100) : 50; }

    // ----- ball ---------------------------------------------------------------------------
    phys(b) {
      b.x += b.vx; b.y += b.vy; b.z += b.vz;
      if (b.z > 0 || b.vz > 0) { b.vz -= G; b.vy += b.curl; if (b.z <= 0) { b.z = 0; b.curl *= 0.3; if (b.vz < -1) { b.vz *= -PHYS.BOUNCE; b.vx *= 0.8; b.vy *= 0.8; return 1; } b.vz = 0; } } else { b.z = 0; b.vx *= this.roll; b.vy *= this.roll; b.curl = 0; }
      return 0;
    }
    predict() {
      const s = this.ball, b = { x: s.x, y: s.y, z: s.z, vx: s.vx, vy: s.vy, vz: s.vz, curl: s.curl }; this.path.length = 0;
      for (let i = 1; i <= 132; i++) { this.phys(b); if (i % 3 === 0) { this.path.push({ t: i, x: b.x, y: b.y, z: b.z }); if (b.x < -20 || b.x > F.LEN + 20 || b.y < -14 || b.y > F.W + 14) break; } }
    }
    speed(p) { return (1.86 + p.r.pace * 0.045) * (this.human >= 0 && p.team !== this.human ? this.diff.spd : 1); }
    // Earliest moment this player can reach the moving ball.
    meet(p, reach) {
      const v = this.speed(p) * 1.22; let last = null;
      for (const q of this.path) { last = q; if (q.z < (reach || 22) && Math.hypot(q.x - p.x, q.y - p.y) <= 9 + Math.max(0, q.t - 5) * v) return q; }
      return last ? { x: clamp(last.x, 4, F.LEN - 4), y: clamp(last.y, 4, F.W - 4), z: 0, t: 150 + Math.hypot(last.x - p.x, last.y - p.y) } : { x: this.ball.x, y: this.ball.y, z: 0, t: 0 };
    }
    release(p, target) { const b = this.ball; b.owner = null; b.target = target || null; b.last = p.team; b.lastP = p; b.shot = null; b.curl = 0; p.cd = 16; if (this.state === 'restart') { this.state = 'live'; this.rs = null; } this.dead = 0; b.rel = this.t; }
    take(p) {
      const b = this.ball, o = b.lastP; if (b.target && o && o.team === p.team && o !== p) { this.stats[p.team].passOk++; this.heat(p.team, 4); this.emit('received', { p }); } else if (o && o.team !== p.team && b.last !== p.team) this.emit('won', { p });
      b.owner = p; b.last = p.team; b.lastP = p; b.target = null; b.shot = null; b.vx = b.vy = b.vz = b.curl = 0; b.z = p.gk && this.inBox(p) ? 14 : 0; p.dec = p.gk ? 45 : 17 * this.diff.think; p.prime = null; p.hold = 0;
      if (p.team === this.human) this.setCtrl(p);
    }
    heat(t, n) { this.iron[t] = clamp(this.iron[t] + n * (this.human >= 0 && t !== this.human ? 0.55 : 1), 0, 100); }
    inBox(p) { const x = p.team ? F.LEN - p.x : p.x; return x < F.BD && Math.abs(p.y - F.MID) < F.BW; }
    near(p, team) { let m = 1e9, w = null; for (const q of this.players) if (q.team === team && !q.off && q !== p && !DOWN[q.act]) { const d = dist(p, q); if (d < m) { m = d; w = q; } } return { d: m, p: w }; }

    // ----- kicks --------------------------------------------------------------------------
    face(p, x, y) { p.ang = Math.atan2(y - p.y, x - p.x); if (Math.abs(x - p.x) > 2) p.face = x > p.x ? 1 : -1; }
    start(p) { const b = this.ball; if (b.owner === p) { b.x = p.x + Math.cos(p.ang) * 7; b.y = p.y + Math.sin(p.ang) * 5; if (this.rs && this.rs.type === 'throw') b.z = 27; else if (!(p.gk && b.z > 4)) b.z = 0; } p.act = p.anim = this.rs && this.rs.type === 'throw' || (p.gk && b.z > 4) ? 'throw' : 'kick'; p.at = 0; p.ph = 1; }
    // Picks the teammate a player is steering toward.
    findMate(p, dx, dy, lob) {
      const n = Math.hypot(dx, dy); if (n < 0.2) { dx = Math.cos(p.ang); dy = Math.sin(p.ang); } else { dx /= n; dy /= n; }
      let best = null, bs = -1e9;
      for (const q of this.players) {
        if (q.team !== p.team || q === p || q.off || q.gk && dx * this.dir(p.team) > -0.5) continue;
        const ex = q.x + q.vx * 18 - p.x, ey = q.y + q.vy * 18 - p.y, d = Math.hypot(ex, ey) || 1, c = (ex * dx + ey * dy) / d; if (c < 0.45 || d < 26 || d > (lob ? 760 : 560)) continue;
        const s = c * 2.4 - d / (lob ? 1100 : 620) + (lob ? 0 : Math.min(this.lane(p, q), 30) / 90); if (s > bs) { bs = s; best = q; }
      }
      return best;
    }
    lane(a, q) { const dx = q.x - a.x, dy = q.y - a.y, L = dx * dx + dy * dy || 1; let m = 99; for (const o of this.players) { if (o.team === a.team || o.off) continue; const k = ((o.x - a.x) * dx + (o.y - a.y) * dy) / L; if (k < 0.02 || k > 1.05) continue; m = Math.min(m, Math.hypot(a.x + dx * k - o.x, a.y + dy * k - o.y) / (0.6 + k * 0.6)); } return m; }
    kickTo(p, mate, kind, tx, ty) {
      if (!mate && tx == null) { tx = clamp(p.x + this.dir(p.team) * 420, 40, F.LEN - 40); ty = F.MID; }   // nobody to find: clear it upfield
      const b = this.ball, r = this.rng; if (mate) { const d0 = dist(p, mate), T = kind === 'lob' ? clamp(d0 / 5, 36, 84) : d0 / 6.2; tx = mate.x + clamp(mate.vx * T * 0.85, -130, 130) + (kind === 'lob' ? this.dir(p.team) * 12 : 0); ty = mate.y + clamp(mate.vy * T * 0.85, -90, 90); }
      tx = clamp(tx, 12, F.LEN - 12); ty = clamp(ty, 12, F.W - 12); this.face(p, tx, ty); this.start(p);
      const press = this.near(p, 1 - p.team).d < 26 ? 1.5 : 1, e = r.gauss() * (0.062 - p.r.pass * 0.0046) * press; let dx = tx - b.x, dy = ty - b.y; const c = Math.cos(e), s = Math.sin(e), qx = dx * c - dy * s, qy = dx * s + dy * c, d = Math.hypot(qx, qy) || 1;
      this.release(p, mate); this.stats[p.team].pass++;
      if (kind === 'lob') { const T = clamp(d / 5, 36, 84); b.vx = qx / T; b.vy = qy / T; b.vz = G * T / 2 - b.z / T; } else { const v = clamp(d * (1 - this.roll) + 3.7, 4.6, 12); b.vx = qx / d * v; b.vy = qy / d * v; b.vz = b.z > 4 ? 0.2 : 0; }
      if (p.team === this.human && mate) this.setCtrl(mate); this.predict(); this.emit('pass', { p, kind });
    }
    pass(p, dx, dy, lob) {
      const m = this.findMate(p, dx, dy, lob); if (m) return this.kickTo(p, m, lob ? 'lob' : 'ground');
      const n = Math.hypot(dx, dy) || 1, ux = n > 0.2 ? dx / n : Math.cos(p.ang), uy = n > 0.2 ? dy / n : Math.sin(p.ang); this.kickTo(p, null, lob ? 'lob' : 'ground', p.x + ux * (lob ? 330 : 210), p.y + uy * (lob ? 200 : 150));
    }
    // aim -1 (far post) to 1 (near post); power 0 to 1; q = volley quality, or null for a normal shot.
    shoot(p, power, aim, q) {
      const b = this.ball, r = this.rng, gx = this.goalX(p.team); if (b.owner === p) { this.face(p, gx, F.MID); this.start(p); }
      const d = Math.hypot(gx - b.x, F.MID - b.y), vol = q != null, hot = this.iron[p.team] >= 100, perf = vol && q >= 1, press = this.near(p, 1 - p.team).d < 22 ? 1.3 : 1;
      if (hot) this.iron[p.team] = 0; const head = vol && b.z > 25;
      let spd = 8.4 + power * 3.7 + p.r.shot * 0.12 + (hot ? 2 : 0) + (vol ? (q - 0.5) * 2.4 : 0) - (head ? 2 : 0);
      const sg = (12.5 + d * 0.07) * (1.4 - p.r.shot * 0.062) * press * (hot || perf ? 0.5 : 1) * (vol && !perf ? 1.75 - q * 0.6 : 1);
      const ty = F.MID + clamp(aim, -1, 1) * 37 + r.gauss() * sg, over = Math.max(0, power - 0.9) * 170, zt = Math.max(1, 3 + Math.pow(power, 1.6) * 34 + over + r.gauss() * sg * 0.55);
      const dx = gx - b.x, dy = ty - b.y, D = Math.hypot(dx, dy) || 1, T = D / spd; this.release(p); this.lastShot = { t: this.t, p };
      b.vx = dx / T; b.vy = dy / T; b.vz = (zt - b.z) / T + G * T / 2; b.curl = vol ? 0 : clamp(-aim * 0.012, -0.012, 0.012); b.vy -= b.curl * T / 2;
      const on = Math.abs(ty - F.MID) < F.GH && zt < F.GZ; b.shot = { team: p.team, by: p, t: 0, hot, q, on, d, seen: 0 }; this.stats[p.team].shots++; if (on) { this.stats[p.team].on++; this.heat(p.team, 8); }
      if (vol) { p.act = p.anim = head ? 'head' : 'volley'; p.at = 0; p.ph = 1; this.face(p, gx, F.MID); p.cd = 16; if (perf) { this.stats[p.team].volleys++; this.heat(p.team, 25); } }
      this.predict(); this.emit('shot', { p, hot, q, head, power, d });
    }

    // ----- human actions (dx, dy = held direction) -------------------------------------------
    can(p) { return p && !p.off && !p.stun && !DOWN[p.act]; }
    aPass(lob, tx, ty) {
      const p = this.ctrl, b = this.ball, i = this.inp; if (this.state === 'restart') { if (this.ready && this.rs.team === this.human) this.pass(this.rs.p, i.x, i.y, lob || this.rs.type === 'goalkick' && !lob && false); return; }
      if (this.state !== 'live') return; if (b.owner === p) return this.pass(p, tx == null ? i.x : tx - p.x, ty == null ? i.y : ty - p.y, lob);
      if (!b.owner && b.target === p) { p.next = { lob, dx: tx == null ? i.x : tx - p.x, dy: ty == null ? i.y : ty - p.y, t: 40 }; return; }   // one-touch pass
      if (b.owner && b.owner.team === this.human) return; this.switchTo();
    }
    aShoot(power, aim) {
      const p = this.ctrl, b = this.ball; if (this.state === 'restart') { const s = this.rs; if (this.ready && s.team === this.human) { if (s.type === 'free' || s.type === 'corner') this.shoot(s.p, power, aim); else this.pass(s.p, this.inp.x, this.inp.y, true); } return true; }
      if (this.state !== 'live' || b.owner !== p || !this.can(p)) return false; this.shoot(p, power, aim); return true;
    }
    aStrike(aim) { const p = this.ctrl; if (this.state === 'live' && !this.ball.owner && this.can(p) && !p.cd) { p.prime = { t: 0, aim }; return true; } return false; }
    aTackle() { const p = this.ctrl, o = this.ball.owner; if (this.state === 'live' && this.can(p) && !p.gk && !(o && o.team === p.team)) this.tackle(p); }
    aSlide() { const p = this.ctrl, b = this.ball; if (this.state !== 'live' || !this.can(p) || p.gk) return; if (b.owner === p) this.skill(p); else if (!b.owner || b.owner.team !== p.team) this.slide(p, this.inp.x, this.inp.y); }
    setCtrl(p) { if (this.human < 0 || this.ctrl === p || p.off) return; this.ctrl = p; this.swT = 0; this.emit('ctrl', { p }); }
    switchTo() {
      let best = null, bs = 1e9; const b = this.ball, g = this.goalX(1 - this.human);
      for (const p of this.side(this.human)) { if (p.gk || p === this.ctrl || p.stun) continue; const goalside = Math.abs(p.x - g) < Math.abs(b.x - g) ? 0 : 70, s = (b.owner ? dist(p, b) : this.meet(p).t * 2) + goalside; if (s < bs) { bs = s; best = p; } }
      if (best) this.setCtrl(best);
    }

    // ----- challenges ----------------------------------------------------------------------
    tackle(p) { if (p.tk > 0) return; p.act = p.anim = 'tackle'; p.at = 0; p.ph = 0; p.tk = 44; p.rolled = false; const o = this.ball.owner; if (o) this.face(p, o.x, o.y); }
    slide(p, dx, dy) { if (p.tk > 0) return; const n = Math.hypot(dx, dy); if (n > 0.2) { p.ang = Math.atan2(dy, dx); } else if (this.ball.owner) this.face(p, this.ball.x, this.ball.y); if (Math.abs(Math.cos(p.ang)) > 0.1) p.face = Math.cos(p.ang) > 0 ? 1 : -1; p.act = p.anim = 'slide'; p.at = 0; p.ph = 0; p.tk = 80; p.rolled = false; p.vx = Math.cos(p.ang) * 4.5; p.vy = Math.sin(p.ang) * 3.6; this.emit('slide', { p }); }
    skill(p) { if (p.sta < 0.18 || p.imm > 0 || p.act) return; p.sta -= 0.16; p.act = p.anim = 'spin'; p.at = 0; p.ph = 0; p.imm = 24; p.sk = this.near(p, 1 - p.team).d < 34; const s = this.speed(p) * 1.5; p.vx = Math.cos(p.ang) * s; p.vy = Math.sin(p.ang) * s; this.emit('skill', { p }); }
    knock(p, o) {   // p wins the ball from o
      const b = this.ball, r = this.rng; this.stats[p.team].tackles++; this.heat(p.team, 9); o.stun = 26; o.act = null; o.cd = 26; b.lastP = o;
      if (r() < 0.62) { b.owner = null; this.take(p); } else { b.owner = null; b.target = null; b.last = p.team; b.lastP = p; b.vx = Math.cos(p.ang) * r.range(2, 4) + r.range(-1, 1); b.vy = Math.sin(p.ang) * r.range(2, 4) + r.range(-1, 1); b.vz = r.range(0, 1.4); p.cd = 6; this.predict(); }
      this.emit('tackle', { p, o });
    }
    foul(p, o) {
      this.stats[p.team].fouls++; const b = this.ball, g = this.goalX(o.team), behind = Math.cos(p.ang - o.ang) > 0.3, box = Math.abs(o.x - g) < F.BD && Math.abs(o.y - F.MID) < F.BW; o.act = o.anim = 'fall'; o.at = 0; o.ph = 0; b.owner = null; b.shot = null; b.target = null; b.vx *= 0.3; b.vy *= 0.3;
      let card = null; if (behind && this.rng() < 0.22 || this.rng() < 0.08) { p.cards++; card = p.cards > 1 ? 'red' : 'yellow'; this.stats[p.team][card]++; if (card === 'red') { p.off = true; if (this.ctrl === p) this.switchTo(); } }
      this.emit('foul', { p, o, card, box }); this.stop(box ? 'pen' : 'free', o.team, clamp(o.x, 12, F.LEN - 12), clamp(o.y, 12, F.W - 12), 80);
    }
    challenges() {
      const b = this.ball, o = b.owner, r = this.rng;
      for (const p of this.players) {
        if (p.off || (p.act !== 'tackle' && p.act !== 'slide') || p.rolled) continue;
        const sl = p.act === 'slide'; if (sl ? p.at > 24 : p.at < 3 || p.at > 11) continue;
        if (!o) { if (sl && dist(p, b) < 15 && b.z < 12) { p.rolled = true; b.vx = Math.cos(p.ang) * 5; b.vy = Math.sin(p.ang) * 4; b.vz = 0.8; b.last = p.team; b.lastP = p; b.shot = null; b.target = null; p.cd = 12; this.predict(); this.emit('block', { p }); } continue; }
        if (o.team === p.team || (o.gk && this.inBox(o))) continue; const db = dist(p, b), dp = dist(p, o); if (db > (sl ? 17 : 18) && dp > 13) continue;
        p.rolled = true; if (o.imm > 0) { p.stun = 30; if (o.sk) { this.heat(o.team, 12); this.emit('beat', { p: o, o: p }); } continue; }
        const behind = Math.cos(p.ang - o.ang) > 0.45, edge = (p.r.def - o.r.ctl) * 0.035, win = clamp((sl ? 0.66 : 0.5) + edge + (o.sprint ? 0.12 : 0) - (behind ? 0.24 : 0), 0.12, 0.93);
        if (r() < win) this.knock(p, o); else if (r() < (sl ? (behind ? 0.85 : 0.5) : behind ? 0.16 : 0.05)) { this.foul(p, o); return; } else if (sl) { o.stun = 14; } else p.stun = 24;
      }
    }

    // ----- restarts ------------------------------------------------------------------------
    stop(type, team, x, y, wait) { this.state = 'dead'; this.dead = 0; this.nextRs = { type, team, x, y, wait: wait || 45 }; this.ball.target = null; for (const p of this.players) p.prime = p.next = null; }
    kickoff(team) {
      this.scored = null;
      for (const p of this.players) {
        if (p.off) continue; const d = this.dir(p.team), s = p.gk ? [0.02, 0.5] : this.o.teams[p.team].slots[p.ix - 1], a = Math.min(s[0] * 0.72, 0.44); p.x = d > 0 ? a * F.LEN : F.LEN - a * F.LEN; p.y = s[1] * F.W; p.px = p.x; p.py = p.y; p.vx = p.vy = p.z = p.vz = p.pz = 0; p.act = null; p.stun = 0; p.cd = 0; p.ang = d > 0 ? 0 : PI; p.face = d; p.sta = Math.min(1, p.sta + 0.3); p.prime = p.next = null;
      }
      const L = this.side(team).filter((p) => !p.gk), k = L[L.length - 1], b = this.ball; k.x = k.px = F.LEN / 2 - this.dir(team) * 8; k.y = k.py = F.MID; const m = L[L.length - 2]; m.x = m.px = F.LEN / 2 - this.dir(team) * 60; m.y = m.py = F.MID + 60;
      Object.assign(b, { x: F.LEN / 2, y: F.MID, z: 0, vx: 0, vy: 0, vz: 0, px: F.LEN / 2, py: F.MID, pz: 0, curl: 0, owner: null, target: null, shot: null }); this.state = 'restart'; this.rs = { type: 'kickoff', team, x: b.x, y: b.y, t: 0, p: k }; b.owner = k; b.last = team; b.lastP = k; this.ready = false; if (team === this.human) this.setCtrl(k); else if (this.human >= 0) this.switchTo(); this.emit('restart', { kind: 'kickoff', team });
    }
    beginRestart() {
      const n = this.nextRs, b = this.ball; this.nextRs = null;
      if (n.type === 'kickoff') return this.kickoff(n.team);
      if (n.type === 'pen') { this.state = 'pen'; this.pen = { team: n.team }; Object.assign(b, { x: this.goalX(n.team) - this.dir(n.team) * F.SPOT, y: F.MID, z: 0, vx: 0, vy: 0, vz: 0, shot: null, owner: null }); this.emit('penalty', { team: n.team }); if (this.o.autoPen !== false) this.resolvePen(this.rng() < 0.76); return; }
      let k = null, m = 1e9; for (const p of this.side(n.team)) { if (p.gk !== (n.type === 'goalkick')) continue; const d = dist(p, n); if (d < m) { m = d; k = p; } }
      if (!k) k = this.side(n.team)[0];   // nobody else left: whoever is still on takes it
      this.state = 'restart'; this.ready = false; this.rs = { type: n.type, team: n.team, x: n.x, y: n.y, t: 0, p: k }; Object.assign(b, { x: n.x, y: n.y, z: n.type === 'throw' ? 26 : 0, vx: 0, vy: 0, vz: 0, curl: 0, owner: null, shot: null, target: null }); b.px = b.x; b.py = b.y; b.pz = b.z;
      if (n.type === 'corner') this.stats[n.team].corners++; if (n.team === this.human) this.setCtrl(k); this.emit('restart', { kind: n.type, team: n.team });
    }
    resolvePen(scored, saved) {
      const t = this.pen.team, k = this.side(t).filter((p) => !p.gk).pop(); this.pen = null; this.stats[t].shots++; if (scored || saved) this.stats[t].on++;
      if (scored) { this.ball.lastP = k; this.goal(t, k, true); } else { if (saved) this.stats[1 - t].saves++; this.stop('goalkick', 1 - t, this.goalX(t) - this.dir(t) * 50, F.MID + 40, 30); }
    }
    goal(t, by, pen) {
      const own = by && by.team !== t; this.score[t]++; this.heat(1 - t, 18); const s = this.ball.shot; this.scorers.push({ team: t, num: by ? by.num : 9, min: this.minute + 1, own, pen });
      this.emit('goal', { team: t, by, own, pen, volley: s && s.q >= 1, hot: s && s.hot, d: s ? s.d : 0 }); this.ball.shot = null; this.stop('kickoff', 1 - t, F.LEN / 2, F.MID, 190); this.scored = { team: t, by }; if (this.half === 3) this.finish();
    }
    finish() { this.state = 'over'; this.emit('over', {}); }

    // ----- AI ------------------------------------------------------------------------------
    go(p, x, y, pace) { const dx = x - p.x, dy = y - p.y, d = Math.hypot(dx, dy); if (d < 3) { p.want = 0; return; } p.dx = dx / d; p.dy = dy / d; p.want = (pace || 1) * Math.min(1, d / 26 + 0.15); }
    think(p) {
      const b = this.ball, o = b.owner, d = this.dir(p.team), cpu = !(p.team === this.human);
      if (o === p) return p.gk ? this.keeperBall(p) : this.carry(p);
      if (p.gk) return this.keeper(p);
      if (!o && this.state === 'live') {
        if (this.chase[p.team] === p || b.target === p) { const m = this.mt[p.id] || this.meet(p); this.go(p, m.x, m.y, 1.3); if (m.t < 30) p.want = Math.max(p.want, 0.5); return; }
      }
      const att = (o ? o.team : b.last) === p.team, a = d > 0 ? b.x / F.LEN : 1 - b.x / F.LEN, s = this.o.teams[p.team].slots[p.ix - 1], late = this.half === 2 && this.clock > this.len * 0.75 ? (this.score[p.team] < this.score[1 - p.team] ? 0.06 : 0) : 0;
      let fx = clamp(s[0] + (a - 0.45) * 0.62 + (att ? 0.09 + late : -0.05), 0.07, 0.9), fy = clamp(s[1] + (b.y / F.W - 0.5) * (att ? 0.16 : 0.42), 0.06, 0.94), pace = 0.95;
      if (att && this.state === 'live') {
        // Forward runs into space, and support near the carrier.
        if (p.run > 0) { p.run--; fx = Math.min(0.92, Math.max(fx, a) + 0.13); pace = 1.28; } else if (p.ix >= 3 && a > 0.3 && this.rng() < 0.0045 + p.trait * 0.004) p.run = 80;
        if (a > 0.72 && p.ix >= 3 && p.ix < 7) { fx = Math.max(fx, 0.84 + p.trait * 0.06); fy = lerp(fy, 0.5 + (s[1] - 0.5) * 0.7, 0.6); }
      }
      let x = d > 0 ? fx * F.LEN : F.LEN - fx * F.LEN, y = fy * F.W;
      if (this.state === 'restart' && this.rs) {
        const R = this.rs; if (R.p === p) { this.go(p, R.x - (R.type === 'throw' ? 0 : d * 7), R.y, 1.5); return; }
        if (R.type === 'corner' || R.type === 'free' && Math.abs(R.x - this.goalX(R.team)) < 380) { const gx = this.goalX(R.team), sd = this.dir(R.team); if (p.team === R.team ? p.ix > 1 : true) { x = gx - sd * (p.team === R.team ? 60 + (p.ix * 37) % 90 : 34 + (p.ix * 41) % 90); y = F.MID + ((p.ix * 53) % 140 - 70) * 0.8; pace = 1.2; } }
        if (p.team !== R.team) { const q = Math.hypot(x - R.x, y - R.y); if (q < 78) { const gx = this.goalX(R.team); x = R.x + Math.sign(gx - R.x || 1) * 80; y = lerp(y, F.MID, 0.3); } }
        this.go(p, x, y, pace); return;
      }
      if (o && o.gk && !att) { const gx = p.team ? 0 : F.LEN; if (Math.abs(x - gx) < F.BD + 30) x = gx + d * -(F.BD + 30); } else if (!att && o) {
        const rank = this.press[p.team].indexOf(p), g = 1 - p.team ? F.LEN : 0, own = p.team ? F.LEN : 0; void g;
        if (rank === 0) {
          const dd = dist(p, o), soft = !cpu && dist(this.ctrl, o) < 150, lead = clamp(dd / 5, 0, 24); let tx = o.x + o.vx * lead, ty = o.y + o.vy * lead; const gx = own - o.x, gy = F.MID - o.y, gd = Math.hypot(gx, gy) || 1, off = soft ? 60 : dd > 60 ? 18 : 9; tx += gx / gd * off; ty += gy / gd * off;
          this.go(p, tx, ty, 1.24); if (!soft && dd < 24 && p.tk <= 0 && !o.gk) { const k = cpu ? this.diff.tackle : 0.55; if (this.rng() < 0.05 * k) this.tackle(p); else if (cpu && dd > 14 && this.rng() < 0.004 * k && Math.abs(o.x - own) > F.BD) this.slide(p, o.x + o.vx * 8 - p.x, o.y + o.vy * 8 - p.y); } return;
        }
        if (rank === 1) { const gx = own - o.x, gy = F.MID - o.y, gd = Math.hypot(gx, gy) || 1; this.go(p, o.x + gx / gd * Math.min(74, gd * 0.5), o.y + gy / gd * Math.min(74, gd * 0.5), 1.15); return; }
        // Everyone else marks goal-side of the nearest free opponent.
        let q = null, m = 170; for (const e of this.players) { if (e.team === p.team || e.gk || e === o || e.off) continue; const k = Math.hypot(e.x - x, e.y - y); if (k < m && this.marks.get(e) == null) { m = k; q = e; } }
        if (q) { this.marks.set(q, p); x = lerp(x, q.x + Math.sign(own - q.x) * 22, 0.62); y = lerp(y, q.y + (F.MID - q.y) * 0.1, 0.62); pace = 1.1; }
      }
      this.go(p, x, y, pace);
    }
    carry(p) {
      const d = this.dir(p.team), gx = this.goalX(p.team), gd = Math.hypot(gx - p.x, F.MID - p.y), r = this.rng, np = this.near(p, 1 - p.team), cpu = p.team !== this.human;
      if (--p.dec > 0) { p.want = p.pace || 1; if (np.d < 25 && p.imm <= 0 && r() < 0.006 * (cpu ? this.diff.tackle : 1)) this.skill(p); return; }
      p.dec = Math.round(r.range(6, 13) * (cpu ? this.diff.think : 1)); p.hold = (p.hold || 0) + 1;
      const wide = Math.abs(p.y - F.MID), ang = Math.abs(gx - p.x) / (gd || 1);
      if (gd < 350 && Math.abs(gx - p.x) > 14) {
        const ln = this.lane(p, { x: gx, y: F.MID }), xg = (1 - gd / 390) * (0.35 + ang * 0.75) * (ln > 9 ? 1 : 0.55);
        if (xg > r.range(0.3, 0.72)) { const keep = this.players[(1 - p.team) * 7], a = keep.y > F.MID ? -1 : 1; return this.shoot(p, clamp(r.range(0.35, 0.86) + gd / 2600, 0.2, 0.97), a * r.range(0.35, 1) * (r() < 0.8 ? 1 : -1)); }
      }
      // Crosses from the wing, looking for a volley.
      if (Math.abs(gx - p.x) < 250 && wide > 85 && r() < 0.42) { const L = this.side(p.team).filter((q) => q !== p && !q.gk && Math.abs(q.x - gx) < 230 && Math.abs(q.y - F.MID) < 95); if (L.length) return this.kickTo(p, r.pick(L), 'lob'); }
      let best = null, bs = -9;
      for (const q of this.side(p.team)) {
        if (q === p) continue; const D = dist(p, q); if (D < 50 || D > 520) continue; const pr = (q.x - p.x) * d, ln = this.lane(p, q), op = this.near(q, 1 - p.team).d;
        const s = pr / 330 + Math.min(ln, 44) / 44 * 1.15 + Math.min(op, 90) / 90 * 0.55 - D / 900 - (q.gk ? 0.9 : 0) + (q.run > 0 ? 0.25 : 0) + r.range(-0.14, 0.14); if (s > bs) { bs = s; best = q; best_ln = ln; }
      }
      const need = np.d < 30 ? 1.16 : np.d < 62 ? 1.55 : 1.9 - Math.min(0.5, p.hold * 0.03);
      if (best && bs > need) return this.kickTo(p, best, best_ln < 15 && dist(p, best) > 150 ? 'lob' : 'ground');
      const own = Math.abs(p.x - (p.team ? F.LEN : 0)); if (own < 230 && np.d < 26 && r() < 0.5) return this.kickTo(p, null, 'lob', p.x + d * 420, p.y > F.MID ? F.W - 50 : 50);
      // Dribble toward goal through the emptiest channel.
      const base = Math.atan2(F.MID - p.y, gx - p.x); let ba = base, sc = -1e9;
      for (let i = -4; i <= 4; i++) { const a = base + i * 0.36, cx = Math.cos(a), cy = Math.sin(a); let s = Math.cos(i * 0.36) * 1.1; for (const k of [34, 72]) { const x = p.x + cx * k, y = p.y + cy * k; if (y < 14 || y > F.W - 14 || x < 10 || x > F.LEN - 10) s -= 1.2; for (const o of this.players) if (o.team !== p.team && !o.off) { const q = Math.hypot(o.x - x, o.y - y); if (q < 46) s -= (46 - q) / 46 * (k === 34 ? 0.9 : 0.6); } } s += r.range(0, 0.1); if (s > sc) { sc = s; ba = a; } }
      p.dx = Math.cos(ba); p.dy = Math.sin(ba); p.want = p.pace = np.d > 60 && p.sta > 0.3 ? 1.22 : 1;
    }
    keeperBall(p) {
      p.want = 0; if (p.team === this.human && !this.auto && this.ctrl === p && (this.inp.x || this.inp.y)) { p.dx = this.inp.x; p.dy = this.inp.y; p.want = this.inBox({ team: p.team, x: p.x + p.dx * 14, y: p.y + p.dy * 14 }) ? 0.8 : 0; }
      p.hold = (p.hold || 0) + 1; if (p.hold < (p.team === this.human && !this.auto ? 260 : 60)) return;
      let best = null, bs = 0; for (const q of this.side(p.team)) { if (q === p) continue; const op = this.near(q, 1 - p.team).d, ln = this.lane(p, q), D = dist(p, q); if (D > 460) continue; const s = Math.min(op, 120) / 120 + Math.min(ln, 50) / 50; if (s > bs) { bs = s; best = q; } }
      if (best && bs > 1.25) this.kickTo(p, best, 'ground'); else { const L = this.side(p.team).filter((q) => q.ix >= 3); this.kickTo(p, this.rng.pick(L.length ? L : this.side(p.team).filter((q) => q !== p)), 'lob'); }
    }
    keeper(p) {
      const b = this.ball, o = b.owner, gx = p.team ? F.LEN : 0, d = this.dir(p.team), s = b.shot;
      if (this.state === 'restart' && this.rs && this.rs.p === p) return this.go(p, this.rs.x - d * 7, this.rs.y, 1.5);
      if (s && s.team !== p.team && b.vx * d < 0) {
        s.seen++; const wait = clamp(9 - p.r.gk * 0.5 + (s.hot || s.q >= 1 ? 4 : 0) + (this.human >= 0 && p.team !== this.human ? (this.diff.think - 1) * 4 : 0), 3, 20);
        if (s.seen > wait && !p.act) {
          let hit = null; for (const q of this.path) if (d > 0 ? q.x <= p.x + 3 : q.x >= p.x - 3) { hit = q; break; }
          if (hit) { const dy = hit.y - p.y; if (Math.abs(dy) < 85 && hit.z < F.GZ + 14) { const T = Math.max(3, hit.t - 1), vm = 2.8 + p.r.gk * 0.14; if (Math.abs(dy) < 9 && hit.z < 24) { p.dx = 0; p.dy = Math.sign(dy); p.want = Math.min(1, Math.abs(dy) / 8); } else if (T < 30) { p.act = p.anim = 'save'; p.at = 0; p.ph = 0; p.rot = dy < 0 ? -1 : 1; p.vx = 0; p.vy = clamp(dy / T, -vm, vm); p.vz = clamp((Math.max(0, hit.z - 14)) / T + G * T / 2, 0.5, 3.1); this.emit('dive', { p }); } return; } }
        }
        p.want = 0; return;
      }
      if (!o && !s && this.state === 'live') { const m = this.mt[p.id] || this.meet(p, 36), i = Math.abs(m.x - gx) < F.BD * 0.9 && Math.abs(m.y - F.MID) < F.BW, e = this.chase[1 - p.team]; if (i && (!e || m.t < (this.mt[e.id] || { t: 0 }).t + 6)) return this.go(p, m.x, m.y, 1.3); }
      if (o && o.team !== p.team && Math.abs(o.x - gx) < 175 && Math.abs(o.y - F.MID) < 100) {
        let cover = false; for (const q of this.players) if (q.team === p.team && !q.gk && !q.off && Math.abs(q.x - gx) < Math.abs(o.x - gx) && Math.abs(q.y - o.y) < 34) cover = true;
        if (!cover) { this.go(p, o.x + (gx - o.x) * 0.22, lerp(o.y, F.MID, 0.18), 1.2); if (dist(p, b) < 20 && !p.act && p.tk <= 0 && this.rng() < 0.12) { p.tk = 50; if (o.imm <= 0 && this.rng() < 0.42 + p.r.gk * 0.03 - o.r.ctl * 0.02) { this.stats[p.team].saves++; this.emit('save', { p, hold: true }); o.stun = 20; b.lastP = o; b.owner = null; this.take(p); } else p.stun = 20; } return; }
      }
      const dx = b.x - gx, dy = b.y - F.MID, D = Math.hypot(dx, dy) || 1, out = clamp(D * 0.09, 10, 46); this.go(p, gx + dx / D * out, F.MID + dy / D * out * 0.95, 1.05);
    }

    // ----- one tick ------------------------------------------------------------------------
    tick() {
      this.t++; const b = this.ball, S = this.state; for (const p of this.players) { p.px = p.x; p.py = p.y; p.pz = p.z; } b.px = b.x; b.py = b.y; b.pz = b.z;
      if (S === 'over' || S === 'pen') return;
      if (S === 'dead') { this.dead++; this.phys(b); this.keepIn(b); if (this.dead > this.nextRs.wait) { this.beginRestart(); if (this.state !== 'restart') return; } }
      if (S === 'live' || S === 'restart' && this.rs.type !== 'kickoff') { if (!this.o.training) this.clock += 1 / 60; if (S === 'live') this.stats[b.last].poss++; if (this.clock >= this.len && !(b.shot) && S === 'live') return this.whistle(); }
      if (!b.owner && this.state === 'live') this.predict();
      // Who chases, who presses.
      this.mt = {}; this.chase = [null, null]; this.press = [[], []]; this.marks = new Map();
      if (this.state === 'live') {
        if (!b.owner) { const m = [1e9, 1e9]; for (const p of this.players) { if (p.off || DOWN[p.act] || p.cd > 4) continue; const q = this.mt[p.id] = this.meet(p, p.gk ? 36 : 22); if (p.gk) continue; const t = q.t - (b.target === p ? 12 : 0); if (t < m[p.team]) { m[p.team] = t; this.chase[p.team] = p; } } } else { const T = 1 - b.owner.team, own = T ? F.LEN : 0; this.press[T] = this.side(T).filter((p) => !p.gk && !p.stun && !(p === this.ctrl && T === this.human && !this.auto)).map((p) => [dist(p, b) + (Math.abs(p.x - own) > Math.abs(b.x - own) + 10 ? 55 : 0), p]).sort((x, y) => x[0] - y[0]).map((x) => x[1]); }
        if (this.human >= 0 && !this.auto) { this.swT++; const c = this.ctrl; if (c.off) this.switchTo(); else if (!b.owner && !b.target) { const e = this.chase[this.human]; if (e && e !== c && this.swT > 30 && (this.mt[c.id] ? this.mt[c.id].t : 999) > this.mt[e.id].t + 24) this.setCtrl(e); } else if (b.owner && b.owner.team !== this.human && this.swT > 80 && dist(c, b) > 190) this.switchTo(); else if (c.gk && b.owner !== c) this.switchTo(); }
      }
      for (const p of this.players) if (!p.off) this.drive(p);
      this.separate(); if (this.state === 'live') this.challenges();
      if (this.state === 'live' || this.state === 'restart') this.moveBall();
      if (this.state === 'restart') this.runRestart();
    }
    drive(p) {
      const b = this.ball, me = p === this.ctrl && p.team === this.human && !this.auto, own = b.owner === p;
      if (p.cd > 0) p.cd--; if (p.tk > 0) p.tk--; if (p.imm > 0) p.imm--; if (p.stun > 0) p.stun--; p.want = 0; p.sprint = false;
      if (p.next && --p.next.t <= 0) p.next = null; if (p.prime && ++p.prime.t > 28) { p.prime = null; if (p.act === 'wind') p.act = null; }
      if (p.act) {
        p.at++; const a = p.act;
        if (a === 'slide') { p.vx *= 0.955; p.vy *= 0.955; p.ph = Math.min(2, p.at / 5); if (p.at > 44) p.act = null; } else if (a === 'fall') { p.vx *= 0.9; p.vy *= 0.9; p.ph = Math.min(4, p.at / 4); if (p.at > 74) p.act = null; } else if (a === 'save') { p.ph = Math.min(2, p.at / 5); p.vz -= G; p.z = Math.max(0, p.z + p.vz); if (p.z <= 0) p.vy *= 0.86; if (p.at > 62) { p.act = null; p.z = p.vz = 0; } } else if (a === 'tackle') { p.ph = p.at / 5; p.vx *= 0.95; p.vy *= 0.95; if (p.at < 5) { p.vx += Math.cos(p.ang) * 0.5; p.vy += Math.sin(p.ang) * 0.4; } if (p.at > 17) p.act = null; } else if (a === 'spin') { p.ph = p.at / 3.4; if (p.at > 20) p.act = null; } else if (a === 'kick' || a === 'throw' || a === 'volley' || a === 'head') { p.ph = 1 + p.at / 3.5; p.vx *= 0.93; p.vy *= 0.93; if (a !== 'kick' && a !== 'throw') p.z = Math.max(0, Math.sin(Math.min(1, p.at / 20) * PI) * (a === 'head' ? 9 : 6)); if (p.at > (a === 'kick' || a === 'throw' ? 14 : 21)) { p.act = null; p.z = 0; } }
        if (DOWN[a] || a === 'tackle' || a === 'spin' || a === 'kick' || a === 'volley' || a === 'head' || a === 'throw') { p.x += p.vx; p.y += p.vy; this.bound(p); return; }
      }
      const cele = this.scored && this.state === 'dead' && this.dead < 175;
      if (cele && this.scored.by) { const S = this.scored; if (p.team === S.team && !p.gk) { const s = S.by, cx = this.goalX(S.team) - this.dir(S.team) * 60, cy = s.y < F.MID ? 26 : F.W - 26; if (p === s) this.go(p, cx, cy, 1.25); else this.go(p, s.x + Math.cos(p.ix * 1.3) * 20, s.y + Math.sin(p.ix * 1.3) * 14, 1.15); if (dist(p, { x: cx, y: cy }) < 34 || p.want < 0.3) { p.vx *= 0.8; p.vy *= 0.8; p.anim = 'cele'; p.ph += 0.2; p.x += p.vx; p.y += p.vy; return; } } else p.want = 0; } else if (this.state === 'dead') this.think(p); else if (me && this.state === 'live' && !(p.gk && own)) {
        const i = this.inp, n = Math.hypot(i.x, i.y);
        if (n > 0.12) { p.dx = i.x / n; p.dy = i.y / n; p.want = Math.min(1, n); if (i.sprint && p.sta > 0.04) { p.want *= 1.34; p.sprint = true; } }
        // Receiving help: drift onto the pass, so a pass is never lost to a lack of steering.
        if (!b.owner && (b.target === p || (this.chase[p.team] === p && n < 0.12))) { const m = this.mt[p.id] || this.meet(p); const sx = p.dx, sy = p.dy, w = p.want; this.go(p, m.x, m.y, 1.3); if (n > 0.12) { const k = 0.3; p.dx = lerp(p.dx, sx, k); p.dy = lerp(p.dy, sy, k); p.want = Math.max(p.want, w); } }
      } else this.think(p);
      if (DOWN[p.act] || (this.state === 'live' && p.act && p.act !== 'wind')) return;   // the AI chose an action
      if (p.want > 1.15) p.sprint = true; if (p.sprint && p.sta < 0.05) p.want = Math.min(p.want, 1);
      p.sta = clamp(p.sta + (p.sprint && p.want > 0.5 ? -0.0030 + p.r.pace * 0.00012 : 0.0016), 0, 1); if (p.stun) p.want *= 0.25;
      const v = this.speed(p) * p.want * (own ? 0.93 : 1), k = (own ? 0.13 : 0.15) * this.wx.grip, n = Math.hypot(p.dx, p.dy) || 1; p.vx += (p.dx / n * v - p.vx) * k; p.vy += (p.dy / n * v - p.vy) * k; p.x += p.vx; p.y += p.vy; this.bound(p); this.pose(p);
    }
    bound(p) { p.x = clamp(p.x, -26, F.LEN + 26); p.y = clamp(p.y, -10, F.W + 10); if (Math.abs(p.y - F.MID) < F.GH + 4 && (p.x < -4 || p.x > F.LEN + 4)) p.x = clamp(p.x, -4, F.LEN + 4); }
    pose(p) {
      const s = Math.hypot(p.vx, p.vy), b = this.ball, hold = p.gk && b.owner === p && this.inBox(p);
      if (s > 0.35) { const a = Math.atan2(p.vy, p.vx); let da = a - p.ang; while (da > PI) da -= 2 * PI; while (da < -PI) da += 2 * PI; p.ang += da * 0.28; if (Math.abs(p.vx) > 0.25) p.face = p.vx > 0 ? 1 : -1; p.anim = hold ? 'hold' : p.stun > 6 ? 'stagger' : s > 2.55 ? 'sprint' : 'run'; p.ph += clamp(s * 0.115, 0.08, 0.34); } else { p.anim = hold ? 'hold' : p.gk ? 'ready' : p.stun > 6 ? 'stagger' : 'idle'; p.ph += 0.07; if (b.owner !== p && Math.abs(b.x - p.x) > 8) p.face = b.x > p.x ? 1 : -1; }
      if (this.state === 'restart' && this.rs && this.rs.p === p && this.rs.type === 'throw' && this.ready) p.anim = 'throwin';
    }
    separate() {
      const P = this.players; for (let i = 0; i < 14; i++) for (let j = i + 1; j < 14; j++) { const a = P[i], c = P[j]; if (a.off || c.off || a.z > 6 || c.z > 6 || a.act === 'slide' || c.act === 'slide') continue; let dx = c.x - a.x, dy = c.y - a.y; const d = Math.hypot(dx, dy) || 0.01, m = a.team === c.team ? 15 : 10; if (d < m) { const k = (m - d) / d * 0.5; dx *= k; dy *= k; a.x -= dx; a.y -= dy; c.x += dx; c.y += dy; } }
    }
    runRestart() {
      const R = this.rs, p = R.p, b = this.ball; R.t++; const need = R.type === 'kickoff' ? 50 : 60;
      if (R.type !== 'kickoff') { b.x = R.x; b.y = R.y; b.z = R.type === 'throw' ? 26 : 0; if (dist(p, R) < 13 || R.t > 260) { if (!b.owner) { b.owner = p; if (R.t > 260) { p.x = R.x - this.dir(p.team) * 6; p.y = R.y; } } } }
      if (b.owner === p) { p.vx = p.vy = 0; const me = p.team === this.human && !this.auto; if (me && (this.inp.x || this.inp.y)) { p.ang = Math.atan2(this.inp.y, this.inp.x); if (this.inp.x) p.face = this.inp.x > 0 ? 1 : -1; } }
      this.ready = b.owner === p && R.t > need; if (!this.ready) return;
      const me = p.team === this.human && !this.auto; if (R.t < (me ? 600 : need + 35)) return;
      const gx = this.goalX(R.team), gd = Math.hypot(gx - R.x, F.MID - R.y);
      if (R.type === 'free' && gd < 330 && this.rng() < 0.7) return this.shoot(p, this.rng.range(0.55, 0.85), this.rng() < 0.5 ? -0.9 : 0.9);
      const L = this.side(p.team).filter((q) => q !== p && !q.gk);
      if (R.type === 'corner') return this.kickTo(p, null, 'lob', gx - this.dir(R.team) * this.rng.range(50, 95), F.MID + this.rng.range(-45, 45));
      if (R.type === 'goalkick' && this.rng() < 0.5) return this.kickTo(p, this.rng.pick(L.filter((q) => q.ix >= 3).concat(L[0])), 'lob');
      let best = L[0], bs = -9; for (const q of L) { const D = dist(p, q), s = Math.min(this.near(q, 1 - p.team).d, 90) / 90 + Math.min(this.lane(p, q), 40) / 40 - D / 500 + (R.type === 'kickoff' && (q.x - p.x) * this.dir(p.team) > 0 ? -1 : 0); if (s > bs) { bs = s; best = q; } } this.kickTo(p, best, 'ground');
    }
    moveBall() {
      const b = this.ball, o = b.owner;
      if (o) {
        if (this.state === 'restart') return; const hold = o.gk && this.inBox(o); if (o.gk && !hold && b.z > 0) b.z = 0;
        if (hold) { b.x = o.x + o.face * 7; b.y = o.y + 1; b.z = 15; return; }
        const s = Math.hypot(o.vx, o.vy), reach = 10 + (o.sprint ? 5 : 2) * (0.5 + 0.5 * Math.sin(o.ph * PI / 2)) * Math.min(1, s / 2), tx = o.x + Math.cos(o.ang) * reach, ty = o.y + Math.sin(o.ang) * reach * 0.9 + 1; b.vx = (tx - b.x) * 0.45; b.vy = (ty - b.y) * 0.45; b.x += b.vx; b.y += b.vy; b.z = 0; this.outCheck(); return;
      }
      if (this.phys(b)) this.emit('bounce', { v: Math.abs(b.vz) }); if (b.shot) b.shot.t++;
      this.frameHit(); if (this.contact()) return; this.outCheck();
    }
    // Posts and crossbar.
    frameHit() {
      const b = this.ball; for (const gx of [0, F.LEN]) {
        if ((b.px - gx) * (b.x - gx) > 0 && Math.abs(b.x - gx) > 3) continue; if (Math.abs(b.x - b.px) < 0.01 || (b.px < 0 || b.px > F.LEN)) continue; const k = clamp((gx - b.px) / (b.x - b.px), 0, 1), y = lerp(b.py, b.y, k), z = lerp(b.pz, b.z, k), e = Math.abs(Math.abs(y - F.MID) - F.GH), post = e < 3.2 && z < F.GZ + 2, bar = Math.abs(z - F.GZ) < 3.2 && Math.abs(y - F.MID) < F.GH;
        if (post || bar) { b.x = gx + (gx ? -4 : 4); b.y = y; b.z = Math.max(0, z); b.vx *= -0.55; b.vy = b.vy * 0.6 + this.rng.range(-1.4, 1.4); if (bar) b.vz = z > F.GZ ? 1.6 : -0.8; if (b.shot) { b.shot = null; } b.target = null; this.predict(); this.emit('post', {}); return; }
      }
    }
    contact() {
      const b = this.ball, r = this.rng, sx = b.x - b.px, sy = b.y - b.py, L = sx * sx + sy * sy || 1, sp = Math.hypot(b.vx, b.vy); let best = null, bd = 1e9, bz = 0;
      for (const p of this.players) {
        if (p.off || p.cd > 0 || p.act === 'fall') continue; const k = clamp(((p.x - b.px) * sx + (p.y - b.py) * sy) / L, 0, 1), d = Math.hypot(b.px + sx * k - p.x, b.py + sy * k - p.y), z = lerp(b.pz, b.z, k), box = p.gk && this.inBox(p);
        if (b.shot && b.shot.team === p.team && !p.prime) continue; if (p.team !== b.last && !p.gk && this.t - b.rel < 7) continue;   // nobody steals a ball on the kick itself
        const R = p.prime ? 19 : box ? (p.act === 'save' ? 16 : 13) : p.act === 'slide' ? 13 : 10.5, top = p.prime ? 42 : box ? (p.act === 'save' ? p.z + 32 : 40) : 38; if (d < R && z < top && z >= (p.act === 'save' ? p.z - 10 : -1) && d < bd) { bd = d; best = p; bz = z; }
      }
      const p = best; if (!p) return false;
      if (p.prime) { const t = p.prime.t, q = t >= 3 && t <= 12 ? 1 : t < 18 ? 0.6 : 0.25; if (sp > 1.2) { const a = p.prime.aim; p.prime = null; b.z = bz; this.shoot(p, 0.45 + q * 0.17, a, q); this.emit('strike', { p, q, late: t < 3 }); return true; } p.prime = null; this.take(p); return true; }
      if (p.gk && this.inBox(p)) {
        if (b.shot && b.shot.team !== p.team) {
          const s = b.shot, ch = 1.02 - Math.max(0, sp - 9) * 0.036 - (s.hot ? 0.16 : 0) - (s.q >= 1 ? 0.1 : 0) + p.r.gk * 0.012 - bd * 0.012;
          if (r() > ch) { p.cd = 20; this.emit('through', { p }); return false; }
          this.stats[p.team].saves++; const hold = sp < 9.6 && bd < 9 || r() < 0.22; this.emit('save', { p, hold, big: s.d < 200 }); if (hold) { this.take(p); return true; }
          b.shot = null; b.last = p.team; b.lastP = p; b.target = null; b.vx *= r.range(-0.26, 0.2); b.vy = (b.y > F.MID ? 1 : -1) * r.range(2.4, 5); b.vz = r.range(0.6, 2.2); b.curl = 0; p.cd = 26; this.predict(); return true;
        }
        if (b.last === p.team && b.target === p && bz < 14) { this.take(p); return true; } this.take(p); return true;
      }
      if (bz > 19) return this.aerial(p, bz);
      if (b.shot || sp > 9.6) { if (r() < 0.25 && b.shot) { p.cd = 10; return false; } b.vx *= r.range(-0.35, 0.42); b.vy = b.vy * 0.4 + r.range(-3.4, 3.4); b.vz = r.range(0.4, 2.4); b.last = p.team; b.lastP = p; b.shot = null; b.target = null; b.curl = 0; p.cd = 12; this.predict(); this.emit('block', { p }); return true; }
      if (DOWN[p.act]) return false;
      const n = p.next; if (n && p.team === this.human) { p.next = null; b.lastP = p; b.owner = p; b.last = p.team; this.stats[p.team].passOk++; this.heat(p.team, 7); this.pass(p, n.dx, n.dy, n.lob); this.emit('onetouch', { p }); return true; }
      // CPU first-time finishes.
      const gd = Math.hypot(this.goalX(p.team) - p.x, F.MID - p.y); if ((p !== this.ctrl || this.auto) && b.last === p.team && gd < 210 && (bz > 6 || sp > 4) && r() < 0.5) { b.z = bz; this.shoot(p, r.range(0.4, 0.7), r.range(-1, 1), r() < 0.16 ? 1 : r.range(0.2, 0.75)); return true; }
      if (r() < (sp - 5) * 0.045 - p.r.ctl * 0.016 && b.target !== p) { b.vx = b.vx * 0.3 + p.vx * 0.6; b.vy = b.vy * 0.3 + p.vy * 0.6 + r.range(-1, 1); b.vz = 0.6; b.last = p.team; b.lastP = p; b.target = null; p.cd = 9; this.predict(); this.emit('touch', { p }); return true; }
      if (b.last !== p.team && b.target) this.heat(p.team, 6); this.take(p); return true;
    }
    aerial(p, z) {
      const b = this.ball, r = this.rng, me = p === this.ctrl && p.team === this.human && !this.auto, gd = Math.hypot(this.goalX(p.team) - p.x, F.MID - p.y), own = Math.abs(p.x - (p.team ? F.LEN : 0)); if (me || p.act || r() > 0.4) return false; b.z = z;
      if (gd < 190 && b.last === p.team) { this.shoot(p, r.range(0.25, 0.6), r.range(-1, 1), r.range(0.3, 0.8)); return true; }
      if (own < 420 && b.last !== p.team) { p.act = p.anim = 'head'; p.at = 0; p.ph = 1; const d = this.dir(p.team), sh = r.range(3, 5); b.vx = d * sh; b.vy = r.range(-2.4, 2.4); b.vz = r.range(1.4, 2.6); b.last = p.team; b.lastP = p; b.target = null; b.shot = null; b.curl = 0; p.cd = 16; this.predict(); this.emit('header', { p }); return true; }
      return false;
    }
    keepIn(b) {   // ball in the net or against the boards while play is dead
      const inGoal = Math.abs(b.y - F.MID) < F.GH + 2 && b.z < F.GZ + 4;
      if (b.x < 0 || b.x > F.LEN) { const s = b.x < 0 ? -1 : 1, e = b.x < 0 ? 0 : F.LEN, dep = (b.x - e) * s; if (inGoal && this.scored) { if (dep > F.GD - 5) { b.x = e + s * (F.GD - 5); b.vx *= -0.12; b.vy *= 0.4; } b.y = clamp(b.y, F.MID - F.GH + 4, F.MID + F.GH - 4); b.vx *= 0.9; } else if (dep > 66) { b.x = e + s * 66; b.vx *= -0.3; } }
      if (b.y < -9) { b.y = -9; b.vy *= -0.3; } if (b.y > F.W + 14) { b.y = F.W + 14; b.vy *= -0.3; }
    }
    outCheck() {
      const b = this.ball, o = b.owner; if (this.state !== 'live') return;
      if (b.x < -2 || b.x > F.LEN + 2) {
        const right = b.x > 0, att = right ? 0 : 1, gx = right ? F.LEN : 0, k = clamp((gx - b.px) / ((b.x - b.px) || 1), 0, 1), y = lerp(b.py, b.y, k), z = lerp(b.pz, b.z, k);
        if (Math.abs(y - F.MID) < F.GH && z < F.GZ) { let by = b.shot ? b.shot.by : b.lastP; if (by && by.team !== att && this.lastShot && this.t - this.lastShot.t < 90 && this.lastShot.p.team === att) by = this.lastShot.p; b.owner = null; return this.goal(att, by); }
        if (o) o.cd = 20; b.owner = null; const near = b.shot && b.shot.team === att; if (near) this.emit('miss', { team: att, close: Math.abs(y - F.MID) < F.GH + 26 && z < F.GZ + 24 }); b.shot = null; this.scored = null;
        if (b.last === att) this.stop('goalkick', 1 - att, gx + (right ? -46 : 46), F.MID + (b.y > F.MID ? 42 : -42)); else this.stop('corner', att, gx + (right ? -5 : 5), b.y > F.MID ? F.W - 5 : 5); return;
      }
      if (b.y < -2 || b.y > F.W + 2) { if (o) o.cd = 20; b.owner = null; b.shot = null; this.scored = null; this.stop('throw', 1 - b.last, clamp(b.x, 20, F.LEN - 20), b.y < 0 ? 1 : F.W - 1); }
    }
    whistle() {
      if (this.half === 1) { this.half = 2; this.clock = 0; this.emit('half', {}); for (const p of this.players) p.sta = 1; this.scored = null; return this.kickoff(1 - this.first); }
      if (this.half === 2 && this.o.cup && this.score[0] === this.score[1]) { this.half = 3; this.clock = 0; this.len = Math.min(60, this.len); this.emit('extra', {}); for (const p of this.players) p.sta = 1; return this.kickoff(this.first); }
      this.finish();
    }
  }
  let best_ln = 0;
  QS.Match = Match;
})(globalThis.QS);
