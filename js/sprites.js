// Procedural pixel-art footballers. Each pose is a small jointed skeleton drawn into a pixel buffer,
// shaded, outlined and packed into one atlas per kit, skin tone and hairstyle. No image files.
(function (QS) {
  'use strict';
  const S = 44, OX = 22, OY = 38, PI = Math.PI, SHIRT = 0x1000000;
  const hex = (h) => parseInt(h.slice(1), 16);
  const shade = (c, k) => { const f = (v) => Math.max(0, Math.min(255, Math.round(k < 1 ? v * k : v + (255 - v) * (k - 1)))); return (f(c >> 16 & 255) << 16) | (f(c >> 8 & 255) << 8) | f(c & 255); };
  QS.shade = (h, k) => '#' + shade(hex(h), k).toString(16).padStart(6, '0');
  const SKIN = [0xf0c39a, 0xc98d5e, 0x8d5a3a, 0x5b3826], HAIR = [0x2a1c16, 0x17131a, 0x7a4a22, 0xd9a94a, 0x9c3d1e];

  // Pose: near/far leg [thigh, knee flex], near/far arm [upper, elbow bend], lean, rot, hip height.
  const leg = (s, c, k) => [0.92 * k * s + 0.1, 0.22 + 1.4 * k * Math.max(0, c)];
  const runPose = (t, lean, k, arm) => { const a = t * 2 * PI, s = Math.sin(a), c = Math.cos(a); return { n: leg(s, c, k), f: leg(-s, -c, k), na: arm || [-1.05 * k * s, 1.3], fa: arm ? [arm[0] + 0.2, arm[1]] : [1.05 * k * s, 1.3], lean, hip: 11.6 + Math.abs(c) * 1.5 * k }; };
  const mix = (a, b, t) => a + (b - a) * t;
  const ANIMS = {
    idle: [4, (t) => ({ n: [0.14, 0.18], f: [-0.14, 0.16], na: [0.1, 0.4], fa: [-0.1, 0.4], lean: 0.04, hip: 11.6 + Math.sin(t * 2 * PI) * 0.45 })],
    ready: [4, (t) => ({ n: [0.42, 0.7], f: [-0.4, 0.62], na: [0.85, 0.8], fa: [-0.55, -0.7], lean: 0.24, hip: 10.2 + Math.sin(t * 2 * PI) * 0.7 })],
    run: [8, (t) => runPose(t, 0.17, 0.84)],
    sprint: [8, (t) => runPose(t, 0.38, 1.15)],
    hold: [8, (t) => runPose(t, 0.06, 0.45, [0.75, 1.3])],
    kick: [6, (t) => { const k = t < 0.3 ? t / 0.3 : 1, w = t < 0.3 ? 0 : (t - 0.3) / 0.7; return { n: t < 0.3 ? [mix(-0.3, -0.95, k), 1.1] : [mix(-0.4, 1.45, Math.min(1, w * 1.8)) - Math.max(0, w - 0.6) * 1.6, mix(0.7, 0.05, w)], f: [0.1, 0.3], na: [-0.9 + w, 0.5], fa: [1.2 - w * 1.4, 0.4], lean: t < 0.3 ? 0.1 : -0.12, hip: 11 }; }],
    volley: [7, (t) => { const w = Math.min(1, t * 1.9), o = Math.max(0, t - 0.6) * 2; return { n: [mix(-0.8, 2.0, w) - o * 1.2, mix(1.2, 0, w) + o * 0.6], f: [-0.28, 0.4], na: [-1.7, 0.3], fa: [1.7, 0.4], lean: mix(0, -0.75, w) + o * 0.6, hip: 11.4 }; }],
    head: [6, (t) => ({ n: [-0.3, 1.0], f: [-0.55, 0.9], na: [-0.9, 0.7], fa: [0.9, 0.7], lean: mix(-0.35, 0.5, Math.min(1, t * 2)), hip: 12 })],
    tackle: [4, (t) => ({ n: [mix(0.3, 1.15, Math.min(1, t * 2)), 0.1], f: [-0.4, 1.0], na: [-0.8, 0.5], fa: [0.9, 0.4], lean: -0.05, hip: 9.4 })],
    slide: [3, (t) => ({ n: [mix(0.9, 1.5, t), 0.05], f: [mix(0.5, 1.0, t), 1.3], na: [-1.3, 0.2], fa: [-0.6, 0.3], lean: mix(-0.3, -1.05, t), hip: mix(7, 3.2, t) })],
    fall: [5, (t) => ({ n: [0.4 + t * 0.4, 0.7], f: [0.1, 0.5 + t * 0.4], na: [1.8, 0.7], fa: [2.2, 0.3], lean: 0.1, rot: 1.5 * Math.min(1, t * 1.25), hip: 11 - 8 * Math.min(1, t * 1.25) })],
    save: [3, (t) => ({ n: [-0.2, 0.4], f: [-0.5, 0.7], na: [2.8, 0.1], fa: [2.55, 0.15], lean: 0.1, rot: 0.35 + t * 1.05, hip: 10 - t * 3 })],
    throw: [6, (t) => ({ n: [0.35, 0.2], f: [-0.4, 0.4], na: [mix(3.5, 1.1, Math.min(1, t * 1.6)), 0.3], fa: [mix(3.6, 1.3, Math.min(1, t * 1.6)), 0.3], lean: mix(-0.2, 0.35, t), hip: 11.2 })],
    throwin: [2, (t) => ({ n: [0.3, 0.2], f: [-0.3, 0.3], na: [3.45 + t * 0.1, 0.55], fa: [3.55 + t * 0.1, 0.55], lean: -0.16 - t * 0.04, hip: 11.4 })],
    cele: [6, (t) => { const s = Math.sin(t * 2 * PI); return { n: [0.15 + s * 0.3, 0.4 + Math.max(0, s) * 0.9], f: [-0.15 + s * 0.3, 0.4 + Math.max(0, -s) * 0.9], na: [2.7 + s * 0.25, 0.25], fa: [-2.7 + s * 0.25, -0.25], lean: 0, hip: 12.6 + Math.abs(s) * 2.8 }; }],
    knees: [2, (t) => ({ n: [0.5, 2.0], f: [0.2, 1.8], na: [2.5 + t * 0.2, 0.2], fa: [-2.4, -0.2], lean: -0.3 - t * 0.08, hip: 6 })],
    spin: [6, (t) => ({ n: [0.35, 0.6], f: [-0.4, 0.7], na: [1.1, 0.5], fa: [-1.1, 0.5], lean: 0.1, hip: 10.8, tw: Math.cos(t * 2 * PI) })],
    stagger: [2, (t) => ({ n: [0.4, 0.5], f: [-0.5, 0.6], na: [-0.9, 0.5], fa: [1.0 + t * 0.3, 0.4], lean: -0.36, hip: 10.4 })],
    ref: [1, () => ({ n: [0.1, 0.1], f: [-0.14, 0.12], na: [3.0, 0.05], fa: [-0.1, 0.4], lean: 0, hip: 11.6 })],
    // Seen from the penalty spot: the keeper faces us, the taker has his back to us.
    kstand: [4, (t) => { const s = Math.sin(t * 2 * PI) * 0.7; return { n: [0.34, -0.25], f: [-0.34, 0.25], na: [1.25, 0.5], fa: [-1.25, -0.5], lean: 0, hip: 10.6 + s, view: 1 }; }],
    kleap: [4, (t) => ({ n: [mix(0.4, 0.15, t), -0.4], f: [mix(-0.6, -0.5, t), 0.7], na: [mix(1.8, 2.9, t), 0.1], fa: [mix(-1.6, -3.3, t), 0], lean: 0, rot: mix(0.2, 1.25, t), hip: 11, view: 1 })],
    bidle: [4, (t) => ({ n: [0.2, -0.1], f: [-0.2, 0.1], na: [0.5, -0.9], fa: [-0.5, 0.9], lean: 0, hip: 11.4 + Math.sin(t * 2 * PI) * 0.4, view: 2 })],
    brun: [8, (t) => { const s = Math.sin(t * 2 * PI), c = Math.cos(t * 2 * PI); return { n: [0.12, 0.1 + Math.max(0, c) * 0.3], f: [-0.12, -0.1 - Math.max(0, -c) * 0.3], na: [0.55 + s * 0.25, -0.9], fa: [-0.55 + s * 0.25, 0.9], lean: s * 0.05, hip: 11 + Math.abs(c) * 1.8, view: 2, lift: [Math.max(0, c) * 4, Math.max(0, -c) * 4] }; }],
    bkick: [5, (t) => ({ n: [mix(0.9, -0.55, Math.min(1, t * 1.8)), mix(0.8, 0, t)], f: [-0.12, 0.1], na: [1.3, 0.2], fa: [-1.5, -0.2], lean: mix(-0.1, 0.18, t), hip: 11, view: 2 })],
  };
  QS.LOOPED = { idle: 1, ready: 1, run: 1, sprint: 1, hold: 1, throwin: 1, cele: 1, knees: 1, spin: 1, stagger: 1, kstand: 1, bidle: 1, brun: 1 };
  QS.ANIM_LIST = Object.keys(ANIMS);

  class Raster {
    constructor() { this.b = new Int32Array(S * S); }
    clear() { this.b.fill(-1); }
    px(x, y, c) { x = Math.round(x); y = Math.round(y); if (x >= 0 && y >= 0 && x < S && y < S) this.b[y * S + x] = c; }
    box(x, y, w, c) { const o = (w - 1) / 2; for (let j = 0; j < w; j++) for (let i = 0; i < w; i++) this.px(x - o + i, y - o + j, c); }
    line(a, b, w, c) { const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) * 1.5)); for (let i = 0; i <= n; i++) this.box(a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n, w, c); }
    disc(x, y, r, c) { for (let j = -Math.ceil(r); j <= r; j++) for (let i = -Math.ceil(r); i <= r; i++) if (i * i + j * j <= r * r + 0.6) this.px(x + i, y + j, c); }
  }

  function drawPose(R, P, kit, skin, hair) {
    const hipY = OY - P.hip, hip = [OX - P.lean * 2.2, hipY], rot = P.rot || 0, tw = P.tw == null ? 1 : P.tw, view = P.view || 0, cr = Math.cos(rot), sr = Math.sin(rot);
    const T = (p) => { const x = p[0] - hip[0], y = p[1] - hip[1]; return [hip[0] + x * cr - y * sr, Math.min(hip[1] + x * sr + y * cr, OY - 0.5)]; };
    const go = (p, a, l) => [p[0] + Math.sin(a) * l, p[1] + Math.cos(a) * l], neck = [hip[0] + Math.sin(P.lean) * 8.6, hip[1] - Math.cos(P.lean) * 8.6], sh = [neck[0], neck[1] + 1.4], dir = tw < -0.3 ? -1 : 1;
    const drawLeg = (r, spec, k, lift) => {
      const kn = go(r, spec[0], 5.6), ft = go(kn, spec[0] - spec[1], 5.8 - (lift || 0)), a = T(r), m = T(kn), e = T(ft), th = T(go(r, spec[0], 4)), mid = [m[0] + (e[0] - m[0]) * 0.35, m[1] + (e[1] - m[1]) * 0.35];
      R.line(a, m, 2, shade(skin, k)); R.line(a, th, 4, shade(kit.shorts, k)); R.line(mid, e, 2, shade(kit.sock, k)); R.px(mid[0], mid[1], shade(kit.trim, k));
      const f = view ? T([ft[0], ft[1] + 1]) : T(go(ft, spec[0] - spec[1] + PI / 2, 2.2)); R.line(e, f, 2, k < 1 ? 0x15161a : kit.boot);
    };
    const drawArm = (root, spec, k) => { const el = go(root, spec[0], 4.2), h = go(el, spec[0] + spec[1], 4.4), a = T(root), m = T(el), e = T(h); R.line(a, m, 2, shade(skin, k)); R.line(a, [a[0] + (m[0] - a[0]) * 0.72, a[1] + (m[1] - a[1]) * 0.72], 3, shade(kit.jersey, k)); R.line(m, e, 2, shade(skin, k)); R.box(e[0], e[1], kit.glove ? 3 : 2, kit.glove ? kit.glove : shade(skin, k)); return e; };
    const wide = view ? 2.6 : 0, shN = [sh[0] + wide, sh[1] + (view ? 0.6 : 0)], shF = [sh[0] - wide, sh[1] + (view ? 0.6 : 0)];
    const farHand = drawArm(shF, P.fa, view ? 1 : 0.64), L = P.lift || [0, 0], hw = view ? 1.8 : 0.6;
    drawLeg([hip[0] - hw, hip[1]], P.f, view ? 1 : 0.68, L[1]); drawLeg([hip[0] + hw, hip[1]], P.n, 1, L[0]);
    const w = Math.max(3, Math.round((view ? 7 : 5) * (0.62 + 0.38 * Math.abs(tw)))), J = kit.jersey | SHIRT;
    R.line(T([hip[0], hip[1] - 1.4]), T([neck[0], neck[1] + 1]), w, J); R.line(T([neck[0] - w / 2, neck[1] + 1.6]), T([neck[0] + w / 2 - 0.5, neck[1] + 1.6]), 2, J);
    R.line(T([hip[0] - w / 2 + 0.6, hip[1] + 0.4]), T([hip[0] + w / 2 - 0.6, hip[1] + 0.4]), 2, kit.shorts);
    // Shirt pattern, worked out in the body's own frame so it follows leans and falls.
    const c0 = T([(hip[0] + neck[0]) / 2, (hip[1] + neck[1]) / 2]), ta = rot + P.lean, ca = Math.cos(ta), sa = Math.sin(ta);
    for (let i = 0; i < R.b.length; i++) if (R.b[i] >= SHIRT) {
      const x = i % S - c0[0], y = Math.floor(i / S) - c0[1], u = x * ca + y * sa, v = -x * sa + y * ca; let on = false;
      if (kit.pat === 'stripes') on = Math.abs(Math.round(u)) % 2 === 1; else if (kit.pat === 'hoops') on = (Math.floor((v + 20) / 2) & 1) === 1; else if (kit.pat === 'halves') on = u > 0.3; else if (kit.pat === 'sash') on = Math.abs(u - v * 0.75) < 1.25;
      R.b[i] = on ? kit.trim : kit.jersey;
    }
    const chest = T([neck[0] + 0.5, neck[1] + 4.6]), h = T([neck[0] + 0.8 * (view ? 0 : dir), neck[1] - 3.4]);
    R.line(T(neck), h, 2, shade(skin, 0.8)); R.disc(h[0], h[1], 2.9, skin);
    const hp = (x, y, c) => { x *= dir; R.px(h[0] + x * cr - y * sr, h[1] + x * sr + y * cr, c); }, H = HAIR[hair % 5], HL = shade(H, 1.25);
    if (view === 2) { for (let y = -4; y <= 2; y++) for (let x = -3; x <= 3; x++) if (x * x + y * y < 14) hp(x, y, hair === 4 && y > 0 ? skin : H); } else if (hair !== 4 || view) {
      for (let x = -3; x <= 3; x++) hp(x, -3, H); for (let x = -2; x <= 2; x++) hp(x, -4, HL); hp(-3, -2, H); hp(-3, -1, H); if (view) { hp(3, -2, H); } else { hp(-2, -2, H); hp(-3, 0, H); }
      if (hair === 1) { for (let x = -3; x <= 3; x++) hp(x, -5, H); hp(-4, -3, H); hp(-4, -2, H); hp(-4, -4, H); hp(4, -4, H); hp(4, -3, H); } else if (hair === 2) { hp(-4, 0, H); hp(-4, 1, H); hp(-3, 1, H); hp(-4, 2, H); } else if (hair === 3 && !view) { hp(-4, -1, H); hp(-5, 0, H); hp(-5, 1, HL); }
    } else { for (let x = -2; x <= 2; x++) hp(x, -3, shade(skin, 1.2)); }
    if (view === 1) { hp(-1, 0, 0x20161a); hp(1, 0, 0x20161a); } else if (!view && tw > -0.3) { hp(2, 0, 0x20161a); hp(3, 1, shade(skin, 0.85)); }
    const hand = drawArm(shN, P.na, 1);
    return { hand, farHand, chest, rot };
  }

  // Light from above: brighten pixels under open air, darken undersides, then outline everything.
  function finish(R, out) {
    const b = R.b, at = (x, y) => (x < 0 || y < 0 || x >= S || y >= S ? -1 : b[y * S + x]);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      let c = at(x, y), k = (y * S + x) * 4;
      if (c >= 0) {
        if (at(x, y - 1) < 0) c = shade(c, 1.22); else if (at(x, y + 1) < 0 || at(x - 1, y) < 0) c = shade(c, 0.8);
        out[k] = c >> 16; out[k + 1] = c >> 8 & 255; out[k + 2] = c & 255; out[k + 3] = 255;
      } else if (at(x - 1, y) >= 0 || at(x + 1, y) >= 0 || at(x, y - 1) >= 0 || at(x, y + 1) >= 0) { out[k] = 18; out[k + 1] = 14; out[k + 2] = 20; out[k + 3] = 235; }
    }
  }

  const cache = new Map();
  let total = 0; const start = {}; for (const a in ANIMS) { start[a] = total; total += ANIMS[a][0]; }
  const COLS = 13;
  QS.kitFor = function (team, light) {
    const w = '#f1eee2', jersey = light ? w : team.jersey;
    return { key: team.id + (light ? 'w' : ''), jersey: hex(jersey), trim: hex(light ? team.jersey : team.trim), shorts: hex(light ? team.jersey : team.shorts), sock: hex(jersey), pat: light ? 'plain' : team.pat, boot: 0x2a2c33, num: light ? team.jersey : team.pat === 'stripes' || team.pat === 'halves' ? '#ffffff' : team.trim, hex: jersey, hex2: light ? team.jersey : team.trim };
  };
  QS.keeperKit = (side) => ({ key: 'GK' + side, jersey: side ? 0xe85fa0 : 0xc6e23a, trim: 0x1b1f28, shorts: 0x1b1f28, sock: side ? 0xe85fa0 : 0xc6e23a, pat: 'plain', boot: 0x2a2c33, glove: 0xf6f3ea, num: '#1b1f28', hex: side ? '#e85fa0' : '#c6e23a' });
  QS.REF = { key: 'REF', jersey: 0x17171d, trim: 0xffd23f, shorts: 0x17171d, sock: 0x17171d, pat: 'plain', boot: 0x0c0c10, num: '', hex: '#17171d' };
  QS.colorGap = (a, b) => { const x = hex(a), y = hex(b); return Math.hypot((x >> 16) - (y >> 16), (x >> 8 & 255) - (y >> 8 & 255), (x & 255) - (y & 255)); };

  function atlas(kit, skinIx, hair) {
    const key = kit.key + skinIx + '-' + hair; let A = cache.get(key); if (A) return A; if (cache.size > 70) cache.clear();   // many games in one sitting: drop old kits
    const cv = document.createElement('canvas'), rows = Math.ceil(total / COLS); cv.width = COLS * S * 2; cv.height = rows * S;
    const g = cv.getContext('2d', { willReadFrequently: true }), R = new Raster(), meta = [], full = g.createImageData(cv.width, cv.height), one = { data: new Uint8ClampedArray(S * S * 4) };
    for (const a in ANIMS) for (let i = 0; i < ANIMS[a][0]; i++) {
      const n = start[a] + i, len = ANIMS[a][0]; R.clear(); one.data.fill(0); meta[n] = drawPose(R, ANIMS[a][1](QS.LOOPED[a] ? i / len : len > 1 ? i / (len - 1) : 0), kit, SKIN[skinIx], hair); finish(R, one.data);
      const ox = (n % COLS) * S, oy = Math.floor(n / COLS) * S;
      for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const k = (y * S + x) * 4; if (!one.data[k + 3]) continue; for (const X of [ox + x, COLS * S + ox + S - 1 - x]) { const q = ((oy + y) * cv.width + X) * 4; full.data[q] = one.data[k]; full.data[q + 1] = one.data[k + 1]; full.data[q + 2] = one.data[k + 2]; full.data[q + 3] = one.data[k + 3]; } }
    }
    g.putImageData(full, 0, 0); A = { cv, meta }; cache.set(key, A); return A;
  }
  QS.warm = (kit, p) => atlas(kit, p.skin, p.hair);
  // Returns what to blit: source rectangle plus hand and chest positions.
  QS.frame = function (kit, skin, hair, anim, ph, face) {
    const name = ANIMS[anim] ? anim : 'idle', n = ANIMS[name][0], i = QS.LOOPED[name] ? Math.floor(Math.max(0, ph)) % n : Math.min(Math.floor(Math.max(0, ph)), n - 1), A = atlas(kit, skin, hair), k = start[name] + i, m = A.meta[k], f = face < 0 ? -1 : 1;
    return { cv: A.cv, sx: (k % COLS) * S + (f < 0 ? COLS * S : 0), sy: Math.floor(k / COLS) * S, hx: (m.hand[0] - OX) * f, hy: m.hand[1] - OY, cx: (m.chest[0] - OX) * f, cy: m.chest[1] - OY, flat: Math.abs(m.rot) > 0.5 };
  };
  QS.SPR = { S, OX, OY };

  // ----- 5x7 bitmap font, used on the field, the ribbon boards and the jersey numbers ----------
  const GLYPHS = { ' ': '0000000000', '!': '00005F0000', '&': '3649562050', "'": '0008070300', '+': '08083E0808', '-': '0808080808', '.': '0060600000', '/': '2010080402', ':': '0000140000',
    0: '3E5149453E', 1: '00427F4000', 2: '7249494946', 3: '2141494D33', 4: '1814127F10', 5: '2745454539', 6: '3C4A494931', 7: '4121110907', 8: '3649494936', 9: '464949291E',
    A: '7C1211127C', B: '7F49494936', C: '3E41414122', D: '7F4141413E', E: '7F49494941', F: '7F09090901', G: '3E41415173', H: '7F0808087F', I: '00417F4100', J: '2040413F01', K: '7F08142241', L: '7F40404040', M: '7F021C027F', N: '7F0408107F', O: '3E4141413E', P: '7F09090906', Q: '3E4151215E', R: '7F09192946', S: '2649494932', T: '03017F0103', U: '3F4040403F', V: '1F2040201F', W: '3F4038403F', X: '6314081463', Y: '0304780403', Z: '6159494D43' };
  QS.textWidth = (s, k) => s.length * 7 * (k || 1) - (k || 1);
  QS.pixText = function (g, s, x, y, color, k, sy) {          // bold: each column doubled
    k = k || 1; sy = sy || k; g.fillStyle = color; s = String(s).toUpperCase();
    for (let i = 0; i < s.length; i++) {
      const h = GLYPHS[s[i]] || GLYPHS[' '];
      let prev = 0;
      for (let c = 0; c <= 5; c++) {
        const v = c < 5 ? parseInt(h.substr(c * 2, 2), 16) : 0, m = v | prev; prev = v;
        for (let r = 0; r < 7; r++) if (m >> r & 1) g.fillRect(x + (i * 7 + c) * k, y + r * sy, k, sy);
      }
    }
  };
  const TINYROWS = { 1: [2, 6, 2, 2, 7], 2: [7, 1, 7, 4, 7], 3: [7, 1, 3, 1, 7], 4: [5, 5, 7, 1, 1], 5: [7, 4, 7, 1, 7], 6: [7, 4, 7, 5, 7], 7: [7, 1, 1, 2, 2], 8: [7, 5, 7, 5, 7], 9: [7, 5, 7, 1, 7] };
  QS.tinyDigit = function (g, n, x, y, color) {
    const r = TINYROWS[n]; if (!r) return; g.fillStyle = color;
    for (let j = 0; j < 5; j++) for (let i = 0; i < 3; i++) if (r[j] >> (2 - i) & 1) g.fillRect(x + i, y + j, 1, 1);
  };
})(globalThis.QS);
