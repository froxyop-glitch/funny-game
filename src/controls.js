/** Unified PC (Street Fighter Keyboard + Quarter-Circle Motion) & Mobile (Virtual Stick + 6-Action Pad) input controller. */

export class FightInputController {
  constructor(ui) {
    this.ui = ui;
    this.keys = new Set();

    this._edges = { punch: false, kick: false, fireball: false, special: false, jump: false, dash: 0 };
    this._pauseEdge = false;

    this.joyX = 0;
    this.joyY = 0;
    this.touchBlockHeld = false;
    this._joyTouchId = null;
    this._joyOrigin = { x: 0, y: 0 };

    this._lastDirTap = { dir: 0, ts: 0 };
    this._lastJoyZoneDir = 0;
    this._lastDownAt = 0;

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

  _registerDirTap(dir) {
    const now = performance.now();
    if (dir !== 0 && this._lastDirTap.dir === dir && now - this._lastDirTap.ts < 250) {
      this._edges.dash = dir;
      this._lastDirTap.ts = 0;
    } else if (dir !== 0) {
      this._lastDirTap = { dir, ts: now };
    }
  }

  _bindKeyboard() {
    window.addEventListener('keydown', (e) => {
      const tag = document.activeElement?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;

      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
        e.preventDefault();
      }
      if (!e.repeat) {
        if (e.code === 'KeyP') this._pauseEdge = true;
        if (e.code === 'KeyS' || e.code === 'ArrowDown') this._lastDownAt = performance.now();
        if (e.code === 'KeyJ' || e.code === 'KeyZ') {
          // Quarter-circle motion shortcut: quick Down + Left/Right then Punch -> Hadouken Fireball!
          const horizHeld = this.keys.has('KeyD') || this.keys.has('KeyA') || this.keys.has('ArrowRight') || this.keys.has('ArrowLeft');
          const notCrouched = !this.keys.has('KeyS') && !this.keys.has('ArrowDown');
          if (horizHeld && notCrouched && performance.now() - this._lastDownAt < 260) {
            this._edges.fireball = true;
            this._lastDownAt = 0;
          } else {
            this._edges.punch = true;
          }
        }
        if (e.code === 'KeyK' || e.code === 'KeyX') this._edges.kick = true;
        if (e.code === 'KeyH' || e.code === 'KeyU' || e.code === 'KeyI') this._edges.fireball = true;
        if (e.code === 'KeyL' || e.code === 'KeyC' || e.code === 'KeyE') this._edges.special = true;
        if (e.code === 'Space' || e.code === 'KeyW' || e.code === 'ArrowUp') this._edges.jump = true;
        if (e.code === 'KeyA' || e.code === 'ArrowLeft') this._registerDirTap(-1);
        if (e.code === 'KeyD' || e.code === 'ArrowRight') this._registerDirTap(1);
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
        const rawDx = clientX - this._joyOrigin.x;
        const rawDy = clientY - this._joyOrigin.y;
        const rotated = document.getElementById('app-stage')?.classList.contains('landscape-rotated');
        const dx = rotated ? rawDy : rawDx;
        const dy = rotated ? -rawDx : rawDy;
        const dist = Math.hypot(dx, dy);
        const clamped = Math.min(dist, maxR);
        const ang = Math.atan2(dy, dx);
        const kx = Math.cos(ang) * clamped;
        const ky = Math.sin(ang) * clamped;
        knob.style.transform = `translate(${kx}px, ${ky}px)`;
        this.joyX = dist > 8 ? kx / maxR : 0;
        this.joyY = dist > 8 ? -ky / maxR : 0;

        if (this.joyY < -0.45) this._lastDownAt = performance.now();

        if (this.joyY > 0.78 && !this._joyJumpLatched) {
          this._edges.jump = true;
          this._joyJumpLatched = true;
        } else if (this.joyY < 0.45) {
          this._joyJumpLatched = false;
        }

        const zoneDir = this.joyX > 0.65 ? 1 : this.joyX < -0.65 ? -1 : 0;
        if (zoneDir !== 0 && zoneDir !== this._lastJoyZoneDir) {
          this._registerDirTap(zoneDir);
        }
        this._lastJoyZoneDir = zoneDir;
      };

      const resetKnob = () => {
        this._joyTouchId = null;
        this.joyX = 0;
        this.joyY = 0;
        this._lastJoyZoneDir = 0;
        this._joyJumpLatched = false;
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
        this._edges[edgeKey] = true;
      };
      btn.addEventListener('touchstart', fire, { passive: false });
      btn.addEventListener('mousedown', fire);
    };

    bindTap(this.ui.touchPunch, 'punch');
    bindTap(this.ui.touchKick, 'kick');
    bindTap(this.ui.touchFireball, 'fireball');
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
    this._edges = { punch: false, kick: false, fireball: false, special: false, jump: false, dash: 0 };
    this._pauseEdge = false;
    this.touchBlockHeld = false;
  }

  consumePauseEdge() {
    const v = this._pauseEdge;
    this._pauseEdge = false;
    return v;
  }

  getInput() {
    let mx = this.joyX;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) mx -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) mx += 1;
    mx = Math.max(-1, Math.min(1, mx));

    const crouch =
      this.keys.has('KeyS') ||
      this.keys.has('ArrowDown') ||
      this.joyY < -0.45;

    const blocking =
      this.touchBlockHeld ||
      this.keys.has('ShiftLeft') ||
      this.keys.has('ShiftRight') ||
      this.keys.has('KeyF') ||
      this.keys.has('KeyV');

    const edges = {
      punch: this._edges.punch,
      kick: this._edges.kick,
      fireball: this._edges.fireball,
      special: this._edges.special,
      jump: this._edges.jump,
      dashDir: this._edges.dash,
    };
    this._edges = { punch: false, kick: false, fireball: false, special: false, jump: false, dash: 0 };

    return {
      moveX: mx,
      crouch,
      blocking,
      ...edges,
    };
  }
}

export const ContraInputController = FightInputController;
