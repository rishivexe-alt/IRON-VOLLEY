// Penalty duels and the sixteen-team Iron Cup. No DOM access.
(function (QS) {
  'use strict';
  const { clamp } = QS;

  // One penalty. x runs -1 to 1 across the goal, h runs 0 to 1 up to the bar.
  class Penalty {
    constructor(o) { this.o = o; this.rng = o.rng; this.kicker = o.kicker; this.keeper = o.keeper; this.human = o.human; this.phase = 'aim'; this.t = 0; this.aim = { x: 0, h: 0.35 }; this.power = 0; this.dive = null; this.res = null; this.ph = 0;
      if (this.human !== 'kick') { const r = this.rng, side = r() < 0.86 ? (r() < 0.5 ? -1 : 1) : 0; this.plan = { x: side * r.range(0.45, 0.86), h: r.range(0.08, 0.72) }; this.tell = r() < 0.72 ? Math.sign(this.plan.x) : -Math.sign(this.plan.x); this.wait = r.int(70, 120); } }
    // The aim drifts more the longer you wait.
    get wob() { const k = this.phase === 'aim' ? Math.min(1, this.t / 260) : 1; return { x: Math.sin(this.t * 0.071) * 0.13 * k + Math.sin(this.t * 0.043) * 0.07 * k, h: Math.sin(this.t * 0.059 + 1) * 0.09 * k }; }
    get spot() { const w = this.wob; return { x: this.aim.x + w.x, h: Math.max(0.02, this.aim.h + w.h) }; }
    move(x, y) { if (this.phase === 'aim' || this.phase === 'power') { this.aim.x = clamp(this.aim.x + x * 0.026, -1.12, 1.12); this.aim.h = clamp(this.aim.h - y * 0.026, 0.02, 1.08); } }
    press() { if (this.human === 'kick' && this.phase === 'aim' && this.t > 12) { this.phase = 'power'; this.power = 0; this.up = 1; } }
    lift() { if (this.phase === 'power') { this.locked = this.spot; this.phase = 'run'; this.t = 0; } }
    leap(x, h) { if (this.human === 'keep' && !this.dive && (this.phase === 'run' || this.phase === 'fly' && this.t < 14)) this.dive = { x: clamp(x, -1, 1), h: h || 0.35, at: this.phase === 'fly' ? this.t : this.t - 34 }; }
    tick() {
      this.t++; const r = this.rng;
      if (this.phase === 'aim' && this.human !== 'kick' && this.t > this.wait) { this.locked = this.plan; this.power = r.range(0.45, 0.88); this.phase = 'run'; this.t = 0; }
      if (this.phase === 'power') { this.power += 0.021 * this.up; if (this.power >= 1) { this.power = 1; this.up = -1; } if (this.power <= 0) { this.power = 0; this.up = 1; } }
      if (this.phase === 'run' && this.t >= 34) this.strike();
      if (this.phase === 'fly') { this.p = Math.min(1, this.t / this.T); if (this.t >= this.T && !this.res) this.settle(); if (this.t > this.T + 75) this.phase = 'done'; }
    }
    strike() {
      const r = this.rng, k = this.kicker, e = (0.105 - k * 0.0075) * (1 + Math.max(0, this.power - 0.72) * 5), a = this.locked; this.end = { x: a.x + r.gauss() * e, h: Math.max(0.03, a.h + r.gauss() * e * 0.8 + Math.max(0, this.power - 0.82) * 1.1) }; this.T = Math.round(33 - this.power * 15); this.phase = 'fly'; this.t = 0; this.p = 0;
      if (this.human !== 'keep') { const read = r() < 0.2 + this.keeper * 0.018 + (this.power < 0.35 ? 0.25 : 0); const s = read ? Math.sign(Math.round(this.end.x * 1.4)) : r.pick([-1, 1, 1, -1, 0]); this.dive = { x: s * r.range(0.4, 0.85), h: r.range(0.1, 0.75), at: 2 }; }
    }
    settle() {
      const e = this.end, d = this.dive || { x: 0, h: 0.3, at: 0 }, k = this.keeper;
      if (Math.abs(e.x) > 1.03 || e.h > 1.04) { this.res = 'miss'; return; } if (Math.abs(Math.abs(e.x) - 1.0) < 0.035 || Math.abs(e.h - 1.0) < 0.04) { this.res = 'post'; return; }
      const cpu = this.human === 'kick', late = Math.max(0, d.at) / this.T, early = d.at < -22 ? 0.12 : 0, reach = (cpu ? 0.13 : 0.25) + k * 0.012 - late * 0.26 - early - Math.max(0, this.power - 0.55) * 0.16, up = (cpu ? 0.27 : 0.36) - Math.max(0, this.power - 0.5) * 0.15;
      this.res = Math.abs(e.x - d.x) < reach && Math.abs(e.h - d.h) < up ? 'saved' : 'goal';
    }
  }
  QS.Penalty = Penalty;

  // Best of five, then sudden death.
  QS.Shootout = class {
    constructor(first) { this.k = [[], []]; this.first = first || 0; }
    get turn() { const n = this.k[0].length + this.k[1].length; return n % 2 ? 1 - this.first : this.first; }
    get score() { return this.k.map((a) => a.filter((x) => x).length); }
    add(ok) { this.k[this.turn].push(ok ? 1 : 0); }
    get winner() { const [a, b] = this.score, A = this.k[0].length, B = this.k[1].length; if (A <= 5 && B <= 5) { const ra = 5 - A, rb = 5 - B; if (a > b + rb) return 0; if (b > a + ra) return 1; return -1; } return A === B && a !== b ? (a > b ? 0 : 1) : -1; }
  };

  const goals = (rng, s, o) => { const L = clamp(1.45 + (s - o) * 0.24, 0.25, 4.6), q = Math.exp(-L); let k = 0, p = rng(); while (p > q && k < 8) { k++; p *= rng(); } return k; };
  const STAGES = ['Group stage', 'Quarter-final', 'Semi-final', 'Final'];
  const Cup = {
    STAGES,
    start(team, rng, prev) {
      const ids = QS.TEAMS.map((t) => t.id); for (let i = ids.length - 1; i > 0; i--) { const j = rng.int(0, i); [ids[i], ids[j]] = [ids[j], ids[i]]; } const G = [0, 1, 2, 3].map((g) => ids.slice(g * 4, g * 4 + 4));
      const base = QS.team(team).str, rat = prev ? prev.rat : QS.ratings(clamp(Math.round(base * 0.4 + 2.6), 3, 6));
      const s = { v: 1, team, year: prev ? prev.year + 1 : 1, rat, form: prev ? prev.form : '2-3-1', credits: prev ? prev.credits : 3, titles: prev ? prev.titles : 0, groups: G, table: {}, round: 0, stage: 0, state: 'on', opp: null, wx: 'night', ko: null, results: [], goals: prev ? prev.goals : 0 };
      for (const id of ids) s.table[id] = { p: 0, w: 0, d: 0, l: 0, f: 0, a: 0, pts: 0 }; Cup.next(s, rng); return s;
    },
    mine(s) { return s.groups.find((g) => g.includes(s.team)); },
    sort(s, g) { const T = s.table; return g.slice().sort((a, b) => T[b].pts - T[a].pts || (T[b].f - T[b].a) - (T[a].f - T[a].a) || T[b].f - T[a].f || QS.team(b).str - QS.team(a).str); },
    pairs(g, r) { return [[[0, 1], [2, 3]], [[0, 2], [1, 3]], [[0, 3], [1, 2]]][r].map(([a, b]) => [g[a], g[b]]); },
    next(s, rng) { const L = s.stage === 0 ? Cup.pairs(Cup.mine(s), s.round) : s.ko; const m = L.find((x) => x.includes(s.team)); s.opp = m[0] === s.team ? m[1] : m[0]; s.wx = s.stage === 3 ? 'night' : rng.pick(['day', 'dusk', 'night', 'night', 'rain', 'snow']); },
    oppStr(s) { return clamp(QS.team(s.opp).str * 0.72 + 0.6 + s.stage * 0.45 + (s.year - 1) * 0.9, 1, 11); },
    log(s, a, b, x, y) { const A = s.table[a], B = s.table[b]; A.p++; B.p++; A.f += x; A.a += y; B.f += y; B.a += x; if (x > y) { A.w++; A.pts += 3; B.l++; } else if (y > x) { B.w++; B.pts += 3; A.l++; } else { A.d++; B.d++; A.pts++; B.pts++; } },
    // score = [mine, theirs]; won = result after extra time and penalties (knockouts only).
    record(s, score, won, rng) {
      const res = score[0] > score[1] ? 'W' : score[0] < score[1] ? 'L' : 'D', earned = (res === 'W' || (s.stage > 0 && won) ? 3 : res === 'D' ? 2 : 1) + (s.stage > 0 && won ? 1 : 0); s.credits += earned; s.goals += score[0]; s.results.push({ opp: s.opp, score, stage: s.stage, won: s.stage ? won : res === 'W' });
      if (s.stage === 0) {
        for (const g of s.groups) for (const [a, b] of Cup.pairs(g, s.round)) { if (a === s.team || b === s.team) { if (a === s.team) Cup.log(s, a, b, score[0], score[1]); else Cup.log(s, a, b, score[1], score[0]); } else Cup.log(s, a, b, goals(rng, QS.team(a).str, QS.team(b).str), goals(rng, QS.team(b).str, QS.team(a).str)); }
        if (++s.round < 3) { Cup.next(s, rng); return { earned }; }
        const q = s.groups.map((g) => Cup.sort(s, g)); s.stage = 1; s.ko = [[q[0][0], q[1][1]], [q[2][0], q[3][1]], [q[1][0], q[0][1]], [q[3][0], q[2][1]]]; if (!s.ko.some((m) => m.includes(s.team))) { s.state = 'out'; s.stage = 0; } else Cup.next(s, rng); return { earned };
      }
      const win = s.ko.map(([a, b]) => { if (a === s.team || b === s.team) return won ? s.team : s.opp; const d = QS.team(a).str - QS.team(b).str; return rng() < 0.5 + d * 0.07 ? a : b; });
      if (!won) { s.state = 'out'; return { earned }; } if (s.stage === 3) { s.state = 'champion'; s.titles++; return { earned }; }
      s.stage++; s.ko = []; for (let i = 0; i < win.length; i += 2) s.ko.push([win[i], win[i + 1]]); Cup.next(s, rng); return { earned };
    },
    cost(v) { return v >= 10 ? Infinity : v < 5 ? 1 : v < 8 ? 2 : 3; },
    buy(s, k) { const c = Cup.cost(s.rat[k]); if (c > s.credits) return false; s.credits -= c; s.rat[k]++; return true; },
  };
  QS.Cup = Cup;
})(globalThis.QS);
