// Keyboard, mouse, touch and gamepad, turned into one small set of intentions.
(function (QS) {
  'use strict';
  const MOVE = { KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right' };
  const DOWN = { Space: 'pass', KeyJ: 'pass', KeyK: 'shoot', KeyL: 'lob', KeyX: 'skill', KeyE: 'switch', KeyQ: 'switch' };

  class Input {
    // cb: { action(name, on, value), active(), pointer(kind, x, y, touch, ms) }
    constructor(stage, stickEl, pads, cb) {
      this.cb = cb; this.held = { up: 0, down: 0, left: 0, right: 0 }; this.shift = false; this.stick = null; this.ptr = null; this.pad = { b: [] }; this.sx = this.sy = 0; this.stickEl = stickEl; this.btn = new Map();
      addEventListener('keydown', (e) => this.key(e, true)); addEventListener('keyup', (e) => this.key(e, false));
      const lose = () => { this.release(); cb.action('blur', true); }; addEventListener('blur', lose); document.addEventListener('visibilitychange', () => { if (document.hidden) lose(); });
      stage.addEventListener('pointerdown', (e) => this.down(e)); stage.addEventListener('pointermove', (e) => this.move(e)); for (const t of ['pointerup', 'pointercancel']) stage.addEventListener(t, (e) => this.up(e, t === 'pointercancel'));
      stage.addEventListener('contextmenu', (e) => e.preventDefault());
      pads.addEventListener('pointerdown', (e) => { const b = e.target.closest('[data-pad]'); if (!b) return; e.preventDefault(); e.stopPropagation(); try { b.setPointerCapture(e.pointerId); } catch (_) { /* synthetic pointers */ } this.touch = true; b.classList.add('on'); this.btn.set(e.pointerId, b); if (cb.active()) cb.action(b.dataset.pad, true); });
      for (const t of ['pointerup', 'pointercancel']) pads.addEventListener(t, (e) => { const b = this.btn.get(e.pointerId); if (!b) return; e.stopPropagation(); this.btn.delete(e.pointerId); b.classList.remove('on'); cb.action(b.dataset.pad, false); });
      addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') { this.touch = true; document.body.classList.add('touch'); } }, true);
    }
    release() { for (const k in this.held) this.held[k] = 0; this.shift = false; this.sx = this.sy = 0; this.stick = null; this.stickEl.hidden = true; this.ptr = null; for (const b of this.btn.values()) b.classList.remove('on'); this.btn.clear(); this.cb.action('cancel', true); }
    key(e, on) {
      if (e.ctrlKey || e.metaKey || e.altKey) return; if (e.key === 'Shift') { this.shift = on; return; }
      const live = this.cb.active(), m = MOVE[e.code];
      if (m) { if (live) e.preventDefault(); this.held[m] = on ? 1 : 0; if (on && !e.repeat && live) this.cb.action('tap', true, m); return; }
      const a = DOWN[e.code]; if (a && live) { e.preventDefault(); if (!e.repeat) this.cb.action(a, on); return; } if (a && !on) { this.cb.action(a, false); return; }
      if (!on || e.repeat) return; if (e.code === 'Escape' || e.code === 'KeyP') this.cb.action('pause', true); else if (e.code === 'KeyM') this.cb.action('mute', true); else if (e.code === 'KeyF') this.cb.action('full', true); else if (live) this.cb.action('any', true);
    }
    down(e) {
      if (e.target.closest('button,input,#panel')) return; this.touch = e.pointerType === 'touch'; const r = e.currentTarget.getBoundingClientRect(); try { e.currentTarget.setPointerCapture(e.pointerId); } catch (_) { /* synthetic pointers */ }
      if (e.button === 2) { if (this.cb.active()) this.cb.action('skill', true); return; } if (e.button > 0) return;
      if (this.touch && this.stick == null && e.clientX - r.left < r.width * 0.5 && this.cb.active() !== 'pen') { this.stick = e.pointerId; this.ox = e.clientX; this.oy = e.clientY; const s = this.stickEl; s.hidden = false; s.style.left = e.clientX - r.left + 'px'; s.style.top = e.clientY - r.top + 'px'; s.firstElementChild.style.transform = ''; this.cb.action('any', true); return; }
      if (this.ptr != null) return; this.ptr = e.pointerId; this.at = performance.now(); this.cb.pointer('down', e.clientX, e.clientY, this.touch);
    }
    move(e) {
      if (e.pointerId === this.stick) { let x = e.clientX - this.ox, y = e.clientY - this.oy; const d = Math.hypot(x, y), m = 46; if (d > m) { x *= m / d; y *= m / d; } this.sx = d > 8 ? x / m : 0; this.sy = d > 8 ? y / m : 0; this.stickEl.firstElementChild.style.transform = `translate(${x}px,${y}px)`; return; }
      if (this.ptr == null || e.pointerId === this.ptr) this.cb.pointer('move', e.clientX, e.clientY, e.pointerType === 'touch');
    }
    up(e, cancel) { if (e.pointerId === this.stick) { this.stick = null; this.sx = this.sy = 0; this.stickEl.hidden = true; return; } if (e.pointerId !== this.ptr) return; this.ptr = null; this.cb.pointer(cancel ? 'cancel' : 'up', e.clientX, e.clientY, this.touch, performance.now() - this.at); }
    // Movement for this tick. A fully pushed touch stick sprints.
    vector() {
      let x = this.held.right - this.held.left, y = this.held.down - this.held.up, s = this.shift; if (x && y) { x *= 0.7071; y *= 0.7071; }
      if (!x && !y && (this.sx || this.sy)) { x = this.sx; y = this.sy; s = s || Math.hypot(x, y) > 0.94; } if (!x && !y && this.pad.on) { x = this.pad.x; y = this.pad.y; } return [x, y, s || !!this.pad.run];
    }
    poll() {
      const list = navigator.getGamepads ? navigator.getGamepads() : [], p = this.pad; let g = null; for (const q of list) if (q && q.connected) { g = q; break; } p.on = !!g; if (!g) { p.run = false; return; }
      const dz = (v) => (Math.abs(v || 0) > 0.22 ? v : 0), is = (i) => !!(g.buttons[i] && g.buttons[i].pressed); p.x = dz(g.axes[0]); p.y = dz(g.axes[1]); p.run = is(7);
      for (const [i, n] of [[0, 'pass'], [1, 'shoot'], [2, 'shoot'], [3, 'lob'], [4, 'switch'], [5, 'skill'], [6, 'skill'], [9, 'pause'], [12, 'up'], [13, 'down'], [14, 'left'], [15, 'right']]) {
        const n1 = is(i), was = p.b[i]; if (n1 === !!was) continue; p.b[i] = n1; const live = this.cb.active(); if (i >= 12) { if (live) this.held[n] = n1 ? 1 : 0; if (n1) this.cb.action(live ? 'tap' : 'ui', true, live ? n : i); } else if (n === 'pause') { if (n1) this.cb.action(n, true); } else if (live || !n1) this.cb.action(n, n1); else this.cb.action('ui', true, i);
      }
      const h = Math.sign(p.x) * (Math.abs(p.x) > 0.6), was = p.h; p.h = h; if (h && h !== was && this.cb.active()) this.cb.action('tap', true, h > 0 ? 'right' : 'left');
    }
  }
  QS.Input = Input;
})(globalThis.QS);
