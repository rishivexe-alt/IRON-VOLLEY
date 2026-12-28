// Load in the page, then run drillsTest(). A scripted player finishes every practice drill with real key events.
window.drillsTest = function () {
  const g = QS.game, keep = localStorage.getItem('iron-volley-1'), raf = requestAnimationFrame, lg = []; window.requestAnimationFrame = () => 0; g.menu(); document.querySelector('#panel [data-act=train]').click();
  const key = (c, t) => dispatchEvent(new KeyboardEvent(t || 'keydown', { code: c, key: c, bubbles: true })), tap = (c) => { key(c); key(c, 'keyup'); }, steer = (x, y) => { const c = g.m.ctrl; for (const [k, on] of [['KeyD', x - c.x > 6], ['KeyA', c.x - x > 6], ['KeyS', y - c.y > 6], ['KeyW', c.y - y > 6]]) key(k, on ? 'keydown' : 'keyup'); };
  let n = 0, last = -1, since = 0; while (g.phase !== 'menu' && n++ < 15000) {
    const L = g.less, m = g.m, c = m.ctrl, b = m.ball; if (L !== last) { lg.push([L, n - since]); since = n; last = L; }
    if (!g.next && g.phase === 'play') {
      if (L === 0) steer(960, 90); else if (L === 1) { steer(c.x, c.y); if (b.owner === c && n % 50 === 0) tap('Space'); } else if (L === 2) { if (b.owner === c && !g.charge && m.state === 'live') { key('KeyW'); key('KeyK'); } if (g.charge && g.charge.t > 30) key('KeyK', 'keyup'); } else if (L === 3) { steer(c.x, c.y); if (!b.owner) { const h = m.path.find((q) => Math.hypot(q.x - c.x, q.y - c.y) < 18 && q.z < 40); if (h && h.t <= 8 && !c.prime && !c.act) tap('KeyK'); } } else if (L === 4) { const d = m.players[13]; steer(c.x + 50, c.y); if (b.owner === c && Math.hypot(d.x - c.x, d.y - c.y) < 34 && n % 8 === 0) tap('KeyX'); } else if (L === 5) { steer(b.x, b.y); if (Math.hypot(b.x - c.x, b.y - c.y) < 26 && n % 20 === 0) tap('KeyK'); }
    } g.tick();
  }
  for (const k of ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyK']) key(k, 'keyup'); const done = g.phase === 'menu'; if (keep) localStorage.setItem('iron-volley-1', keep); else localStorage.removeItem('iron-volley-1'); window.requestAnimationFrame = raf; g.menu(); raf((t) => g.frame(t)); return { done, ticksPerDrill: lg, err: g.err };
};
