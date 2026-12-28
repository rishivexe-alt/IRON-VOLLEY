// Shared constants, helpers and data. No DOM access, so matches can run headless in tests.
globalThis.QS = globalThis.QS || {};
(function (QS) {
  'use strict';
  // Pitch in world units. G* = goal: half width, height, depth. B* = penalty box: depth, half width.
  QS.F = { LEN: 1500, W: 360, MID: 180, GH: 46, GZ: 46, GD: 32, BD: 210, BW: 128, SPOT: 140 };
  QS.PHYS = { GRAV: 0.11, ROLL: 0.985, BOUNCE: 0.56 };
  QS.clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
  QS.lerp = (a, b, t) => a + (b - a) * t;
  QS.dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

  // Small seeded generator (mulberry32): the same seed replays the same match in tests.
  QS.makeRng = function (seed) {
    let a = seed >>> 0;
    const next = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    next.range = (lo, hi) => lo + (hi - lo) * next();
    next.int = (lo, hi) => Math.floor(next.range(lo, hi + 1));
    next.pick = (arr) => arr[Math.floor(next() * arr.length)];
    next.gauss = () => Math.sqrt(-2 * Math.log(1 - next())) * Math.cos(6.28318 * next());
    return next;
  };

  // Sixteen invented clubs, sharing a league world with IRON HAVOC. pat = shirt pattern, str = strength 1-10.
  const T = (id, city, name, jersey, trim, shorts, pat, str) => ({ id, city, name, jersey, trim, shorts, pat, str });
  QS.TEAMS = [
    T('HAR', 'Harbor City', 'Herons', '#0f7c86', '#f4f1e4', '#0b5560', 'sash', 5), T('RED', 'Red Mesa', 'Scorpions', '#b3261e', '#ffc53d', '#7d1712', 'plain', 6),
    T('IRO', 'Ironwood', 'Stags', '#2f6d38', '#e7c873', '#e9e2cc', 'hoops', 6), T('NOR', 'Northlight', 'Owls', '#4b3a8c', '#c9d6ff', '#2d2359', 'halves', 7),
    T('COP', 'Copper Canyon', 'Mules', '#b8622a', '#fff1d6', '#5a2f18', 'plain', 4), T('STO', 'Stormpoint', 'Gulls', '#3f6fb5', '#ffffff', '#e8eef5', 'stripes', 6),
    T('VAL', 'Vale', 'Foxes', '#e0702a', '#2a1a12', '#2a1a12', 'stripes', 5), T('GRA', 'Granite Peak', 'Yaks', '#5c6670', '#f2d35b', '#3a4148', 'hoops', 7),
    T('DEL', 'Delta', 'Snappers', '#6d9b2f', '#152a12', '#1f3d1a', 'halves', 4), T('SUN', 'Sunfield', 'Comets', '#e3b21c', '#7a1f2b', '#7a1f2b', 'sash', 6),
    T('OLD', 'Old Town', 'Crows', '#23262e', '#d04a5a', '#14161b', 'stripes', 8), T('CAP', 'Capital', 'Monarchs', '#8c1d4f', '#e8c987', '#f3ead8', 'plain', 9),
    T('PIN', 'Pine Hollow', 'Badgers', '#1f3b3a', '#f1f1ea', '#f1f1ea', 'halves', 3), T('LAG', 'Laguna', 'Rays', '#38b6c9', '#17324d', '#17324d', 'hoops', 5),
    T('EMB', 'Ember Falls', 'Phoenix', '#d6402f', '#fff3e0', '#fff3e0', 'sash', 8), T('MOO', 'Moorgate', 'Hounds', '#7a4fa0', '#f6e27a', '#3d2456', 'stripes', 3),
  ];
  QS.team = (id) => QS.TEAMS.find((t) => t.id === id) || QS.TEAMS[0];

  QS.WEATHER = {
    day: { name: 'Clear afternoon', grip: 1, roll: 0 }, dusk: { name: 'Golden hour', grip: 1, roll: 0 }, night: { name: 'Under the lights', grip: 1, roll: 0 },
    rain: { name: 'Heavy rain', grip: 0.8, roll: 0.002 }, snow: { name: 'Snowfall', grip: 0.85, roll: -0.005 },
  };
  // CPU side only: speed, tackle appetite, thinking delay, rating bonus.
  QS.DIFFS = {
    rookie: { name: 'Rookie', spd: 0.9, tackle: 0.45, think: 1.7, add: -2.2 },
    pro: { name: 'Pro', spd: 0.98, tackle: 0.8, think: 1.1, add: 0 },
    legend: { name: 'Legend', spd: 1.03, tackle: 1.15, think: 0.75, add: 1.6 },
  };
  QS.SKILLS = [['pace', 'Pace', 'Top speed and stamina'], ['shot', 'Shooting', 'Power and accuracy'], ['pass', 'Passing', 'Sharper, truer passes'], ['ctl', 'Control', 'First touch and holding off tackles'], ['def', 'Defending', 'Win more tackles'], ['gk', 'Goalkeeper', 'Reach and reflexes']];
  QS.ratings = (n) => { const r = {}; for (const [k] of QS.SKILLS) r[k] = n; return r; };
  // Outfield slots as [length, width], both 0 to 1, for a team attacking to the right.
  QS.FORMS = {
    '2-3-1': { note: 'Balanced', s: [[0.2, 0.3], [0.2, 0.7], [0.44, 0.14], [0.4, 0.5], [0.44, 0.86], [0.68, 0.5]] },
    '3-2-1': { note: 'Hard to break down', s: [[0.18, 0.2], [0.15, 0.5], [0.18, 0.8], [0.42, 0.33], [0.42, 0.67], [0.66, 0.5]] },
    '2-2-2': { note: 'Two strikers', s: [[0.19, 0.32], [0.19, 0.68], [0.42, 0.26], [0.42, 0.74], [0.67, 0.34], [0.67, 0.66]] },
  };
})(globalThis.QS);
