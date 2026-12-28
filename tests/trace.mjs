// Prints one match's events in order, for eyeballing how play flows. node tests/trace.mjs [seed] [ticks]
import QS from './load.mjs';
const m = new QS.Match({ teams: [{ rat: QS.ratings(5) }, { rat: QS.ratings(5) }], rng: QS.makeRng(+process.argv[2] || 3), human: -1 }); const out = [];
for (let i = 0; i < (+process.argv[3] || 1500); i++) { m.tick(); for (const e of m.events) out.push(`${i} ${e.type}${e.p ? ' ' + e.p.team + '#' + e.p.ix : ''}${e.kind ? ' ' + e.kind : ''}@${Math.round(m.ball.x)},${Math.round(m.ball.y)}`); m.events.length = 0; }
console.log(out.join('  '));
