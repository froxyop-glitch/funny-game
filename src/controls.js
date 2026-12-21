/** Unified PC (Keyboard) & Mobile (Multi-Touch Analog Stick + Fight Buttons) controller for Solo, Local 2P, and Wi-Fi Play. */

export class FightInputController {
  constructor(ui) {
    this.ui = ui;
    this.keys = new Set();

    // P1 edge queues & holds
    this._p1Edges = { punch: false, kick: false, special: false, jump: false };
    this._p2Edges = { punch: false, kick: false, special: false, jump: false };
    this._pauseEdge = false;

    // Mobile virtual joystick & button state (routes to local player / P1)
    this.joyX = 0;
    this.joyY = 0;
    this.touchBlockHeld = false;
    this._joyTouchId = null;
    this._joyOrigin = { x: 0, y: 0 };

    this.touchVisible = 'ontouchstart' in window || navigator.maxTouchPoints > 0 || window.innerWidth <= 900;
    this._bindKeyboard();
    this._bindTouch();
    this.syncTouchVisibility();
  }

  syncTouchVisibility() {
    if (this.ui.touchControls) {
      this.ui.touchControls.classList.toggle('hidden', !this.touchVisible);
    }
    if (this.ui.btnTouchToggle) {
      this.ui.btnTouchToggle.classList.toggle('active', this.touchVisible);
    }
  }

  toggleTouchControls() {
    this.touchVisible = !this.touchVisible;
    this.syncTouchVisibility();
  }

  _bindKeyboard() {
    window.addEventListener('keydown', (e) => {
      const tag = document.activeElement?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;

      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
        e.preventDefault();
      }
      if (!e.repeat) {
        if (e.code === 'Escape' || e.code === 'KeyP') this._pauseEdge = true;

        // P1 attacks / jump
        if (e.code === 'KeyJ' || e.code === 'KeyZ') this._p1Edges.punch = true;
        if (e.code === 'KeyK' || e.code === 'KeyX') this._p1Edges.kick = true;
        if (e.code === 'KeyL' || e.code === 'KeyC' || e.code === 'KeyE') this._p1Edges.special = true;
        if (e.code === 'Space') this._p1Edges.jump = true;

        // P2 attacks / jump (Local 2P)
        if (e.code === 'KeyU' || e.code === 'Numpad1') this._p2Edges.punch = true;
        if (e.code === 'KeyI' || e.code === 'Numpad2') this._p2Edges.kick = true;
        if (e.code === 'KeyO' || e.code === 'Numpad3') this._p2Edges.special = true;
        if (e.code === 'Slash' || e.code === 'Numpad0' || e.code === 'Enter') this._p2Edges.jump = true;
      }
      this.keys.add(e.code);
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });

