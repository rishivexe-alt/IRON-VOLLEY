// Game flow: menus, matches, penalties, practice drills, replays and the frame loop.
(function (QS) {
  'use strict';
  const { F, clamp, lerp, dist, $ } = QS, { H, TOP, KY } = QS.VIEW, DT = 1 / 60;
  const AWARDS = { goal: ['Off the mark', 'Score a goal'], volley: ['Iron Volley', 'Score from a perfectly timed volley'], hat: ['Hat-trick', 'Score three in one match'], clean: ['Clean sheet', 'Win without conceding'], late: ['Never beaten', 'Score a winner after the 85th minute'], keeper: ['Safe hands', 'Save a penalty'], beat: ['Showboat', 'Beat five tackles with skill turns in one match'], cup: ['Cup winners', 'Lift the Iron Cup'] };

  // ----- saved data --------------------------------------------------------------------
  const KEY = 'iron-volley-1', calm = matchMedia('(prefers-reduced-motion: reduce)').matches; QS.calm = calm;
  const save = { settings: { diff: 'pro', half: 120, sfx: 0.8, music: 0.4, shake: !calm, flash: !calm, bloom: true, crt: false, replay: true }, cup: null, pens: 0, awards: {}, taught: false, quick: { me: 'IRO', opp: 'STO', wx: 'night', form: '2-3-1' } };
  try { const d = JSON.parse(localStorage.getItem(KEY) || 'null'); if (d) { Object.assign(save.settings, d.settings); for (const k of ['cup', 'pens', 'awards', 'taught', 'quick']) if (d[k] != null) save[k] = d[k]; } } catch (e) { console.warn('[iron-volley] saved data unreadable, starting fresh', e); }
  if (save.cup && (save.cup.v !== 1 || !save.cup.rat || !save.cup.groups)) save.cup = null; if (!QS.FORMS[save.quick.form]) save.quick.form = '2-3-1';
  const persist = () => { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch (e) { /* private mode: play on without saving */ } }, set = save.settings;

  const DRILLS = [
    { text: 'Move with WASD or the arrows, and hold Shift to sprint. Get to the ring.', touch: 'Move with your left thumb. Push it all the way to sprint. Get to the ring.' },
    { text: 'Steer toward a teammate and press Space to pass. Complete three.', touch: 'Steer toward a teammate and tap Pass. Complete three.' },
    { text: 'Hold K to charge a shot, steer up or down for a corner, then let go. Score.', touch: 'Hold Shoot to charge, steer up or down for a corner, then let go. Score.' },
    { text: 'Now the volley. When the ring around your player turns gold, press K.', touch: 'Now the volley. When the ring around your player turns gold, tap Shoot.' },
    { text: 'A defender is closing in. Press X just before the tackle to spin away.', touch: 'A defender is closing in. Tap Skill just before the tackle to spin away.' },
    { text: 'Win the ball back. Get close and press K to tackle, or X to slide.', touch: 'Win the ball back. Get close and tap Shoot to tackle, or Skill to slide.' },
  ];

  class Game {
    constructor() {
      this.fx = new QS.FX(); this.snd = new QS.Sound(set); this.rd = new QS.Renderer($('view'), set); this.ui = new QS.UI((a, v) => this.act(a, v)); this.phase = 'menu'; this.paused = false; this.ts = 1; this.slowT = 0; this.acc = 0; this.last = 0; this.time = 0; this.trail = []; this.rec = []; this.charge = null; this.pop = []; this.ref = { x: 700, y: 120, ph: 0, face: 1, px: 700, py: 120 };
      this.input = new QS.Input($('stage'), $('stick'), $('pads'), { active: () => !this.paused && !this.ui.open && (this.phase === 'pen' ? 'pen' : ['play', 'replay'].includes(this.phase)), action: (n, on, v) => this.action(n, on, v), pointer: (k, x, y, t, ms) => this.pointer(k, x, y, t, ms) });
      for (const t of ['pointerdown', 'keydown']) addEventListener(t, () => this.snd.start(), { capture: true }); new ResizeObserver(() => this.rd.resize()).observe($('view')); this.menu(); requestAnimationFrame((t) => this.frame(t));
    }

    // ----- setting up -----------------------------------------------------------------------
    menu() {
      this.phase = 'menu'; this.paused = false; $('hud').hidden = $('pads').hidden = true; $('tape').hidden = true; this.ui.quiet(); this.ui.shootout(null); this.ts = 1; this.pk = this.so = null; this.fire = 0; this.coach('');
      const r = this.rng = QS.makeRng((Math.random() * 1e9) | 0), a = r.pick(QS.TEAMS), b = r.pick(QS.TEAMS.filter((t) => t !== a)); this.dress(a, b, r.pick(['night', 'night', 'dusk', 'day', 'snow', 'rain'])); this.m = new QS.Match({ teams: [{ rat: QS.ratings(6) }, { rat: QS.ratings(6), form: '2-2-2' }], weather: this.st.weather, rng: r, human: -1, half: 600 }); this.reset(); this.rd.cam = F.LEN / 2 - this.rd.W / 2; this.ui.title(save);
    }
    dress(home, away, wx) {
      this.home = home; this.away = away; this.st = new QS.Stadium(home, wx, 11); this.fx.clear(); this.kits = [QS.kitFor(home), QS.kitFor(away, QS.colorGap(home.jersey, away.jersey) < 125)]; this.gkits = [QS.keeperKit(0), QS.keeperKit(1)]; this.st.awayHex = this.kits[1].hex; this.ui.teams(home, away, this.kits);
    }
    reset() { this.trail.length = 0; this.rec.length = 0; this.charge = null; this.pop.length = 0; this.fx.clear(); this.netW = null; for (const p of this.m.players) QS.warm(p.gk ? this.gkits[p.team] : this.kits[p.team], p); }
    begin(o) {
      this.opts = o; const me = QS.team(o.me), op = QS.team(o.opp), rng = this.rng = QS.makeRng((Math.random() * 1e9) | 0); this.dress(me, op, o.wx);
      this.m = new QS.Match({ teams: [{ rat: o.rat, form: o.form }, { rat: o.opRat, form: rng.pick(Object.keys(QS.FORMS)) }], diff: set.diff, weather: o.wx, rng, half: set.half, human: 0, cup: o.knock, autoPen: false, training: o.mode === 'train' }); this.reset(); this.phase = 'play'; this.paused = false; this.beaten = 0; this.won = null; this.fire = 0; this.wantRep = false; this.pk = this.so = null; this.ui.shootout(null);
      this.ui.hide(); $('tape').hidden = true; $('meters').hidden = false; $('hud').hidden = $('pads').hidden = false; this.coach(''); this.rd.cam = F.LEN / 2 - this.rd.W / 2; this.snd.play('whistle', 2); if (o.mode !== 'train') this.ui.shout(o.title || `${me.name} v ${op.name}`, QS.WEATHER[o.wx].name, '', 1700);
    }
    startQuick() { const q = save.quick, a = QS.team(q.me), b = QS.team(q.opp); persist(); this.begin({ mode: 'quick', me: q.me, opp: q.opp, wx: q.wx, form: q.form, rat: QS.ratings(a.str * 0.6 + 2.6), opRat: QS.ratings(b.str * 0.6 + 2.6) }); }
    startCup() { const s = save.cup; this.begin({ mode: 'cup', me: s.team, opp: s.opp, wx: s.wx, form: s.form, rat: Object.assign({}, s.rat), opRat: QS.ratings(QS.Cup.oppStr(s)), knock: s.stage > 0, title: QS.Cup.STAGES[s.stage] }); }
    startPens() { const q = save.quick; persist(); this.begin({ mode: 'pens', me: q.me, opp: q.opp, wx: q.wx, form: q.form, rat: QS.ratings(6), opRat: QS.ratings(6) }); this.shootout(); }

    // ----- practice --------------------------------------------------------------------------
    startTrain() { this.begin({ mode: 'train', me: save.quick.me, opp: save.quick.opp, wx: 'day', form: '2-3-1', rat: QS.ratings(7), opRat: QS.ratings(2) }); this.less = 0; this.drill(); }
    drill() {
      const m = this.m, b = m.ball, P = m.players, n = this.less, r = this.rng; this.trail.length = 0; this.dt = this.lost = 0; this.charge = null; m.state = 'live'; m.rs = m.nextRs = null; m.scored = null; m.iron[1] = 0; Object.assign(b, { owner: null, target: null, shot: null, vx: 0, vy: 0, vz: 0, z: 0, curl: 0, rel: 0 });
      for (const p of P) { p.off = p.team === 1 && !p.gk; p.act = null; p.stun = p.cd = p.tk = p.imm = 0; p.z = p.vx = p.vy = 0; p.prime = p.next = null; p.sta = 1; p.cards = 0; p.run = 0; } P[7].x = F.LEN - 12; P[7].y = F.MID;
      const put = (p, x, y) => { p.x = p.px = x; p.y = p.py = y; }, me = P[6];
      if (n <= 1) { put(me, 720, 180); put(P[4], 840, 110); put(P[5], 830, 270); put(P[3], 660, 90); put(P[2], 560, 260); put(P[1], 560, 120); m.setCtrl(me); m.take(me); this.goalRing = { x: 960, y: 90 }; this.cnt = 0; } else if (n === 2) { put(me, 1290, 180 + r.range(-50, 50)); put(P[4], 1170, 90); put(P[5], 1160, 290); m.setCtrl(me); m.take(me); } else if (n === 3) {
        const w = P[5], top = r() < 0.5; put(me, 1345, 180); put(w, 1300, top ? 40 : 320); put(P[4], 1080, 180); m.take(w); m.setCtrl(me); this.feed = 50; } else if (n === 4) { put(me, 700, 180); m.setCtrl(me); m.take(me); const d = P[13]; d.off = false; put(d, 1010, 180); } else { put(me, 700, 180); const d = P[13]; d.off = false; put(d, 900, 180); m.take(d); m.setCtrl(me); }
      this.coach(DRILLS[n][this.input.touch ? 'touch' : 'text']);
    }
    passed() { this.snd.play('good'); this.fx.ring(this.m.ctrl.x, this.m.ctrl.y, '#ffd23f', 40); if (++this.less >= DRILLS.length) { save.taught = true; persist(); this.less = -1; this.coach(''); this.ui.shout('Ready to play', 'Practice complete', 'good', 2200); this.phase = 'out'; this.outT = 130; return; } this.ui.shout('Nice', '', 'good', 800); this.next = 55; }
    trainTick() {
      const m = this.m, b = m.ball, c = m.ctrl; if (this.next > 0) { if (--this.next === 0) this.drill(); return; } if (this.less < 0) return; this.dt++;
      if (this.less === 0) { if (dist(c, this.goalRing) < 26) this.passed(); } else if (this.less === 3) { const w = m.players[5]; w.want = 0; if (this.feed > 0) { w.vx = w.vy = 0; if (--this.feed === 0) { m.kickTo(w, null, 'lob', 1346, 180 + (w.y < 180 ? -4 : 4)); b.target = m.ctrl = m.players[6]; } } else if (this.dt > 260) this.drill(); } else if (this.less === 4 || this.less === 2) { if ((b.owner ? b.owner.team : b.x < 1100 && this.less === 2) && ++this.lost > 40) this.drill(); } else if (this.less === 5 && b.owner && b.owner.team === 0) return this.passed();
      if (m.state !== 'live' && m.dead > 70 || m.state === 'restart') this.drill();
    }
    coach(t) { const c = $('coach'); c.textContent = t; c.hidden = !t; }

    // ----- penalties ---------------------------------------------------------------------------
    shootout() { this.so = new QS.Shootout(this.rng() < 0.5 ? 0 : 1); this.ui.shootout(this.so, this.home, this.away); this.ui.shout('Penalties', 'Best of five, then sudden death', '', 1900); this.kickNo = [0, 0]; this.penalty(this.so.turn); }
    penalty(team) {
      const m = this.m, L = m.players.filter((p) => p.team === team && !p.gk), n = this.kickNo ? this.kickNo[team]++ : 0, tk = L[(L.length - 1 - n % L.length)], k = this.pk = new QS.Penalty({ rng: this.rng, kicker: tk.r.shot, keeper: m.players[(1 - team) * 7].r.gk, human: team === 0 ? 'kick' : 'keep' }); k.tk = tk; k.gk = m.players[(1 - team) * 7]; k.team = team; k.kits = { kicker: this.kits[team], keeper: this.gkits[1 - team] };
      this.phase = 'pen'; this.charge = null; this.fx.clear(); $('meters').hidden = true; this.rd.zoom = 1.12; this.st.want = 0.35; this.snd.play('whistle'); const t = this.input.touch; this.coach(team === 0 ? (t ? 'Drag to aim, then hold Shoot for power and let go.' : 'Aim with WASD or the mouse. Hold K or the mouse button for power, then let go.') : t ? 'Your keeper: tap a circle to dive as the kick is taken.' : 'Your keeper: press left, up or right to dive as the kick is taken.');
    }
    penTick() {
      const k = this.pk, [x, y] = this.input.vector(), was = k.phase; if (k.human === 'kick') k.move(x, y); k.tick(); if (k.t % 62 === 0 && (k.phase === 'aim' || k.phase === 'power')) this.snd.play('heart'); if (k.phase === 'fly' && was === 'run') { this.snd.play('shot', 0.7 + k.power * 0.4); this.fx.shake = 2 + k.power * 4; this.coach(''); }
      if (k.res && !k.told) {
        k.told = true; const mine = k.team === 0, ok = k.res === 'goal', good = mine === ok; this.st.want = 1.2; this.fx.shake = 6;
        if (ok) { this.snd.play('net'); this.snd.play(mine ? 'goal' : 'bad'); this.ui.shout('Goal!', '', mine ? 'good' : 'bad', 1100); } else if (k.res === 'saved') { this.snd.play('save'); this.snd.play('ooh'); this.ui.shout('Saved!', '', good ? 'good' : 'bad', 1100); if (!mine) this.award('keeper'); } else { this.snd.play(k.res === 'post' ? 'post' : 'ooh'); this.ui.shout(k.res === 'post' ? 'Off the post' : 'Missed', '', good ? 'good' : 'bad', 1100); }
        if (good) { const W = this.rd.W, R = Math.random, c = [this.home.jersey, this.home.trim, '#ffd23f']; for (let i = 0; i < 90; i++) this.fx.add(R() * W, 0, -R() * 60, (R() - 0.5), 0, 0, 120 + R() * 60, c[i % 3], 2, { g: 0 }); for (const q of this.fx.p) { q.y = -10 - R() * 80; q.z = 0; q.vy = 0.8 + R() * 1.3; } }
        if (this.so) { this.so.add(ok); this.ui.shootout(this.so, this.home, this.away); }
      }
      if (k.phase === 'done') this.penDone(k);
    }
    penDone(k) {
      this.pk = null; if (this.so) { const w = this.so.winner; if (w < 0) return this.penalty(this.so.turn); this.won = w === 0; this.coach(''); this.snd.play('full'); if (this.opts.mode === 'pens') { this.phase = 'over'; if (this.won) { save.pens++; persist(); this.fire = 6; } this.st.want = 1; return this.ui.penFinal(this.so, this.home, this.away, this.won); } return this.finish(); }
      this.phase = 'play'; this.rd.zoom = 1; this.coach(''); $('meters').hidden = false; this.m.resolvePen(k.res === 'goal', k.res === 'saved'); if (k.res === 'goal') { const b = this.m.ball; Object.assign(b, { x: k.team ? -20 : F.LEN + 20, y: F.MID + k.end.x * 36, z: 0 }); } this.quietGoal = true;
    }

    // ----- input ---------------------------------------------------------------------------------
    action(n, on, v) {
      const m = this.m; if (n === 'cancel') { this.charge = null; return; } if (n === 'blur') { if (['play', 'pen', 'replay'].includes(this.phase) && !this.paused) this.pause(); return; }
      if (n === 'pause') { if (this.paused) { if (this.sub) this.act('back'); else this.act('resume'); } else if (['play', 'pen', 'replay'].includes(this.phase)) this.pause(); return; } if (n === 'mute') { this.mute = !this.mute; this.snd.set = this.mute ? Object.assign({}, set, { sfx: 0, music: 0 }) : set; this.snd.volumes(); return this.ui.shout(this.mute ? 'Sound off' : 'Sound on', '', '', 700); }
      if (n === 'full') { const e = $('stage'); if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); else if (e.requestFullscreen) e.requestFullscreen().catch(() => {}); return; }
      if (n === 'ui') { if (!this.ui.open) return; if (v === 0 && document.activeElement) document.activeElement.click(); else if (v === 12 || v === 14) this.ui.focusStep(-1); else if (v === 13 || v === 15) this.ui.focusStep(1); return; }
      if (this.phase === 'replay') { if (on && this.repT > 12) this.endReplay(); return; }
      if (this.phase === 'pen') { const k = this.pk; if (k.human === 'keep') { if (on && n === 'tap') k.leap(v === 'left' ? -0.72 : v === 'right' ? 0.72 : 0, 0.42); return; } if (n === 'shoot' || n === 'pass') { if (on) k.press(); else k.lift(); } return; }
      if (this.phase !== 'play' || this.less < 0 && this.opts.mode === 'train') return; const c = m.ctrl;
      if (n === 'pass' && on) m.aPass(false); else if (n === 'lob' && on) m.aPass(true); else if (n === 'skill' && on) m.aSlide(); else if (n === 'switch' && on) { if (!(m.ball.owner && m.ball.owner.team === 0)) m.switchTo(); } else if (n === 'shoot') { if (on) this.press(); else this.fireShot(); } void c;
    }
    // Shoot button: charge with the ball, strike a ball on its way, tackle otherwise.
    press(aim) {
      const m = this.m, c = m.ctrl, o = m.ball.owner; if (o === c || m.state === 'restart' && m.rs.team === 0 && m.ready) { this.charge = { t: 0, p: c, aim }; return; }
      if (!o && m.state === 'live' && (m.ball.target === c || m.ball.last === 0 || dist(c, m.ball) < 90)) { m.aStrike(this.aimY(aim)); return; } m.aTackle();
    }
    aimY(a) { if (a != null) return a; const y = this.m.inp.y; if (Math.abs(y) > 0.15) return clamp(y, -1, 1) * 0.76; return this.m.players[7].y > F.MID ? -0.62 : 0.62; }
    fireShot(aim) { const c = this.charge; if (!c) return; this.charge = null; this.m.aShoot(clamp(c.t / 44, 0.14, 1), this.aimY(aim == null ? c.aim : aim)); }
    pointer(k, x, y, touch, ms) {
      if (this.phase === 'pen') { const p = this.pk, g = this.rd.toGoal(x, y); if (p.human === 'kick') { if (k !== 'cancel' && p.phase === 'aim') { p.aim.x = clamp(g.x, -1.12, 1.12); p.aim.h = clamp(g.h, 0.02, 1.08); } if (!touch) { if (k === 'down') p.press(); else if (k === 'up') p.lift(); } } else if (k === 'down') p.leap(Math.abs(g.x) < 0.34 ? 0 : Math.sign(g.x) * 0.72, 0.42); return; }
      if (this.phase === 'replay') { if (k === 'down' && this.repT > 12) this.endReplay(); return; } if (this.phase !== 'play' || touch || this.paused) return; const w = this.rd.toWorld(x, y), aim = clamp((w.y - F.MID) / 40, -1, 1), m = this.m;
      if (k === 'down') { this.mdown = true; this.press(aim); } else if (k === 'move') { if (this.mdown && this.charge) this.charge.aim = aim; } else if (k === 'up') { this.mdown = false; if (this.charge) { if (ms < 190) { this.charge = null; m.aPass(false, w.x, w.y); } else this.fireShot(aim); } } else { this.mdown = false; this.charge = null; }
    }
    pause() { this.paused = true; this.sub = false; this.charge = null; this.snd.quiet(true); this.ui.pause({ warn: this.opts.mode === 'cup', form: this.phase === 'play' && this.opts.mode !== 'train' ? this.opts.form : null }); }
    setForm(v) { this.opts.form = v; this.m.o.teams[0].form = v; this.m.o.teams[0].slots = QS.FORMS[v].s; if (this.opts.mode === 'cup') save.cup.form = v; else save.quick.form = v; persist(); }
    act(a, v) {
      this.snd.start(); this.snd.play('click'); const q = save.quick, ui = this.ui, pens = this.pensMenu;
      switch (a) {
        case 'home': this.pensMenu = false; if (this.phase === 'over') this.menu(); else ui.title(save); break; case 'cup': if (save.cup) ui.hub(save.cup); else ui.pickTeam(); break;
        case 'cTeam': save.cup = QS.Cup.start(v, QS.makeRng((Math.random() * 1e9) | 0)); persist(); ui.hub(save.cup); break; case 'cGo': this.startCup(); break; case 'buy': if (QS.Cup.buy(save.cup, v)) { this.snd.play('good'); persist(); } ui.hub(save.cup, true); break; case 'cForm': save.cup.form = v; persist(); ui.hub(save.cup, true); break;
        case 'nextCup': save.cup = QS.Cup.start(save.cup.team, QS.makeRng((Math.random() * 1e9) | 0), save.cup); persist(); ui.hub(save.cup); break; case 'abandon': ui.confirm('Start a new cup?', 'This deletes your current cup run, upgrades and titles.', 'Delete and start over', 'abandonYes'); break; case 'abandonYes': save.cup = null; persist(); ui.pickTeam(); break; case 'cancel': ui.hub(save.cup); break;
        case 'quick': case 'pens': this.pensMenu = a === 'pens'; ui.quick(q, set.diff, false, this.pensMenu); break; case 'qMe': q.me = v; ui.quick(q, set.diff, true, pens); break; case 'qOpp': q.opp = v; ui.quick(q, set.diff, true, pens); break; case 'qWx': q.wx = v; ui.quick(q, set.diff, true, pens); break; case 'qForm': q.form = v; ui.quick(q, set.diff, true, pens); break; case 'diff': set.diff = v; persist(); ui.quick(q, v, true, pens); break;
        case 'qGo': this.startQuick(); break; case 'pGo': this.startPens(); break; case 'train': this.startTrain(); break;
        case 'settings': this.sub = true; ui.settings(set); break; case 'how': this.sub = true; ui.how(); break; case 'back': this.sub = false; persist(); if (this.paused) this.pause(); else ui.title(save); break;
        case 'sdiff': set.diff = v; ui.settings(set, true); break; case 'half': set.half = +v; ui.settings(set, true); break; case 'tog': { const [k, b] = v.split(':'); set[k] = !!b; ui.settings(set, true); break; } case 'set': { const [k, x] = v.split(':'); set[k] = +x; this.snd.volumes(); persist(); break; }
        case 'pause': this.pause(); break; case 'resume': this.paused = false; this.snd.quiet(false); ui.hide(); break; case 'pForm': this.setForm(v); this.pause(); break; case 'hForm': this.setForm(v); ui.halftime(this.m, this.home, this.away, v); break; case 'second': ui.hide(); this.phase = 'play'; this.snd.play('whistle', 2); ui.shout('Second half', `${this.m.score[0]} to ${this.m.score[1]}`, '', 1300); break;
        case 'quit': this.snd.quiet(false); { const c = this.opts.mode === 'cup'; this.menu(); if (c) ui.hub(save.cup); } break; case 'after': { const c = this.opts.mode === 'cup'; this.menu(); if (c) ui.hub(save.cup); break; } case 'again': this.startQuick(); break;
      }
    }

    // ----- one simulation step ---------------------------------------------------------------------
    slow(k, n) { if (!calm) { this.ts = k; this.slowT = n; } }
    say(x, y, text, col) { this.pop.push({ x, y, text, col, t: 0 }); if (this.pop.length > 6) this.pop.shift(); }
    tick() {
      this.time += DT; this.st.step(DT); this.fx.step(this.st.weather, this.rd.W, 0); const m = this.m, b = m.ball;
      for (let i = this.pop.length - 1; i >= 0; i--) if (++this.pop[i].t > 60) this.pop.splice(i, 1);
      if (this.phase === 'pen') { this.penTick(); return; } if (this.phase === 'replay') { this.repTick(); this.camera(); return; } if (this.phase === 'out') { if (--this.outT <= 0) this.menu(); this.camera(); return; } if (this.phase === 'half') { this.camera(); return; }
      if (this.phase === 'play') { const [x, y, s] = this.input.vector(); m.inp.x = x; m.inp.y = y; m.inp.sprint = s; if (this.charge) { if (m.ball.owner !== this.charge.p && !(m.state === 'restart' && m.rs.team === 0)) this.charge = null; else if (++this.charge.t > 60) this.fireShot(); } }
      if (this.phase !== 'over' || !this.so) m.tick(); this.record(); for (const e of m.events.splice(0)) this.event(e); if (this.phase === 'play' && this.opts.mode === 'train') this.trainTick();
      this.ambient(m, b); this.camera(); this.referee(m, b);
      if (this.phase === 'play' && m.state === 'dead' && this.wantRep && m.dead > 105) this.startReplay();
      if (this.phase === 'play' && m.state === 'pen' && !this.pk) { if (++this.penW > 70) { this.penalty(m.pen.team); } } else this.penW = 0;
    }
    ambient(m, b) {
      const fx = this.fx, wx = this.st.weather, sp = Math.hypot(b.vx, b.vy); if (this.phase === 'menu' || this.phase === 'play' || this.phase === 'over') {
        for (const p of m.players) { if (p.off) continue; const s = Math.hypot(p.vx, p.vy); if ((p.anim === 'run' || p.anim === 'sprint') && Math.floor(p.ph / 4) !== p.lf) { p.lf = Math.floor(p.ph / 4); if (s > 2.5 || wx === 'rain' || wx === 'snow') fx.turf(p.x, p.y, s > 2.5 ? 2 : 1, wx); if (Math.random() < 0.3) this.st.scuff(p.x, p.y); if (p === m.ctrl) this.snd.play('step'); } if (p.act === 'slide' && p.at < 24) { fx.turf(p.x, p.y, 3, wx); this.st.scuff(p.x, p.y, p.at % 6 === 0); } if (p.act === 'save' && p.at === 30) { fx.turf(p.x, p.y, 10, wx); this.st.scuff(p.x, p.y, true); } }
        const hot = b.shot && (b.shot.hot || b.shot.q >= 1); if (b.owner) this.trail.length = 0; else { this.trail.push({ x: b.x, y: b.y, z: b.z }); if (this.trail.length > (hot ? 26 : sp > 6 ? 12 : 5)) this.trail.shift(); } if (hot) { this.hotT = 40; if (Math.random() < 0.8) fx.add(b.x, b.y, b.z + 3, -b.vx * 0.1 + (Math.random() - 0.5), (Math.random() - 0.5) * 0.6, Math.random() * 0.8, 26, Math.random() < 0.5 ? '#ffb13d' : '#ff5a1f', 1.6, { glow: 0.8, g: -0.01, fade: true }); } else if (this.hotT > 0) this.hotT--;
        b.roll = (b.roll || 0) + (b.owner ? Math.hypot(b.vx, b.vy) * 0.12 : sp * 0.09);
      }
      if (m.state === 'live') { const a = Math.min(b.x, F.LEN - b.x); this.st.want = clamp(0.72 - a / 620, 0.18, 0.7) + (b.shot ? 0.25 : 0); }
      const w = this.netW; if (w && (b.x < -F.GD * 0.6 || b.x > F.LEN + F.GD * 0.6)) { this.st.hitNet(w.side, b.y, b.z, w.v); this.snd.play('net'); this.netW = null; }
    }
    event(e) {
      const m = this.m, b = m.ball, fx = this.fx, s = this.snd, demo = this.phase === 'menu', mine = e.p && e.p.team === 0, wx = this.st.weather, train = this.phase === 'play' && this.opts.mode === 'train';
      if (demo) { if (e.type === 'goal') { this.netW = { side: e.team ? 0 : 1, v: 11 }; } else if (e.type === 'shot') fx.turf(b.x, b.y, 6, wx); return; }
      switch (e.type) {
        case 'pass': s.play(e.kind === 'lob' ? 'lob' : 'pass'); fx.turf(b.x, b.y, 3, wx); if (train && this.less === 1) this.sent = true; break;
        case 'received': if (train && this.less === 1 && this.sent) { this.sent = false; this.say(e.p.x, e.p.y, ++this.cnt + ' OF 3', '#ffd23f'); if (this.cnt >= 3) this.passed(); } break;
        case 'onetouch': this.say(e.p.x, e.p.y, 'ONE TOUCH', '#ffd23f'); break;
        case 'shot': { const hot = e.hot || e.q >= 1; s.play(hot ? 'iron' : 'shot', 0.7 + e.power * 0.4); fx.turf(b.x, b.y, 9, wx); fx.shake = Math.max(fx.shake, 2 + e.power * 4 + (hot ? 5 : 0)); if (hot) { fx.ring(b.x, b.y, '#ffd23f', 60); fx.burst(26, b.x, b.y, b.z + 3, 2.6, ['#ffb13d', '#ff5a1f', '#fff1b8'], 30, 1.8, { glow: 1, g: 0.05 }); fx.flash = 0.16; fx.ab = 1.1; fx.punch = 0.05; this.slow(0.38, 34); if (mine) this.ui.shout(e.q >= 1 ? (e.head ? 'Iron header!' : 'Iron volley!') : 'Iron shot!', '', 'good', 900); } break; }
        case 'strike': if (mine && e.q < 1) this.say(e.p.x, e.p.y, e.late ? 'LATE' : 'EARLY', '#ffffff'); if (mine && train && this.less === 3) { if (e.q >= 1) this.passed(); } break;
        case 'bounce': if (e.v > 0.7) { s.play('bounce', Math.min(1, e.v / 3)); fx.turf(b.x, b.y, 2, wx); } break; case 'touch': s.play('touch'); break; case 'header': s.play('touch', 2); break;
        case 'skill': s.play('skill'); fx.ring(e.p.x, e.p.y, '#ffffff', 22); break; case 'beat': this.say(e.p.x, e.p.y, 'BEATEN', mine ? '#ffd23f' : '#ff7a66'); fx.ab = 0.4; this.st.want = 0.9; if (mine) { if (++this.beaten >= 5) this.award('beat'); if (train && this.less === 4) this.passed(); } break;
        case 'slide': s.play('slide'); break; case 'tackle': s.play('tackle'); fx.turf(b.x, b.y, 9, wx); fx.shake = Math.max(fx.shake, 3); if (mine) this.say(e.p.x, e.p.y, 'WON IT', '#ffd23f'); break; case 'block': s.play('tackle'); fx.turf(b.x, b.y, 5, wx); break;
        case 'save': s.play('save'); fx.shake = Math.max(fx.shake, 4); if (e.p.team === 1 && e.big) s.play('ooh'); this.say(e.p.x, e.p.y - 20, e.hold ? 'HELD' : 'SAVED', '#ffffff'); break; case 'post': s.play('post'); s.play('ooh'); fx.shake = 7; fx.burst(12, b.x, b.y, b.z, 1.8, ['#ffffff', '#ffd23f'], 22, 1.2, { glow: 0.6 }); this.ui.shout('Off the frame!', '', '', 900); break; case 'miss': if (e.close) s.play('ooh'); break;
        case 'foul': s.play('whistle', 2); this.ui.shout(e.box ? 'Penalty!' : e.card ? (e.card === 'red' ? 'Red card' : 'Yellow card') : 'Foul', e.p.off ? 'Sent off for a second yellow' : '', e.p.team ? 'good' : 'bad', 1200); if (e.card) this.cardT = { t: 110, c: e.card }; break;
        case 'restart': if (e.kind !== 'kickoff' && !train) { s.play('whistle'); const N = { throw: 'Throw-in', corner: 'Corner', free: 'Free kick', goalkick: 'Goal kick' }[e.kind]; this.ui.shout(N, e.team === 0 ? (e.kind === 'corner' ? 'Lob it in and meet the volley' : e.kind === 'free' ? 'Pass, lob, or charge a shot' : '') : '', '', 1000); } break;
        case 'goal': this.goal(e); break; case 'half': this.phase = 'half'; this.charge = null; s.play('full'); this.ui.quiet(); this.ui.halftime(m, this.home, this.away, this.opts.form); break; case 'extra': s.play('full'); this.ui.shout('Extra time', 'Next goal wins', 'good', 2000); break;
        case 'over': s.play('full'); if (this.opts.knock && m.score[0] === m.score[1]) { this.m.inp.x = this.m.inp.y = 0; this.shootout(); } else { this.won = m.score[0] > m.score[1]; this.finish(); } break;
      }
    }
    goal(e) {
      const m = this.m, fx = this.fx, b = m.ball, us = e.team === 0, T = us ? this.home : this.away, K = this.kits[e.team], cols = [K.hex, K.hex2, '#ffd23f', '#ffffff']; this.netW = { side: us ? 1 : 0, v: clamp(Math.abs(b.vx) * 1.4, 6, 17) }; this.snd.play(us ? 'goal' : 'bad'); this.snd.play('whistle', 2); fx.shake = 9; fx.flash = us ? 0.2 : 0; fx.punch = 0.06; this.st.want = us ? 1.5 : 0.75; this.charge = null; this.ui.shout('GOAL!', `${T.name}, ${e.own ? 'own goal' : `number ${e.by ? e.by.num : 9}`}, ${Math.max(1, m.minute)}'`, us ? 'good' : 'bad', 2100); this.st.say(us ? 'GOAL!' : 'GOAL', 5); this.slow(0.45, 40);
      const x = b.x - this.rd.W * 0.5; fx.confetti(us ? x : x + 80, this.rd.W, cols); for (let i = 0; i < 3; i++) fx.smoke(b.x - (us ? 1 : -1) * (120 + i * 130), K.hex, 18); fx.burst(20, b.x, b.y, b.z, 2, cols, 40, 1.6, { glow: 0.5 });
      if (us && this.opts.mode !== 'train') { this.award('goal'); if (e.volley) this.award('volley'); if (m.score[0] >= 3) this.award('hat'); if (m.half >= 2 && m.minute >= 85 && m.score[0] === m.score[1] + 1) this.award('late'); } if (this.opts.mode === 'train') { if (us && this.less === 2) this.passed(); } else if (!e.pen && m.state !== 'over') { this.wantRep = true; this.goalAt = this.rec.length; }
    }
    referee(m, b) { const r = this.ref, tx = clamp(b.x - 70 + Math.sin(this.time * 0.4) * 30, 40, F.LEN - 40), ty = clamp(b.y > 190 ? b.y - 95 : b.y + 95, 24, F.W - 24), dx = tx - r.x, dy = ty - r.y, d = Math.hypot(dx, dy); r.px = r.x; r.py = r.y; const v = d < 24 ? 0 : Math.min(2.5, d * 0.03); if (v > 0.2) { r.x += dx / d * v; r.y += dy / d * v; if (Math.abs(dx) > 3) r.face = dx > 0 ? 1 : -1; r.ph += v * 0.11; r.anim = 'run'; } else { r.anim = 'idle'; r.ph += 0.06; r.face = b.x > r.x ? 1 : -1; } if (this.cardT && --this.cardT.t <= 0) this.cardT = null; }

    // ----- replays ------------------------------------------------------------------------------------
    record() { const m = this.m, P = m.players, a = new Float32Array(14 * 7 + 3); for (let i = 0; i < 14; i++) { const p = P[i], k = i * 7; a[k] = p.x; a[k + 1] = p.y; a[k + 2] = p.z; a[k + 3] = QS.ANIM_LIST.indexOf(p.anim); a[k + 4] = p.ph; a[k + 5] = p.face; a[k + 6] = p.off ? 0 : 1; } a[98] = m.ball.x; a[99] = m.ball.y; a[100] = m.ball.z; this.rec.push(a); if (this.rec.length > 460) { this.rec.shift(); if (this.goalAt) this.goalAt--; } }
    startReplay() { this.wantRep = false; if (!set.replay || this.rec.length < 90) return; this.phase = 'replay'; this.repI = Math.max(0, this.goalAt - 190); this.repEnd = Math.min(this.rec.length - 2, this.goalAt + 42); this.repT = 0; this.repNet = false; this.trail.length = 0; $('tape').hidden = false; this.ui.quiet(); this.fx.clear(); this.ts = 1; this.fx.flash = 0.25; }
    repTick() { this.repT++; const near = this.goalAt - this.repI; this.repI += near < 50 ? 0.34 : 0.8; const a = this.rec[Math.min(this.rec.length - 1, Math.floor(this.repI))]; this.trail.push({ x: a[98], y: a[99], z: a[100] }); if (this.trail.length > 18) this.trail.shift(); if (!this.repNet && (a[98] < -20 || a[98] > F.LEN + 20)) { this.repNet = true; this.st.hitNet(a[98] < 0 ? 0 : 1, a[99], a[100], 12); this.snd.play('net'); } if (this.repI >= this.repEnd) this.endReplay(); }
    endReplay() { $('tape').hidden = true; this.phase = 'play'; this.trail.length = 0; this.fx.flash = 0.2; this.m.dead = 1e4; this.rec.length = 0; this.rd.zoom = 1; }

    // ----- results ---------------------------------------------------------------------------------------
    award(id) { if (save.awards[id] || this.opts && this.opts.mode === 'train') return; save.awards[id] = 1; persist(); this.ui.award(AWARDS[id][0], AWARDS[id][1]); this.snd.play('award'); }
    finish() {
      const m = this.m, cup = this.opts.mode === 'cup', won = this.won, draw = !won && m.score[0] === m.score[1] && !this.so; this.phase = 'over'; this.charge = null; this.coach(''); this.wantRep = false; this.st.want = won ? 1.4 : 0.3; if (won) { this.fire = 8; this.snd.play('goal'); if (!m.score[1]) this.award('clean'); } let extra = '';
      if (cup) { const s = save.cup, r = QS.Cup.record(s, m.score.slice(), won, this.rng); extra = `<p>You earned ${r.earned} credit${r.earned === 1 ? '' : 's'} for upgrades.</p>`; if (s.state === 'champion') { this.award('cup'); this.fire = 16; } } persist(); $('pads').hidden = true; this.ui.quiet(); this.ui.final(m, this.home, this.away, { won, draw, cup, extra, pens: this.so ? this.so.score : null }); this.ui.shootout(null);
    }

    // ----- camera and drawing ----------------------------------------------------------------------------
    camera() {
      const m = this.m, W = this.rd.W, b = m.ball; let x, z = 1.01, zx = 0.5, zy = 0.5, k = 0.065;
      if (this.phase === 'replay') { const a = this.rec[Math.floor(this.repI)]; x = a[98] - W * 0.5; z = 1.42; zy = (TOP + a[99] * KY - a[100] - 16) / H; k = 0.13; } else {
        const o = b.owner, lead = o ? Math.cos(o.ang) * 46 : clamp(b.vx * 14, -110, 110); x = b.x + lead - W * 0.5; if (m.scored && m.state === 'dead' && m.scored.by && m.dead > 24) { const s = m.scored.by; x = s.x - W * 0.5; z = 1.3; zy = (TOP + s.y * KY - 16) / H; } else if (b.shot) z = 1.06; else if (this.charge) z = 1.04; if (this.phase === 'menu') { x -= W * 0.17; z = 1.12; } }
      this.rd.follow(x, z, zx, zy, k); if (this.fire > 0 && Math.random() < 0.05 && !calm) { this.fire--; this.fx.firework(this.rd.cam + W * (0.15 + Math.random() * 0.7), [this.home.jersey, this.home.trim, '#ffd23f', '#ff7a5a']); this.snd.play('boom'); }
    }
    draw(al) {
      const rd = this.rd, st = this.st, m = this.m, fx = this.fx, t = this.time; rd.begin(st.look); if (this.pk) { rd.zoom += (1 - rd.zoom) * 0.05; rd.zx = rd.zy = 0.5; rd.penalty(st, this.pk, this.kits, st.look, fx); return rd.end(fx); }
      const act = [], rep = this.phase === 'replay', P = m.players, b = m.ball, demo = this.phase === 'menu'; let ball;
      if (rep) { const i = Math.floor(this.repI), a = this.rec[i], c = this.rec[Math.min(i + 1, this.rec.length - 1)], f = this.repI - i; for (let j = 0; j < 14; j++) { const k = j * 7, p = P[j]; if (a[k + 6]) act.push({ x: lerp(a[k], c[k], f), y: lerp(a[k + 1], c[k + 1], f), z: lerp(a[k + 2], c[k + 2], f), anim: QS.ANIM_LIST[a[k + 3]], ph: a[k + 4], face: a[k + 5], kit: p.gk ? this.gkits[p.team] : this.kits[p.team], skin: p.skin, hair: p.hair, num: p.num }); } ball = { x: lerp(a[98], c[98], f), y: lerp(a[99], c[99], f), z: lerp(a[100], c[100], f), roll: this.repI * 0.5, trail: this.trail, hot: false }; } else {
        for (const p of P) if (!p.off) act.push({ x: lerp(p.px, p.x, al), y: lerp(p.py, p.y, al), z: lerp(p.pz, p.z, al), anim: p.anim, ph: p.ph, face: p.face, kit: p.gk ? this.gkits[p.team] : this.kits[p.team], skin: p.skin, hair: p.hair, num: p.num, own: b.owner === p, hot: b.owner === p && m.iron[p.team] >= 100 });
        const r = this.ref, sh = b.shot; act.push({ x: lerp(r.px, r.x, al), y: lerp(r.py, r.y, al), z: 0, anim: this.cardT ? 'ref' : r.anim || 'idle', ph: r.ph, face: r.face, kit: QS.REF, skin: 1, hair: 0, num: 0, card: this.cardT && this.cardT.c }); ball = { x: lerp(b.px, b.x, al), y: lerp(b.py, b.y, al), z: lerp(b.pz, b.z, al), roll: b.roll, trail: this.trail, hot: !!(sh && (sh.hot || sh.q >= 1)) };
      }
      const live = this.phase === 'play' && (m.state === 'live' || m.state === 'restart'), c = m.ctrl;
      rd.world(st, fx, act, ball, { info: demo ? 'IRON VOLLEY' : `${this.home.id} ${m.score[0]}  ${this.away.id} ${m.score[1]}`,
        under: (g, e, cam) => { if (!live) return; const cx = lerp(c.px, c.x, al) - cam, cy = TOP + lerp(c.py, c.y, al) * KY; rd.foot(g, cx, cy, 'rgba(255,210,63,.9)'); if (this.opts.mode === 'train' && this.less === 0 && !this.next) { const q = this.goalRing, r = 20 + Math.sin(t * 5) * 3; for (const k of [g, e]) { k.strokeStyle = '#ffd23f'; k.lineWidth = 3; k.globalAlpha = k === e ? 0.4 : 1; k.beginPath(); k.ellipse(q.x - cam, TOP + q.y * KY, r, r * 0.55, 0, 0, 7); k.stroke(); k.globalAlpha = 1; } }
          if (!b.owner && m.state === 'live') { if (b.z > 8) { const l = m.path.find((q) => q.z <= 0.5); if (l) rd.landing(g, l.x - cam, TOP + l.y * KY, t); } if ((b.target === c || b.last === 0) && F.LEN - c.x < 430 && !c.act) { const h = m.path.find((q) => Math.hypot(q.x - c.x, q.y - c.y) < 18 && q.z < 40); if (h && h.t < 80 && Math.hypot(b.vx, b.vy) > 1.2) rd.ring(g, e, cx, cy, h.t, !!c.prime); } }
          const o = b.owner; if (o === c && m.state === 'live' && !this.charge) { const q = m.findMate(c, m.inp.x, m.inp.y); if (q) { const X = q.x - cam, Y = TOP + q.y * KY; g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = 1; g.setLineDash([3, 3]); g.beginPath(); g.ellipse(X, Y, 11, 5, 0, 0, 7); g.stroke(); g.setLineDash([]); } } },
        over: (g, e, cam) => {
          for (const q of this.pop) { const x = q.x - cam - QS.textWidth(q.text, 1) / 2, y = TOP + q.y * KY - 50 - q.t * 0.3; g.globalAlpha = Math.min(1, (60 - q.t) / 20); QS.pixText(g, q.text, Math.round(x) + 1, Math.round(y) + 1, '#12131a', 1); QS.pixText(g, q.text, Math.round(x), Math.round(y), q.col, 1); g.globalAlpha = 1; }
          if (!live) return; const X = lerp(c.px, c.x, al) - cam, Y = TOP + lerp(c.py, c.y, al) * KY - lerp(c.pz, c.z, al); if (X < 4 || X > rd.W - 4) rd.pointer(g, rd.W, X, Math.round(TOP + c.y * KY), '#ffd23f', t); else { rd.marker(g, X, Y - 41, t, '#ffd23f'); if (this.charge) rd.bar(g, X, Y - 50, Math.min(1, this.charge.t / 44), '#7fdc6b'); }
          const q = b.owner; if (q && q.team === 1) { const x = q.x - cam; if (x > 0 && x < rd.W) rd.marker(g, x, TOP + q.y * KY - 41, t, '#ff7a66'); } rd.radar(g, m, this.kits, c);
        } });
      rd.end(fx);
    }
    frame(t) {
      requestAnimationFrame((n) => this.frame(n));
      try {
        const ms = this.last ? t - this.last : 16.7; this.last = t; this.input.poll(); if (!document.hidden && ms < 200) this.rd.pace(ms);
        if (!this.paused) { if (this.slowT > 0 && --this.slowT === 0) this.ts = 1; this.acc += Math.min(ms / 1000, 0.1) * this.ts; let n = 0; while (this.acc >= DT && n++ < 8) { this.acc -= DT; this.tick(); } if (this.acc > DT) this.acc = 0; }
        this.draw(this.paused ? 1 : clamp(this.acc / DT, 0, 1)); if (this.phase !== 'menu') this.ui.hud(this.m, this.m.ctrl.sta, this.opts.mode === 'train' ? 'Practice' : this.so ? 'Pens' : '');
        const on = !this.paused && this.phase !== 'menu'; this.snd.crowd(on ? clamp(this.st.cheer, 0, 1) : 0); this.snd.chant(on && this.phase === 'play' && this.st.cheer > 0.42); this.snd.music(this.phase === 'menu' || this.phase === 'over');
      } catch (err) { if (!this.err || this.err < 3) { this.err = (this.err || 0) + 1; console.error('[iron-volley]', err); } }
    }
  }
  QS.game = new Game(); QS.save = save;
})(globalThis.QS);
