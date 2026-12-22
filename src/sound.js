/** Hybrid Background Music (./assets/bgm.mp3 with On/Off toggle) + Layered Shadow Fight Combat SFX Engine. */

function readPref(key, fallback) {
  try {
    const v = localStorage.getItem(key);
    if (v === 'true') return true;
    if (v === 'false') return false;
  } catch {
    // Ignore storage restriction
  }
  return fallback;
}

function writePref(key, val) {
  try {
    localStorage.setItem(key, val ? 'true' : 'false');
  } catch {
    // Ignore storage restriction
  }
}

class SoundEngine {
  constructor() {
    this.ctx = null;
    this.sfxEnabled = readPref('edo_sfx_enabled', true);
    this.bgmEnabled = readPref('edo_bgm_enabled', true);
    this.lastStepTime = 0;

    this.baseBgmVolume = 0.36;
    this._duckTimer = null;
    this._listeners = new Set();

    this.bgm = new Audio('./assets/bgm.mp3');
    this.bgm.loop = true;
    this.bgm.preload = 'auto';
    this.bgm.volume = this.baseBgmVolume;

    this._bindAutoUnlock();
  }

  get enabled() {
    return this.sfxEnabled;
  }

  set enabled(val) {
    this.setSfxEnabled(Boolean(val));
  }

  onChange(fn) {
    this._listeners.add(fn);
    return () => this._listeners.delete(fn);
  }

  _notify() {
    const state = { bgmEnabled: this.bgmEnabled, sfxEnabled: this.sfxEnabled };
    for (const fn of this._listeners) fn(state);
  }

  _bindAutoUnlock() {
    const unlockOnce = () => this.unlock();
    window.addEventListener('pointerdown', unlockOnce, { capture: true, passive: true });
    window.addEventListener('touchstart', unlockOnce, { capture: true, passive: true });
    window.addEventListener('keydown', unlockOnce, { capture: true, passive: true });
  }

  unlock() {
    if (this.sfxEnabled) this._ensure();
    if (this.bgmEnabled && this.bgm.paused) {
      this.bgm.play().catch(() => {});
    }
  }

  setBgmEnabled(enabled) {
    this.bgmEnabled = Boolean(enabled);
    writePref('edo_bgm_enabled', this.bgmEnabled);
    if (this.bgmEnabled) {
      this.bgm.volume = this.baseBgmVolume;
      this.bgm.play().catch(() => {});
    } else {
      this.bgm.pause();
    }
    this._notify();
  }

  toggleBgm() {
    this.setBgmEnabled(!this.bgmEnabled);
    return this.bgmEnabled;
  }

  setSfxEnabled(enabled) {
    this.sfxEnabled = Boolean(enabled);
    writePref('edo_sfx_enabled', this.sfxEnabled);
    this._notify();
  }

  toggleSfx() {
    this.setSfxEnabled(!this.sfxEnabled);
    return this.sfxEnabled;
  }

  duckBgm(vol = 0.14, durationMs = 1700) {
    if (!this.bgmEnabled || this.bgm.paused) return;
    if (this._duckTimer) clearTimeout(this._duckTimer);
    this.bgm.volume = vol;
    this._duckTimer = setTimeout(() => {
      this.bgm.volume = this.baseBgmVolume;
    }, durationMs);
  }

