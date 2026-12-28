// Pooled particles, weather and the WebGL finishing pass.
(function (QS) {
  'use strict';
  const { TOP, KY, H } = QS.VIEW;
  const MAX = 1100;

  class FX {
    constructor() { this.p = []; this.free = []; for (let i = 0; i < MAX; i++) this.free.push({}); this.rings = []; this.drops = []; this.shake = 0; this.punch = 0; this.ab = 0; this.flash = 0; }
    clear() { while (this.p.length) this.free.push(this.p.pop()); this.rings.length = 0; }
    // World position: x along, y across, z up.
    add(x, y, z, vx, vy, vz, life, color, size, o) {
      const q = this.free.pop(); if (!q) return;
      q.x = x; q.y = y; q.z = z; q.vx = vx; q.vy = vy; q.vz = vz; q.life = q.max = life; q.c = color; q.s = size;
      q.g = o && o.g != null ? o.g : 0.09; q.glow = o ? o.glow || 0 : 0; q.drag = o ? o.drag || 1 : 1; q.fade = o ? !!o.fade : false; q.flut = o ? o.flut || 0 : 0; q.soft = o ? o.soft || 0 : 0; this.p.push(q);
    }
    burst(n, x, y, z, sp, colors, life, size, o) { const R = Math.random; for (let i = 0; i < n; i++) { const a = R() * 6.28, v = sp * (0.3 + R() * 0.8); this.add(x, y, z, Math.cos(a) * v, Math.sin(a) * v * 0.7, R() * sp * 0.9 + 0.3, life * (0.5 + R() * 0.7), colors[R() * colors.length | 0], size * (R() < 0.4 ? 1.6 : 1), o); } }
    turf(x, y, n, wx) { const c = wx === 'snow' ? ['#ffffff', '#dfe9ee', '#b9cbd2'] : wx === 'rain' ? ['#8fb4c4', '#5d8a6a', '#5a4228'] : ['#5fa84b', '#3c7a35', '#7a5a30', '#94c76a']; this.burst(n, x, y, 1, 1.5, c, 34, 1.3); }
    // Flares let off in the stand and drifting over the pitch.
    smoke(x, col, n) { const R = Math.random; for (let i = 0; i < n; i++) this.add(x + (R() - 0.5) * 16, 6, 24 + R() * 14, (R() - 0.35) * 0.5, 0.02, 0.18 + R() * 0.34, 110 + R() * 90, R() < 0.25 ? '#ffffff' : col, 5 + R() * 5, { g: -0.0006, soft: 0.17, drag: 0.996 }); }
    ring(x, y, color, r) { this.rings.push({ x, y, c: color, r: r || 26, t: 0 }); }
    confetti(x, W, cols) { const R = Math.random; for (let i = 0; i < 170; i++) this.add(x + (R() - 0.3) * W, R() * 350, 170 + R() * 130, (R() - 0.5) * 0.8, (R() - 0.5) * 0.4, -0.3 - R() * 0.5, 190 + R() * 130, cols[R() * cols.length | 0], 2, { g: 0.002, flut: 0.6 + R() }); }
    firework(x, cols) { const R = Math.random, z = 175 + R() * 40, c = cols[R() * cols.length | 0]; for (let i = 0; i < 54; i++) { const a = i / 54 * 6.283, v = 1.1 + R() * 1.1; this.add(x, 60, z, Math.cos(a) * v, 0, Math.sin(a) * v, 44 + R() * 26, R() < 0.2 ? '#ffffff' : c, 1.6, { g: 0.018, glow: 1, drag: 0.968, fade: true }); } }

    step(wx, W, wind) {
      const P = this.p;
      for (let i = P.length - 1; i >= 0; i--) {
        const q = P[i];
        q.x += q.vx + (q.flut ? Math.sin(q.life * 0.09 * q.flut) * 0.5 : 0); q.y += q.vy; q.z += q.vz; q.vz -= q.g; q.vx *= q.drag; q.vy *= q.drag; if (q.drag < 1) q.vz *= q.drag;
        if (q.z < 0) { q.z = 0; q.vz = q.flut ? 0 : -q.vz * 0.3; q.vx *= 0.5; q.vy *= 0.5; }
        if (--q.life <= 0) { P[i] = P[P.length - 1]; P.pop(); this.free.push(q); }
      }
      for (let i = this.rings.length - 1; i >= 0; i--) if ((this.rings[i].t += 0.055) >= 1) this.rings.splice(i, 1);
      this.shake *= 0.88; this.punch *= 0.9; this.ab *= 0.88; this.flash *= 0.86;
      const want = wx === 'rain' ? 190 : wx === 'snow' ? 150 : 0, D = this.drops, R = Math.random;
      while (D.length < want) D.push({ x: R() * W, y: R() * H, s: 0.5 + R() });
      if (D.length > want) D.length = want;
      for (const d of D) {
        if (wx === 'rain') { d.y += 9 * d.s + 3; d.x -= 1.6 * d.s; } else { d.y += 0.7 * d.s + 0.2; d.x += Math.sin(d.y * 0.03 + d.s * 9) * 0.4 - wind * 0.12; }
        if (d.y > H) { d.y = -6; d.x = R() * (W + 60); } if (d.x < -4) d.x += W + 4; if (d.x > W + 60) d.x -= W;
      }
    }
    drawRings(g, e, cam) { for (const r of this.rings) { const k = 1 - (1 - r.t) * (1 - r.t), rr = r.r * k; for (const c of [g, e]) { c.globalAlpha = (1 - r.t) * (c === e ? 0.35 : 0.9); c.strokeStyle = r.c; c.lineWidth = 2; c.beginPath(); c.ellipse(r.x - cam, TOP + r.y * KY, rr, rr * 0.5, 0, 0, 7); c.stroke(); c.globalAlpha = 1; } } }
    draw(g, e, cam, W) {
      for (const q of this.p) {
        const x = q.x - cam, y = TOP + q.y * KY - q.z; if (x < -4 || x > W + 4) continue;
        const k = q.life / q.max, s = Math.max(1, Math.round(q.s * (q.fade ? 0.5 + k * 0.5 : 1)));
        g.globalAlpha = q.soft ? q.soft * Math.min(1, k * 2, (1 - k) * 6) : Math.min(1, k * 2.4); g.fillStyle = q.c;
        g.fillRect(x | 0, y | 0, q.flut && (q.life / 6 | 0) % 2 ? 1 : s, s);
        if (q.glow) { e.globalAlpha = k * q.glow; e.fillStyle = q.c; e.fillRect(x - 2, y - 2, s + 4, s + 4); }
      }
      g.globalAlpha = e.globalAlpha = 1;
    }
    weather(g, wx) {
      if (wx === 'rain') { g.fillStyle = 'rgba(200,225,238,.34)'; for (const d of this.drops) { const l = 5 + d.s * 6; g.fillRect(d.x | 0, d.y | 0, 1, l); if (d.s > 1.2 && d.y > 130) g.fillRect((d.x | 0) - 1, (d.y | 0) + l, 3, 1); } }
      else if (wx === 'snow') { g.fillStyle = '#fff'; for (const d of this.drops) { g.globalAlpha = 0.4 + d.s * 0.35; const s = d.s > 1.15 ? 2 : 1; g.fillRect(d.x | 0, d.y | 0, s, s); } g.globalAlpha = 1; }
    }
  }
  QS.FX = FX;

  // ----- finishing pass: sharp upscale, bloom, colour grade, vignette, optional scanlines -----------
  const VS = 'attribute vec2 p;varying vec2 v;void main(){v=p*.5+.5;gl_Position=vec4(p,0.,1.);}';
  const BLUR = 'precision mediump float;varying vec2 v;uniform sampler2D t;uniform vec2 d;void main(){vec3 c=texture2D(t,v).rgb*.227;c+=(texture2D(t,v+d*1.38).rgb+texture2D(t,v-d*1.38).rgb)*.316;c+=(texture2D(t,v+d*3.23).rgb+texture2D(t,v-d*3.23).rgb)*.07;gl_FragColor=vec4(c,1.);}';
  const MAIN = `precision highp float;varying vec2 v;uniform sampler2D s,b1,b2;uniform vec2 res,outp,zc,shift;uniform float zoom,ab,scan,time,flash,sat,con,glow,vig;uniform vec3 tint,lift;
  vec2 sharp(vec2 uv){vec2 p=uv*res,i=floor(p),f=p-i;vec2 k=max(outp/res*zoom,vec2(1.));vec2 r=.5-.5/k,c=f-.5;f=(c-clamp(c,-r,r))*k+.5;return(i+f)/res;}
  void main(){vec2 uv=(v-zc)/zoom+zc+shift/res;vec2 q=v-.5;vec3 c;
  if(ab>.02){vec2 o=q*ab*.012;c=vec3(texture2D(s,sharp(uv+o)).r,texture2D(s,sharp(uv)).g,texture2D(s,sharp(uv-o)).b);}else c=texture2D(s,sharp(uv)).rgb;
  c+=(texture2D(b1,uv).rgb*.55+texture2D(b2,uv).rgb*.9)*glow;
  c=c*tint+lift;float l=dot(c,vec3(.3,.59,.11));c=mix(vec3(l),c,sat);c=(c-.5)*con+.5;
  c*=1.-vig*smoothstep(.35,.95,length(q*vec2(1.05,1.2)));
  if(scan>0.){c*=1.-scan*.22*(.5+.5*cos(v.y*res.y*6.2832));c*=1.+scan*.06;}
  c+=flash;gl_FragColor=vec4(c,1.);}`;

  class Post {
    constructor(canvas) {
      this.cv = canvas; this.lost = false; this.init();
      canvas.addEventListener('webglcontextlost', (ev) => { ev.preventDefault(); this.lost = true; });
      canvas.addEventListener('webglcontextrestored', () => { this.lost = false; this.init(); });
    }
    init() {
      const o = { alpha: false, antialias: false, depth: false, powerPreference: 'high-performance' };
      const gl = this.gl = this.gl || this.cv.getContext('webgl', o);
      if (!gl) { this.c2d = this.cv.getContext('2d'); return; }
      const sh = (t, src) => { const s = gl.createShader(t); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(s)); return s; };
      const prog = (fs) => { const p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs)); gl.bindAttribLocation(p, 0, 'p'); gl.linkProgram(p); const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(p, i).name; u[a] = gl.getUniformLocation(p, a); } return { p, u }; };
      this.blur = prog(BLUR); this.main = prog(MAIN);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
      const tex = () => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); return t; };
      this.ts = tex(); this.te = tex();
      const fbo = (w, h) => { const t = tex(); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); return { t, f, w, h }; };
      this.a = fbo(256, 144); this.b = fbo(256, 144); this.c = fbo(96, 54); this.d = fbo(96, 54);
    }
    pass(src, dst, dx, dy) { const gl = this.gl, B = this.blur; gl.bindFramebuffer(gl.FRAMEBUFFER, dst.f); gl.viewport(0, 0, dst.w, dst.h); gl.useProgram(B.p); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, src); gl.uniform1i(B.u.t, 0); gl.uniform2f(B.u.d, dx / dst.w, dy / dst.h); gl.drawArrays(gl.TRIANGLES, 0, 3); }
    render(scene, light, o) {
      const gl = this.gl, cv = this.cv;
      if (!gl) { const c = this.c2d; c.imageSmoothingEnabled = false; const w = scene.width / o.zoom, h = scene.height / o.zoom, x = (scene.width - w) * o.zc[0], y = (scene.height - h) * (1 - o.zc[1]); c.drawImage(scene, x, y, w, h, 0, 0, cv.width, cv.height); return; }
      if (this.lost) return;
      const up = (t, c) => { gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c); };
      gl.activeTexture(gl.TEXTURE0); up(this.ts, scene);
      if (o.bloom) { up(this.te, light); this.pass(this.te, this.a, 1, 0); this.pass(this.a.t, this.b, 0, 1); this.pass(this.b.t, this.c, 1.5, 0); this.pass(this.c.t, this.d, 0, 1.5); }
      const M = this.main, u = M.u, L = o.look;
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, cv.width, cv.height); gl.useProgram(M.p);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.ts); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.b.t); gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, this.d.t);
      gl.uniform1i(u.s, 0); gl.uniform1i(u.b1, 1); gl.uniform1i(u.b2, 2);
      gl.uniform2f(u.res, scene.width, scene.height); gl.uniform2f(u.outp, cv.width, cv.height); gl.uniform2f(u.zc, o.zc[0], o.zc[1]); gl.uniform2f(u.shift, o.shift[0], o.shift[1]);
      gl.uniform1f(u.zoom, o.zoom); gl.uniform1f(u.ab, o.ab); gl.uniform1f(u.scan, o.scan); gl.uniform1f(u.flash, o.flash); gl.uniform1f(u.sat, L.sat); gl.uniform1f(u.con, L.con); gl.uniform1f(u.glow, o.bloom ? L.glow : 0); gl.uniform1f(u.vig, 0.5);
      gl.uniform3fv(u.tint, L.tint); gl.uniform3fv(u.lift, L.lift);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
  }
  QS.Post = Post;
})(globalThis.QS);
