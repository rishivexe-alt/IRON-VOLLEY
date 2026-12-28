// CPU against CPU. node tests/matches.mjs [games] [strengthA] [strengthB] [seed]
import QS from './load.mjs';
const n = +process.argv[2] || 20, A = +process.argv[3] || 5, B = +process.argv[4] || 5, seed = +process.argv[5] || 1, sum = {}, add = (k, v) => { sum[k] = (sum[k] || 0) + v; }, WX = Object.keys(QS.WEATHER), F = Object.keys(QS.FORMS);
const t0 = Date.now(); let ticks = 0, maxStill = 0;
for (let g = 0; g < n; g++) {
  const m = new QS.Match({ teams: [{ rat: QS.ratings(A), form: F[g % 3] }, { rat: QS.ratings(B), form: F[(g + 1) % 3] }], diff: 'pro', weather: WX[g % 5], rng: QS.makeRng(seed * 1000 + g), half: 120, human: -1, cup: g % 4 === 0 });
  let i = 0, still = 0; while (m.state !== 'over' && i++ < 60000) {
    m.tick(); ticks++; const b = m.ball; still = Math.hypot(b.x - b.px, b.y - b.py) < 0.01 ? still + 1 : 0; if (still > maxStill) maxStill = still;
    for (const p of m.players) if (!Number.isFinite(p.x + p.y + p.z + p.ph + p.ang + p.sta)) throw new Error('bad player value, tick ' + i + ' act ' + p.act);
    if (!Number.isFinite(b.x + b.y + b.z)) throw new Error('bad ball value, tick ' + i); if (b.x < -80 || b.x > QS.F.LEN + 80 || b.y < -90 || b.y > QS.F.W + 90) throw new Error('ball escaped ' + [b.x, b.y, m.state]);
    for (const e of m.events) { add('ev_' + e.type, 1); if (e.type === 'goal') { add('g' + (e.team), 1); if (e.pen) add('penGoals', 1); if (e.own) add('own', 1); if (e.volley) add('volleyGoals', 1); add('goalDist', e.d); } if (e.type === 'restart') add('rs_' + e.kind, 1); } m.events.length = 0;
  }
  if (m.state !== 'over') throw new Error('match never ended, state ' + m.state);
  add('winA', m.score[0] > m.score[1] ? 1 : 0); add('draw', m.score[0] === m.score[1] ? 1 : 0); add('goals', m.score[0] + m.score[1]);
  for (const s of m.stats) for (const k in s) if (k !== 'poss') add(k, s[k]); add('possA', m.possession);
}
const o = {}; for (const k of Object.keys(sum).sort()) o[k] = +(sum[k] / n).toFixed(2); o.goalDist = Math.round(sum.goalDist / sum.goals); o.passPct = Math.round(sum.passOk / sum.pass * 100); o.onPct = Math.round(sum.on / sum.shots * 100);
console.log(JSON.stringify(o).replace(/"/g, ''), `| ${maxStill} max still ticks | ${((Date.now() - t0) / ticks * 1000).toFixed(0)} us/tick`);
