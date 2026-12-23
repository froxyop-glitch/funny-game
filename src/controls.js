/** Unified PC (8-Way Contra Keyboard + Hold-to-Fire) & Mobile (8-Way Virtual Stick + Contra Pad) input controller. */

export class ContraInputController {
  constructor(ui) {
    this.ui = ui;
    this.keys = new Set();

    this._edges = { punch: false, kick: false, special: false, jump: false, dash: 0 };
    this._pauseEdge = false;

    this.joyX = 0;
    this.joyY = 0;
    this.touchBlockHeld = false;
    this.touchFireHeld = false;
    this.touchProneHeld = false;
    this._joyTouchId = null;
    this._joyOrigin = { x: 0, y: 0 };

    this._lastDirTap = { dir: 0, ts: 0 };
    this._lastJoyZoneDir = 0;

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
        if (e.code === 'KeyJ' || e.code === 'KeyZ' || e.code === 'Enter') this._edges.punch = true;
        if (e.code === 'Space' || e.code === 'KeyK' || e.code === 'KeyX') this._edges.jump = true;
        if (e.code === 'KeyL' || e.code === 'KeyC' || e.code === 'KeyE') this._edges.special = true;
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
      this.touchFireHeld = false;
      this.touchProneHeld = false;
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
        // 90deg CW rotated stage maps screen +dy -> local right (+x), screen +dx -> local up (-y)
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

        // Detect horizontal double-flick on touch stick for Dash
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

    const bindHoldBtn = (btn, flagKey, edgeKey = null) => {
      if (!btn) return;
      const start = (e) => {
        e.preventDefault();
        this[flagKey] = true;
        if (edgeKey) this._edges[edgeKey] = true;
        btn.classList.add('held');
      };
      const end = (e) => {
        if (e) e.preventDefault();
        this[flagKey] = false;
        btn.classList.remove('held');
      };
      btn.addEventListener('touchstart', start, { passive: false });
      btn.addEventListener('touchend', end, { passive: false });
      btn.addEventListener('touchcancel', end);
      btn.addEventListener('mousedown', start);
      window.addEventListener('mouseup', () => {
        if (this[flagKey]) end();
      });
    };

    const bindTap = (btn, edgeKey) => {
      if (!btn) return;
      const fire = (e) => {
        e.preventDefault();
        this._edges[edgeKey] = true;
      };
      btn.addEventListener('touchstart', fire, { passive: false });
      btn.addEventListener('mousedown', fire);
    };

    // FIRE button holds auto-fire smoothly on mobile & desktop mouse
    bindHoldBtn(this.ui.touchPunch, 'touchFireHeld', 'punch');
    // Aim-Lock button holds stance
    bindHoldBtn(this.ui.touchBlock, 'touchBlockHeld', null);
    // PRONE button ducks low or pairs with JUMP to drop through catwalks
    bindHoldBtn(this.ui.touchJump, 'touchProneHeld', null);
    // Big JUMP button triggers somersault jump
    bindTap(this.ui.touchKick, 'jump');
    bindTap(this.ui.touchSpecial, 'special');
  }

  clearEdges() {
    this._edges = { punch: false, kick: false, special: false, jump: false, dash: 0 };
    this._pauseEdge = false;
    this.touchFireHeld = false;
    this.touchBlockHeld = false;
    this.touchProneHeld = false;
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

    const aimUp =
      this.keys.has('KeyW') ||
      this.keys.has('ArrowUp') ||
      this.joyY > 0.42;

    const crouch =
      this.touchProneHeld ||
      this.keys.has('KeyS') ||
      this.keys.has('ArrowDown') ||
      this.joyY < -0.45;

    const aimLock =
      this.touchBlockHeld ||
      this.keys.has('ShiftLeft') ||
      this.keys.has('ShiftRight') ||
      this.keys.has('KeyF') ||
      this.keys.has('KeyV');

    const fireHeld =
      this.touchFireHeld ||
      this.keys.has('KeyJ') ||
      this.keys.has('KeyZ') ||
      this.keys.has('Enter');

    const edges = {
      fireEdge: this._edges.punch,
      special: this._edges.special,
      jump: this._edges.jump,
      dashDir: this._edges.dash,
    };
    this._edges = { punch: false, kick: false, special: false, jump: false, dash: 0 };

    return {
      moveX: mx,
      aimUp,
      crouch,
      aimLock,
      fireHeld,
      ...edges,
    };
  }
}

export const FightInputController = ContraInputController;
