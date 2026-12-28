// Load in the page, then run soak(games, { knock }, first). Whole matches on autopilot through the real
// menus and HUD, with random button presses. Reports exceptions, stuck states and frame cost.
window.soak = function (games, opts, first) {
  const g = QS.game, errs = [], keep = localStorage.getItem('iron-volley-1'), out = [], seen = {}, oe = console.error, raf = requestAnimationFrame, half = QS.save.settings.half; let frames = 0, ms = 0, worst = 0; const times = []; console.error = (...a) => errs.push(a.map((x) => (x && x.stack) || String(x)).join(' ')); window.requestAnimationFrame = () => 0; QS.save.settings.half = 60;
  try {
    for (let i = first || 0; i < games + (first || 0); i++) {
      const wx = Object.keys(QS.WEATHER)[i % 5]; g.begin(Object.assign({ mode: 'quick', me: QS.TEAMS[i % 16].id, opp: QS.TEAMS[(i + 5) % 16].id, wx, form: Object.keys(QS.FORMS)[i % 3], rat: QS.ratings(6), opRat: QS.ratings(6) }, opts)); g.m.auto = true; let n = 0, last = '', same = 0;
      while (g.phase !== 'over' && n++ < 90000) {
        seen[g.phase] = (seen[g.phase] || 0) + 1; const k = [g.phase, g.m.minute, g.m.score, g.m.state, g.pk && g.pk.phase, g.so && g.so.k.flat().length].join(); same = k === last ? same + 1 : 0; last = k; if (same > 3000) throw new Error('stuck in ' + k); const R = Math.random;
        if (g.phase === 'half') document.querySelector('#panel [data-act=second]').click(); else if (g.phase === 'pen') { if (g.pk.human === 'kick') { g.pk.aim.x = Math.sin(i + n) * 0.8; if (R() < 0.05) g.action('shoot', true); if (R() < 0.05) g.action('shoot', false); } else if (R() < 0.04) g.action('tap', true, R() < 0.5 ? 'left' : 'right'); } else if (g.phase === 'play' && R() < 0.004) g.action(['pass', 'shoot', 'lob', 'skill', 'switch'][R() * 5 | 0], R() < 0.7);
        g.tick(); if (n % 20 === 0) { const t = performance.now(); g.draw(0.5); g.ui.hud(g.m, g.m.ctrl.sta, ''); const e = performance.now() - t; ms += e; frames++; times.push(e); worst = Math.max(worst, e); } if (errs.length) throw new Error('console error');
      }
      if (g.phase !== 'over') throw new Error('did not finish'); out.push([wx, g.m.score.join('-'), g.so ? 'pens ' + g.so.score.join('-') : '', n, g.fx.p.length]);
    }
  } catch (e) { errs.push(e.stack); }
  QS.save.settings.half = half; console.error = oe; window.requestAnimationFrame = raf; if (keep) localStorage.setItem('iron-volley-1', keep); else localStorage.removeItem('iron-volley-1'); g.menu(); raf((t) => g.frame(t)); times.sort((a, b) => a - b); return { out, errs: errs.slice(0, 3), seen, avgFrameMs: +(ms / frames).toFixed(2), p95: +(times[times.length * 0.95 | 0] || 0).toFixed(1), worst: +worst.toFixed(1) };
};
