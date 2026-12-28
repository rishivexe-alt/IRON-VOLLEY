// Runs many whole cups and penalty duels: node tests/cup.mjs [cups]
import QS from './load.mjs';
const N = +(process.argv[2] || 400), rng = QS.makeRng(5), ends = {}; let bad = 0; const ok = (c, m) => { if (!c) { bad++; console.log('FAIL', m); } };
for (let i = 0; i < N; i++) {
  let s = QS.Cup.start(QS.TEAMS[i % 16].id, rng); for (let year = 0; year < 3; year++) {
    let n = 0; while (s.state === 'on' && n++ < 10) { ok(s.opp && s.opp !== s.team, 'opponent'); const k = rng.pick(Object.keys(s.rat)); QS.Cup.buy(s, k); ok(s.credits >= 0 && s.rat[k] <= 10, 'credits'); const a = rng.int(0, 4), b = rng.int(0, 3); QS.Cup.record(s, [a, b], a === b ? rng() < 0.5 : a > b, rng); s = JSON.parse(JSON.stringify(s)); }
    ok(n <= 6, 'too many matches'); for (const g of s.groups) { ok(g.every((t) => s.table[t].p === 3), 'group games'); ok(g.reduce((t, x) => t + s.table[x].f - s.table[x].a, 0) === 0, 'goal difference'); } ends[s.state + s.stage] = (ends[s.state + s.stage] || 0) + 1; s = QS.Cup.start(s.team, rng, s); }
}
console.log('cups', ends);
// The CPU keeper against good and careless kicks, and a player keeper who reads, guesses or stands still.
const kick = (x, h, hold) => { const c = {}; for (let i = 0; i < 4000; i++) { const p = new QS.Penalty({ rng, kicker: 6, keeper: 6, human: 'kick' }); p.aim = { x, h }; for (let t = 0; t < 30; t++) p.tick(); p.press(); for (let t = 0; t < hold; t++) p.tick(); p.lift(); for (let t = 0; t < 400 && p.phase !== 'done'; t++) p.tick(); ok(p.phase === 'done', 'kick never ended'); c[p.res] = (c[p.res] || 0) + 1; } return Object.entries(c).map(([k, v]) => k + ' ' + Math.round(v / 40) + '%').join(', '); };
console.log('corner, good power:', kick(0.72, 0.5, 30)); console.log('corner, weak:', kick(0.72, 0.3, 8)); console.log('middle:', kick(0, 0.3, 30)); console.log('full power:', kick(0.72, 0.5, 47));
const keep = (f) => { let sv = 0; for (let i = 0; i < 4000; i++) { const p = new QS.Penalty({ rng, kicker: 6, keeper: 6, human: 'keep' }); for (let t = 0; t < 600 && p.phase !== 'done'; t++) { p.tick(); f(p); } ok(p.phase === 'done', 'keep never ended'); if (p.res === 'saved') sv++; } return Math.round(sv / 40) + '% saved'; };
console.log('follow the tell:', keep((p) => p.phase === 'run' && p.t === 30 && p.leap(p.tell * 0.72, 0.42))); console.log('always left:', keep((p) => p.phase === 'run' && p.t === 30 && p.leap(-0.72, 0.42))); console.log('react to the ball:', keep((p) => p.phase === 'fly' && p.t === 13 && p.leap(Math.sign(p.end.x) * 0.72, 0.42))); console.log('stand still:', keep(() => {}));
let len = 0; for (let i = 0; i < 2000; i++) { const s = new QS.Shootout(i % 2); let n = 0; while (s.winner < 0 && n++ < 200) s.add(rng() < 0.75); ok(n < 200, 'endless shootout'); len += n; } console.log('kicks per shootout', (len / 2000).toFixed(1)); console.log(bad ? bad + ' failures' : 'all checks passed'); process.exit(bad ? 1 : 0);