    window.addEventListener('blur', () => {
      this.keys.clear();
      this.touchBlockHeld = false;
      this.joyX = 0;
      this.joyY = 0;
    });
  }

  _bindTouch() {
    const zone = this.ui.joystickZone;
    const knob = this.ui.joystickKnob;
    const maxR = 40;

    if (zone && knob) {
      const updateKnob = (clientX, clientY) => {
        const dx = clientX - this._joyOrigin.x;
        const dy = clientY - this._joyOrigin.y;
        const dist = Math.hypot(dx, dy);
        const clamped = Math.min(dist, maxR);
        const ang = Math.atan2(dy, dx);
        const kx = Math.cos(ang) * clamped;
        const ky = Math.sin(ang) * clamped;
        knob.style.transform = `translate(${kx}px, ${ky}px)`;
        this.joyX = dist > 6 ? kx / maxR : 0;
        this.joyY = dist > 6 ? -ky / maxR : 0; // Upward drag => +1 forward
      };

      const resetKnob = () => {
        this._joyTouchId = null;
        this.joyX = 0;
        this.joyY = 0;
        knob.style.transform = 'translate(0px, 0px)';
      };

      zone.addEventListener('touchstart', (e) => {
        e.preventDefault();
        if (this._joyTouchId !== null) return;
        const t = e.changedTouches[0];
        this._joyTouchId = t.identifier;
        const rect = zone.getBoundingClientRect();
        this._joyOrigin.x = rect.left + rect.width * 0.5;
        this._joyOrigin.y = rect.top + rect.height * 0.5;
        updateKnob(t.clientX, t.clientY);
      }, { passive: false });

      zone.addEventListener('touchmove', (e) => {
        e.preventDefault();
        for (const t of e.changedTouches) {
          if (t.identifier === this._joyTouchId) updateKnob(t.clientX, t.clientY);
        }
      }, { passive: false });

      zone.addEventListener('touchend', (e) => {
        for (const t of e.changedTouches) {
          if (t.identifier === this._joyTouchId) resetKnob();
        }
      });
      zone.addEventListener('touchcancel', resetKnob);
    }

    const bindTap = (btn, edgeKey) => {
      if (!btn) return;
      const fire = (e) => {
        e.preventDefault();
        this._p1Edges[edgeKey] = true;
      };
      btn.addEventListener('touchstart', fire, { passive: false });
      btn.addEventListener('mousedown', fire);
    };

    bindTap(this.ui.touchPunch, 'punch');
    bindTap(this.ui.touchKick, 'kick');
    bindTap(this.ui.touchSpecial, 'special');
    bindTap(this.ui.touchJump, 'jump');

    if (this.ui.touchBlock) {
      const btn = this.ui.touchBlock;
      const start = (e) => {
        e.preventDefault();
        this.touchBlockHeld = true;
        btn.classList.add('held');
      };
      const end = (e) => {
        if (e) e.preventDefault();
        this.touchBlockHeld = false;
        btn.classList.remove('held');
      };
      btn.addEventListener('touchstart', start, { passive: false });
      btn.addEventListener('touchend', end, { passive: false });
      btn.addEventListener('touchcancel', end);
      btn.addEventListener('mousedown', start);
      window.addEventListener('mouseup', () => {
        if (this.touchBlockHeld) end();
      });
    }
  }

  clearEdges() {
    this._p1Edges = { punch: false, kick: false, special: false, jump: false };
    this._p2Edges = { punch: false, kick: false, special: false, jump: false };
    this._pauseEdge = false;
  }

  consumePauseEdge() {
    const v = this._pauseEdge;
    this._pauseEdge = false;
    return v;
  }

  getPlayerInput(slot = 1, isLocal2P = false) {
    if (isLocal2P && slot === 2) {
      let mx = 0;
      let my = 0;
      if (this.keys.has('ArrowLeft')) mx -= 1;
      if (this.keys.has('ArrowRight')) mx += 1;
      if (this.keys.has('ArrowUp')) my += 1;
      if (this.keys.has('ArrowDown')) my -= 1;
      const len = Math.hypot(mx, my);
      if (len > 1) {
        mx /= len;
        my /= len;
      }
      const edges = { ...this._p2Edges };
      this._p2Edges = { punch: false, kick: false, special: false, jump: false };
      return {
        moveX: mx,
        moveY: my,
        blocking: this.keys.has('ShiftRight') || this.keys.has('Period'),
        ...edges,
      };
    }

    // Solo / Wi-Fi / P1
    let mx = this.joyX;
    let my = this.joyY;
    if (this.keys.has('KeyA') || (!isLocal2P && this.keys.has('ArrowLeft'))) mx -= 1;
    if (this.keys.has('KeyD') || (!isLocal2P && this.keys.has('ArrowRight'))) mx += 1;
    if (this.keys.has('KeyW') || (!isLocal2P && this.keys.has('ArrowUp'))) my += 1;
    if (this.keys.has('KeyS') || (!isLocal2P && this.keys.has('ArrowDown'))) my -= 1;
    const len = Math.hypot(mx, my);
    if (len > 1) {
      mx /= len;
      my /= len;
    }

    const edges = { ...this._p1Edges };
    this._p1Edges = { punch: false, kick: false, special: false, jump: false };
    return {
      moveX: mx,
      moveY: my,
      blocking:
        this.touchBlockHeld ||
        this.keys.has('ShiftLeft') ||
        this.keys.has('KeyF') ||
        this.keys.has('KeyV') ||
        (!isLocal2P && this.keys.has('ShiftRight')),
      ...edges,
    };
  }
}
