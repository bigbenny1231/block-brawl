// Block Brawl - keyboard + multi-touch virtual controls
export class Input {
  constructor() {
    this.keys = new Set(); this.edge = new Set();
    this.btnHeld = { attack: 0, special: 0, jump: 0, shield: 0, grab: 0 }; this.haptics = true; this.btnEdge = new Set();
    this.joy = { active: false, id: null, ox: 0, oy: 0, x: 0, y: 0 };
    this.prevY = 0; this.prevX = 0; this.tapJump = true; this.physical = new Map();
    this.releaseButtons = []; this.actionAim = null;
    this.override = null; this.usingTouch = false;
    const map = { arrowleft: 'left', a: 'left', arrowright: 'right', d: 'right', arrowup: 'up', w: 'up', arrowdown: 'down', s: 'down', ' ': 'jump', j: 'attack', z: 'attack', g: 'grab', v: 'grab', k: 'special', x: 'special', l: 'shield', shift: 'shield', c: 'shield' };
    this.map = map;
    addEventListener('keydown', e => {
      const k = map[e.key.toLowerCase()]; if (!k) return;
      const physical = e.code || e.key.toLowerCase();
      if (!e.repeat && !this.physical.has(physical)) {
        this.physical.set(physical, k);
        this.keys.add(k); this.edge.add(k); this.rememberAim(k);
      }
      if (e.key === ' ' || e.key.startsWith('Arrow')) e.preventDefault();
    });
    addEventListener('keyup', e => {
      const physical = e.code || e.key.toLowerCase(), k = this.physical.get(physical);
      this.physical.delete(physical);
      if (k && !Array.from(this.physical.values()).includes(k)) this.keys.delete(k);
    });
    addEventListener('blur', () => this.reset());
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.reset(); });
  }
  reset() {
    this.clear(); this.keys.clear(); this.physical.clear(); this.prevX = this.prevY = 0;
    this.joy.active = false; this.joy.id = null; this.joy.x = this.joy.y = 0;
    for (const release of this.releaseButtons) release();
    if (this.joyEls) {
      this.joyEls.base.classList.remove('on');
      this.joyEls.knob.style.transform = '';
    }
  }
  rememberAim(button) {
    if (!['attack', 'special', 'grab'].includes(button)) return;
    this.actionAim = this.axes();
  }
  axes() {
    if (!this.joy.active) {
      const k = this.keys;
      return { x: Number(k.has('right')) - Number(k.has('left')), y: Number(k.has('up')) - Number(k.has('down')) };
    }
    const { x, y } = this.joy, m = Math.hypot(x, y), dead = 0.14;
    const gain = m <= dead ? 0 : Math.min(1, (m - dead) / (1 - dead)) / m;
    return { x: x * gain, y: y * gain };
  }
  bindTouch(root) {
    const zone = root.querySelector('#joyzone'), base = root.querySelector('#joybase'), knob = root.querySelector('#joyknob');
    this.joyEls = { zone, base, knob };
    let R = 56;
    const setKnob = () => { const j = this.joy; knob.style.transform = `translate(${j.x * 56}px, ${-j.y * 56}px)`; };
    zone.addEventListener('pointerdown', e => {
      e.preventDefault(); this.usingTouch = true;
      if (this.joy.active) return;
      // Match the visible joystick radius at every configured button size.
      R = Math.max(32, base.getBoundingClientRect().width * 0.40);
      const j = this.joy; j.active = true; j.id = e.pointerId; j.ox = e.clientX; j.oy = e.clientY; j.x = 0; j.y = 0;
      base.style.left = (e.clientX - 70) + 'px'; base.style.top = (e.clientY - 70) + 'px'; base.classList.add('on');
      try { zone.setPointerCapture(e.pointerId); } catch (_) {}
      setKnob();
    });
    const move = e => {
      const j = this.joy; if (!j.active || e.pointerId !== j.id) return;
      let dx = (e.clientX - j.ox) / R, dy = -(e.clientY - j.oy) / R;
      const m = Math.hypot(dx, dy);
      if (m > 1) {
        // drag the base along (floating stick)
        const over = (m - 1) * R; j.ox += (dx / m) * over; j.oy -= (dy / m) * over;
        base.style.left = (j.ox - 70) + 'px'; base.style.top = (j.oy - 70) + 'px';
        dx /= m; dy /= m;
      }
      j.x = dx; j.y = dy; setKnob();
    };
    const up = e => { const j = this.joy; if (e.pointerId !== j.id) return; j.active = false; j.x = j.y = 0; base.classList.remove('on'); setKnob(); };
    zone.addEventListener('pointermove', move); zone.addEventListener('pointerup', up); zone.addEventListener('pointercancel', up); zone.addEventListener('lostpointercapture', up);
    root.querySelectorAll('[data-btn]').forEach(el => {
      const b = el.dataset.btn; const ids = new Set();
      this.releaseButtons.push(() => { ids.clear(); this.btnHeld[b] = 0; el.classList.remove('down'); });
      el.addEventListener('pointerdown', e => { e.preventDefault(); this.usingTouch = true; ids.add(e.pointerId); try { el.setPointerCapture(e.pointerId); } catch (_) {} if (!this.btnHeld[b]) { this.btnEdge.add(b); this.rememberAim(b); } this.btnHeld[b] = ids.size; el.classList.add('down'); if (this.haptics && navigator.vibrate) try { navigator.vibrate(8); } catch (_) {} });
      const rel = e => { if (!ids.has(e.pointerId)) return; ids.delete(e.pointerId); this.btnHeld[b] = ids.size; if (!ids.size) el.classList.remove('down'); };
      el.addEventListener('pointerup', rel); el.addEventListener('pointercancel', rel); el.addEventListener('lostpointercapture', rel);
      el.addEventListener('contextmenu', e => e.preventDefault());
    });
  }
  poll() {
    if (this.override) { const o = this.override(); if (o) return o; }
    const K = this.keys, E = this.edge, B = this.btnHeld, BE = this.btnEdge;
    let { x, y } = this.axes();
    // A quick thumb release can occur between two simulation ticks. Keep the
    // direction of the button press, while allowing a same-tick neutral chord.
    if (this.actionAim && (this.actionAim.x || this.actionAim.y)) ({ x, y } = this.actionAim);
    const keyUpTap = E.has('up');
    const yTap = (y > 0.7 && this.prevY < 0.45);
    const downTap = (y < -0.7 && this.prevY > -0.45) || E.has('down');
    const xTap = (Math.abs(x) > 0.7 && Math.abs(this.prevX) < 0.45) || E.has('left') || E.has('right');
    this.prevY = y; this.prevX = x;
    const out = {
      x, y,
      attackP: E.has('attack') || BE.has('attack') || BE.has('grab') || E.has('grab'),
      specialP: E.has('special') || BE.has('special'),
      jumpP: E.has('jump') || BE.has('jump') || (this.tapJump && (keyUpTap || (this.joy.active && yTap))),
      jumpH: K.has('jump') || B.jump > 0 || (this.tapJump && (K.has('up') || (this.joy.active && y > 0.6))),
      shieldH: K.has('shield') || B.shield > 0 || BE.has('grab') || E.has('grab'),
      shieldP: E.has('shield') || BE.has('shield'),
      xTap, downTap,
    };
    // tap-jump shouldn't fire when the player is doing an up-attack/up-special this frame
    if ((out.attackP || out.specialP) && (keyUpTap || yTap) && !E.has('jump') && !BE.has('jump')) out.jumpP = false;
    this.clear();
    return out;
  }
  anyPressed() { return this.edge.size > 0 || this.btnEdge.size > 0; }
  clear() { this.edge.clear(); this.btnEdge.clear(); this.actionAim = null; }
}