  _ensure() {
    if (!this.sfxEnabled) return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) this.ctx = new AudioCtx();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  playTone(freq, duration = 0.14, type = 'sine', gainVal = 0.12, endFreq = null, delaySec = 0) {
    const ctx = this._ensure();
    if (!ctx) return;
    const t0 = ctx.currentTime + delaySec;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (endFreq !== null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t0 + duration);
    }
    gain.gain.setValueAtTime(gainVal, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + duration);
  }

  playNoise(duration = 0.12, gainVal = 0.14, filterFreq = 900, filterType = 'bandpass', delaySec = 0) {
    const ctx = this._ensure();
    if (!ctx) return;
    const t0 = ctx.currentTime + delaySec;
    const len = Math.max(1, Math.floor(ctx.sampleRate * duration));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 1.35);
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(filterFreq, t0);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(gainVal, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + duration);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(t0);
  }

  playFootstep(running = false) {
    const nowMs = performance.now();
    const interval = running ? 220 : 350;
    if (nowMs - this.lastStepTime < interval) return;
    this.lastStepTime = nowMs;
    this.playTone(running ? 118 : 92, 0.055, 'triangle', 0.065, 42);
    this.playNoise(0.04, 0.045, 520, 'lowpass');
  }

  playDash() {
    this.playNoise(0.14, 0.18, 1700, 'bandpass');
    this.playTone(290, 0.12, 'sine', 0.10, 95);
  }

  playJump() {
    this.playTone(175, 0.16, 'sine', 0.13, 410);
    this.playNoise(0.09, 0.06, 950, 'bandpass');
  }

  playWhoosh(heavy = false) {
    this.playNoise(heavy ? 0.21 : 0.12, heavy ? 0.21 : 0.14, heavy ? 620 : 1400, 'bandpass');
    this.playTone(heavy ? 240 : 340, heavy ? 0.17 : 0.09, 'triangle', 0.08, 88);
  }

  playPunchHit() {
    this.playNoise(0.11, 0.30, 1100, 'bandpass');
    this.playTone(165, 0.13, 'sawtooth', 0.22, 42);
    this.playTone(95, 0.14, 'sine', 0.24, 34);
  }

  playKickHit() {
    this.playNoise(0.17, 0.34, 720, 'lowpass');
    this.playTone(130, 0.19, 'square', 0.20, 34);
    this.playTone(82, 0.22, 'sine', 0.28, 28);
  }

  playUppercutHit() {
    this.playNoise(0.20, 0.35, 1300, 'bandpass');
    this.playTone(145, 0.20, 'sawtooth', 0.24, 320);
    this.playTone(88, 0.24, 'sine', 0.28, 30);
  }

  playSpecialCast() {
    this.playTone(260, 0.26, 'sawtooth', 0.16, 820);
    this.playTone(440, 0.24, 'triangle', 0.14, 1020, 0.04);
    this.playNoise(0.22, 0.18, 1750, 'bandpass');
  }

  playSpecialHit() {
    this.playNoise(0.32, 0.40, 620, 'lowpass');
    this.playTone(230, 0.28, 'sawtooth', 0.26, 34);
    this.playTone(88, 0.36, 'sine', 0.32, 24);
    this.playTone(640, 0.22, 'triangle', 0.15, 150, 0.045);
  }

  playBlock() {
    this.playTone(540, 0.10, 'square', 0.15, 210);
    this.playTone(880, 0.09, 'triangle', 0.11, 420);
    this.playNoise(0.08, 0.18, 2100, 'bandpass');
  }

  playClash() {
    this.playTone(1120, 0.20, 'triangle', 0.20, 620);
    this.playTone(740, 0.18, 'square', 0.14, 390);
    this.playNoise(0.14, 0.24, 2400, 'bandpass');
  }

  playWallSlam() {
    this.playNoise(0.22, 0.30, 320, 'lowpass');
    this.playTone(95, 0.24, 'sine', 0.28, 28);
  }

  playCombo(hits) {
    const base = Math.min(987, 440 + hits * 75);
    this.playTone(base, 0.11, 'triangle', 0.12, base * 1.25);
  }

  playRoundStart() {
    this.playTone(110, 0.25, 'sine', 0.24, 52);
    this.playNoise(0.14, 0.16, 400, 'lowpass');
    this.playTone(440, 0.16, 'triangle', 0.16, null, 0.06);
    this.playTone(659.25, 0.22, 'triangle', 0.16, null, 0.18);
  }

  playFightGo() {
    this.playTone(196, 0.28, 'sawtooth', 0.18, 185);
    this.playTone(587.33, 0.28, 'triangle', 0.19, 880);
    this.playNoise(0.16, 0.18, 1100, 'bandpass');
  }

  playKO() {
    this.duckBgm(0.10, 2200);
    this.playNoise(0.42, 0.36, 420, 'lowpass');
    this.playTone(185, 0.45, 'sawtooth', 0.26, 30);
    this.playTone(95, 0.55, 'sine', 0.30, 24, 0.08);
  }

  playVictory() {
    this.duckBgm(0.14, 2400);
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, i) => {
      this.playTone(n, 0.30, 'triangle', 0.17, null, i * 0.11);
    });
  }

  playSwitch() {
    this.playTone(420, 0.08, 'sine', 0.10, 620);
  }
}

export const sound = new SoundEngine();
