// Menus and heads-up display. Screens are HTML strings built only from the game's own data.
(function (QS) {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const tc = (t) => `style="--t1:${t.jersey};--t2:${t.trim}"`;

  class UI {
    constructor(onAct) {
      this.panel = $('panel'); this.cache = new Map(); this.shoutT = 0;
      $('stage').addEventListener('click', (e) => { const b = e.target.closest('[data-act]'); if (b && !b.disabled) onAct(b.dataset.act, b.dataset.v, b); });
      this.panel.addEventListener('input', (e) => { if (e.target.dataset.set) onAct('set', e.target.dataset.set + ':' + e.target.value, e.target); });
      // Arrow keys move between buttons in any menu.
      addEventListener('keydown', (e) => {
        if (this.panel.hidden || !/^Arrow/.test(e.key) || e.target.type === 'range') return;
        const L = [...this.panel.querySelectorAll('button:not(:disabled),input')]; if (!L.length) return; e.preventDefault();
        this.focusStep(/Down|Right/.test(e.key) ? 1 : -1, L);
      });
    }
    focusStep(d, L) { L = L || [...this.panel.querySelectorAll('button:not(:disabled),input')]; if (!L.length) return; const i = L.indexOf(document.activeElement); L[(i < 0 ? 0 : i + d + L.length) % L.length].focus(); }
    set(id, v) { if (this.cache.get(id) !== v) { this.cache.set(id, v); $(id).textContent = v; } }
    show(html, o) {
      const keep = o && o.keep, act = document.activeElement, id = keep && act && act.dataset.act ? act.dataset.act + '|' + (act.dataset.v || '') : null, top = this.panel.scrollTop;
      this.panel.innerHTML = html; this.panel.hidden = false; this.panel.classList.toggle('dim', !(o && o.clear));
      let f = null; if (id) f = [...this.panel.querySelectorAll('[data-act]')].find((b) => b.dataset.act + '|' + (b.dataset.v || '') === id && !b.disabled);
      f = f || this.panel.querySelector('[data-first]') || this.panel.querySelector('button:not(:disabled)'); if (f) f.focus({ preventScroll: true });
      this.panel.scrollTop = keep ? top : 0;
    }
    hide() { this.panel.hidden = true; this.panel.innerHTML = ''; if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur(); }
    get open() { return !this.panel.hidden; }
    shout(text, sub, tone, ms) {
      const s = $('shout'), d = document.createElement('div'); d.className = tone || ''; d.textContent = text;
      if (sub) { const m = document.createElement('small'); m.textContent = sub; d.append(m); }
      s.replaceChildren(d); clearTimeout(this.st); this.st = setTimeout(() => { d.classList.add('out'); this.st = setTimeout(() => s.replaceChildren(), 220); }, ms || 1300);
    }
    quiet() { clearTimeout(this.st); $('shout').replaceChildren(); }
    award(name, text) { const a = $('award'); a.innerHTML = '<b></b><span></span>'; a.firstChild.textContent = name; a.lastChild.textContent = text; a.hidden = false; clearTimeout(this.at); this.at = setTimeout(() => { a.hidden = true; }, 3800); }

    teams(home, away, kits) { for (const [id, t, k] of [['bugA', home, kits[0]], ['bugB', away, kits[1]]]) { const e = $(id); e.style.setProperty('--t1', k.hex); e.style.setProperty('--t2', k.hex2); e.classList.toggle('pale', k.hex === '#f1eee2'); e.querySelector('b').textContent = t.id; } }
    hud(m, sta, note) {
      if (this.cache.get('sc') !== m.score.join()) { this.cache.set('sc', m.score.join()); $('bugA').querySelector('strong').textContent = m.score[0]; $('bugB').querySelector('strong').textContent = m.score[1]; }
      this.set('bugT', note || (m.half === 3 ? 'ET ' : '') + m.minute + "'");
      const low = !note && m.half >= 2 && m.clock > m.len * 0.85; if (this.cache.get('low') !== low) { this.cache.set('low', low); $('bugT').parentNode.classList.toggle('low', low); }
      const s = sta.toFixed(2), h = (m.iron[0] / 100).toFixed(2); if (this.cache.get('st') !== s) { this.cache.set('st', s); $('mStam').style.transform = `scaleX(${s})`; $('mStam').style.background = sta < 0.25 ? 'var(--red)' : ''; }
      if (this.cache.get('ht') !== h) { this.cache.set('ht', h); $('mHeat').style.transform = `scaleX(${h})`; $('heatL').classList.toggle('hot', m.iron[0] >= 100); }
    }
    shootout(s, a, b) { const el = $('so'); if (!s) { el.hidden = true; return; } const n = Math.max(5, s.k[0].length, s.k[1].length), row = (t, k) => `<div role="img" aria-label="${t.name}: ${k.filter((x) => x).length} of ${k.length}"><b>${t.id}</b>${Array.from({ length: n }, (_, i) => `<i class="${i < k.length ? (k[i] ? 'y' : 'n') : ''}"></i>`).slice(Math.max(0, n - 8)).join('')}</div>`; el.innerHTML = row(a, s.k[0]) + row(b, s.k[1]); el.hidden = false; }

    // ----- screens -----------------------------------------------------------------
    title(sv) {
      const s = sv.cup, live = s && s.state === 'on'; this.show(`<section class="title"><h1>IRON<br>VOLLEY</h1><p>Pass, cross, and meet it on the volley. Time it right and nobody stops it.</p><nav>
        <button class="go" data-first data-act="cup"><span>${live ? 'Continue cup' : 'Iron Cup'}</span><small>${live ? `${QS.team(s.team).name}, ${QS.Cup.STAGES[s.stage].toLowerCase()}` : 'Sixteen teams, one trophy'}</small></button>
        <button data-act="quick"><span>Quick match</span><small>Pick teams and weather</small></button><button data-act="pens"><span>Penalty shootout</span><small>${sv.pens ? 'Shootouts won: ' + sv.pens : 'Best of five'}</small></button>
        <button data-act="train"><span>Practice</span><small>${sv.taught ? 'Drills, no clock' : 'Start here if you are new'}</small></button><div class="two"><button data-act="how">How to play</button><button data-act="settings">Settings</button></div></nav></section>`, { clear: true });
    }
    teamGrid(act, sel, off) { return `<div class="teams">${QS.TEAMS.map((t) => `<button ${tc(t)} data-act="${act}" data-v="${t.id}" aria-pressed="${t.id === sel}" ${t.id === off ? 'disabled' : ''}>${t.city}<b>${t.name}</b></button>`).join('')}</div>`; }
    seg(act, list, sel) { return `<div class="seg">${list.map(([v, n]) => `<button data-act="${act}" data-v="${v}" aria-pressed="${String(v) === String(sel)}">${n}</button>`).join('')}</div>`; }
    forms(act, sel) { return `<div class="field"><span>Formation</span>${this.seg(act, Object.entries(QS.FORMS).map(([k, f]) => [k, `${k} ${f.note.toLowerCase()}`]), sel)}</div>`; }
    quick(q, diff, keep, pens) {
      this.show(`<section class="card wide"><h2>${pens ? 'Penalty shootout' : 'Quick match'}</h2><h3 style="margin-top:14px">Your team</h3>${this.teamGrid('qMe', q.me, q.opp)}<h3 style="margin-top:14px">Opponent</h3>${this.teamGrid('qOpp', q.opp, q.me)}
        ${pens ? '' : this.forms('qForm', q.form)}<div class="field"><span>Conditions</span>${this.seg('qWx', Object.entries(QS.WEATHER).map(([k, w]) => [k, w.name]), q.wx)}</div><div class="field"><span>Difficulty</span>${this.seg('diff', Object.entries(QS.DIFFS).map(([k, d]) => [k, d.name]), diff)}</div>
        <div class="row"><button class="go" data-first data-act="${pens ? 'pGo' : 'qGo'}">${pens ? 'Start shootout' : 'Kick off'}</button><button data-act="home">Back</button></div></section>`, { keep });
    }
    pickTeam() { this.show(`<section class="card wide"><h2>Choose your team</h2><p>Three group matches, then knockouts. Every match earns credits to build your squad, and upgrades carry into the next cup.</p>${this.teamGrid('cTeam', '')}<div class="row"><button data-act="home">Back</button></div></section>`); }
    hub(s, keep) {
      const me = QS.team(s.team), C = QS.Cup, g = C.mine(s), rank = C.sort(s, g), last = s.results[s.results.length - 1]; let top;
      if (s.state !== 'on') { const won = s.state === 'champion'; top = `<h2>${won ? 'Cup winners!' : last && last.stage ? 'Knocked out' : 'Out in the groups'}</h2><p>${won ? `The ${me.name} lift the Iron Cup. That makes ${s.titles}.` : last && last.stage ? `The run ends in the ${C.STAGES[last.stage].toLowerCase()} against the ${QS.team(last.opp).name}.` : `The ${me.name} finished ${['1st', '2nd', '3rd', '4th'][rank.indexOf(s.team)]}. The top two go through.`} Your squad carries over, and opponents get tougher.</p><div class="row"><button class="go" data-first data-act="nextCup">Enter cup ${s.year + 1}</button><button data-act="home">Main menu</button></div>`; } else {
        const o = QS.team(s.opp); top = `<h2>${C.STAGES[s.stage]}${s.stage ? '' : `, match ${s.round + 1} of 3`}</h2><div class="vs"><div ${tc(me)}>${me.city}<b>${me.name}</b>${me.id}</div><h3>vs</h3><div ${tc(o)}>${o.city}<b>${o.name}</b>Strength ${Math.round(C.oppStr(s))}</div></div><p>${QS.WEATHER[s.wx].name}, cup ${s.year}${s.stage ? '. Level after 90 minutes means golden goal, then penalties.' : ''}</p><div class="row"><button class="go" data-first data-act="cGo">Play match</button><button data-act="home">Main menu</button><button data-act="abandon">New cup</button></div>`; }
      const skills = QS.SKILLS.map(([k, n, d]) => { const v = s.rat[k], c = C.cost(v); return `<div class="skill"><div>${n}<small>${d}</small></div><span class="pips" role="img" aria-label="${v} of 10">${'<i class="on"></i>'.repeat(v)}${'<i></i>'.repeat(10 - v)}</span><button data-act="buy" data-v="${k}" ${c > s.credits ? 'disabled' : ''} aria-label="Upgrade ${n}">${c === Infinity ? 'Max' : '+1 for ' + c}</button></div>`; }).join('');
      const T = s.table, table = `<table><thead><tr><th>Team</th><th>P</th><th>W</th><th>D</th><th>L</th><th>GD</th><th>Pts</th></tr></thead><tbody>${rank.map((id, i) => { const r = T[id], gd = r.f - r.a; return `<tr class="${id === s.team ? 'me' : ''} ${i === 1 ? 'cut' : ''}"><td>${QS.team(id).name}</td><td>${r.p}</td><td>${r.w}</td><td>${r.d}</td><td>${r.l}</td><td>${gd > 0 ? '+' : ''}${gd}</td><td>${r.pts}</td></tr>`; }).join('')}</tbody></table>`;
      const nm = (id) => `<span class="${id === s.team ? 'me' : ''}">${QS.team(id).name}</span>`, ko = s.ko && s.stage ? s.ko.map(([a, b]) => `<div class="tie">${nm(a)}<span>v</span>${nm(b)}</div>`).join('') : '';
      this.show(`<section class="card wide">${top}<div class="hub"><div><h3>Upgrades: ${s.credits} credit${s.credits === 1 ? '' : 's'}</h3>${skills}</div><div>${ko ? `<h3>${C.STAGES[s.stage]}</h3>${ko}` : `<h3>Your group</h3>${table}`}${this.forms('cForm', s.form)}</div></div></section>`, { keep });
    }
    confirm(t, p, yes, act) { this.show(`<section class="card"><h2>${t}</h2><p>${p}</p><div class="row"><button data-act="${act}">${yes}</button><button class="go" data-first data-act="cancel">Cancel</button></div></section>`); }
    settings(s, keep) {
      const onoff = (k) => this.seg('tog', [[k + ':1', 'On'], [k + ':', 'Off']], k + ':' + (s[k] ? 1 : '')), range = (k, n) => `<div class="field"><label for="r-${k}">${n}</label><input type="range" id="r-${k}" min="0" max="1" step="0.05" value="${s[k]}" data-set="${k}"></div>`;
      this.show(`<section class="card wide"><h2>Settings</h2><div class="field"><span>Difficulty</span>${this.seg('sdiff', Object.entries(QS.DIFFS).map(([k, d]) => [k, d.name]), s.diff)}</div><div class="field"><span>Half length</span>${this.seg('half', [[60, '1 min'], [120, '2 min'], [180, '3 min']], s.half)}</div>${range('sfx', 'Sound effects')}${range('music', 'Music')}
        <div class="field"><span>Screen shake</span>${onoff('shake')}</div><div class="field"><span>Flashes</span>${onoff('flash')}</div><div class="field"><span>Glow effects</span>${onoff('bloom')}</div><div class="field"><span>TV scanlines</span>${onoff('crt')}</div><div class="field"><span>Goal replays</span>${onoff('replay')}</div><div class="row"><button class="go" data-first data-act="back">Done</button></div></section>`, { keep });
    }
    how() {
      const dl = (a) => `<dl>${a.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>`;
      this.show(`<section class="card wide"><h2>How to play</h2><p>You attack to the right and control the player under the yellow arrow. Control follows the ball as you pass.</p><div class="keys">
        <div><h3>With the ball</h3>${dl([['WASD / arrows', 'Move'], ['Shift', 'Sprint. Drains stamina'], ['Space', 'Pass the way you are steering'], ['L', 'Lob or cross'], ['Hold K', 'Charge a shot. Up or down picks the corner'], ['X', 'Skill turn. Beats a tackle']])}</div>
        <div><h3>Without it</h3>${dl([['K', 'Tackle'], ['X', 'Slide tackle. Risky from behind'], ['Space, Q or E', 'Switch player']])}</div>
        <div><h3>The volley</h3>${dl([['K', 'As the ball reaches you, when the ring turns gold']])}<p>Works on crosses, headers and first-time shots. Perfect timing is an iron volley.</p></div>
        <div><h3>Mouse, touch, gamepad</h3>${dl([['Mouse', 'Click to pass there, hold to shoot, right-click for skill or slide'], ['Touch', 'Left thumb moves, buttons do the rest'], ['Gamepad', 'A pass, B shoot, Y lob, RB skill, RT sprint, LB switch']])}</div></div>
        <p style="margin-top:18px">Good passes, tackles and turns fill the Iron meter. When it is full, your next shot is on fire. There is no offside. A foul in the box is a penalty.</p><div class="row"><button class="go" data-first data-act="back">Got it</button></div></section>`);
    }
    pause(o) { this.show(`<section class="card"><h2>Paused</h2>${o.form ? this.forms('pForm', o.form) : ''}<div class="row even"><button class="go" data-first data-act="resume">Resume</button><button data-act="settings">Settings</button><button data-act="how">How to play</button><button data-act="quit">Quit to menu</button></div>${o.warn ? '<p style="margin:16px 0 0">Quitting abandons this match. You can replay it from the cup screen.</p>' : ''}</section>`); }
    compare(m) { const [a, b] = m.stats, p = m.possession, pc = (s) => s.pass ? Math.round(s.passOk / s.pass * 100) + '%' : '0%'; return `<div class="comp">${[[p + '%', 'Possession', 100 - p + '%'], [a.shots, 'Shots', b.shots], [a.on, 'On target', b.on], [pc(a), 'Passes completed', pc(b)], [a.tackles, 'Tackles won', b.tackles], [a.saves, 'Saves', b.saves]].map((r) => `<div><b>${r[0]}</b><span>${r[1]}</span><b>${r[2]}</b></div>`).join('')}</div>`; }
    scorers(m) { const f = (t) => m.scorers.filter((s) => s.team === t).map((s) => `No. ${s.num}, ${s.min}'${s.pen ? ' (pen)' : s.own ? ' (own goal)' : ''}`).join('<br>'); return m.scorers.length ? `<div class="goals"><div>${f(0)}</div><div>${f(1)}</div></div>` : ''; }
    board(m, me, op, mid) { return `<div class="vs"><div ${tc(me)}><b>${me.name}</b><strong>${m.score[0]}</strong></div><h3>${mid || 'to'}</h3><div ${tc(op)}><b>${op.name}</b><strong>${m.score[1]}</strong></div></div>${this.scorers(m)}`; }
    halftime(m, me, op, form) { this.show(`<section class="card wide"><h2>Half-time</h2>${this.board(m, me, op)}${this.compare(m)}${this.forms('hForm', form)}<div class="row"><button class="go" data-first data-act="second">Second half</button></div></section>`); }
    final(m, me, op, o) { this.show(`<section class="card wide"><h2>${o.won ? 'You win!' : o.draw ? 'Draw' : 'Full time'}</h2>${this.board(m, me, op, o.pens ? `${o.pens[0]}-${o.pens[1]} pens` : m.half === 3 ? 'AET' : '')}${this.compare(m)}${o.extra || ''}<div class="row"><button class="go" data-first data-act="after">Continue</button>${o.cup ? '' : '<button data-act="again">Rematch</button>'}</div></section>`); }
    penFinal(s, me, op, won) { const [a, b] = s.score; this.show(`<section class="card"><h2>${won ? 'You win!' : 'Beaten on penalties'}</h2><div class="vs"><div ${tc(me)}><b>${me.name}</b><strong>${a}</strong></div><h3>to</h3><div ${tc(op)}><b>${op.name}</b><strong>${b}</strong></div></div><div class="row"><button class="go" data-first data-act="pGo">Go again</button><button data-act="home">Main menu</button></div></section>`); }
  }
  QS.UI = UI; QS.$ = $;
})(globalThis.QS);
