/** AI-Automated Character Vocal Formant Synthesizer + Spatial Physics Combat Foley Engine (Zero Music). */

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

const VOICE_PROFILES = {
  naruto: {
    baseFreq: 192,
    jitter: 0.11,
    formants: [
      [720, 1340],
      [640, 1180],
      [540, 1620],
    ],
  },
  itachi: {
    baseFreq: 118,
    jitter: 0.08,
    formants: [
      [520, 980],
      [480, 1120],
      [420, 880],
    ],
  },
  zyrethia: {
    baseFreq: 268,
    jitter: 0.10,
    formants: [
      [820, 1520],
      [740, 1360],
      [660, 1840],
    ],
  },
  doom: {
    baseFreq: 96,
    jitter: 0.06,
    formants: [
      [430, 860],
      [390, 960],
      [360, 780],
    ],
  },
};

const CUSTOM_SFX_URLS = {
  start: './assets/sfx_start.mp3',
  kill: './assets/sfx_kill.mp3',
  win: './assets/sfx_win.mp3',
};

class SoundEngine {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.sfxEnabled = readPref('edo_sfx_enabled', true);
    this._listeners = new Set();
    this._lastStepTs = { naruto: 0, itachi: 0, zyrethia: 0, doom: 0, 1: 0, 2: 0 };
    this._lastVoiceTs = { naruto: 0, itachi: 0, zyrethia: 0, doom: 0, 1: 0, 2: 0 };
    this._clipRaw = {};
    this._clipBuffers = {};
    this._clipDecodePromises = {};
    this._activeClips = {};

    this._bindAutoUnlock();
    this._preloadRawClips();
  }

  _preloadRawClips() {
    if (typeof fetch !== 'function') return;
    for (const [key, url] of Object.entries(CUSTOM_SFX_URLS)) {
      this._clipRaw[key] = fetch(url)
        .then((r) => (r.ok ? r.arrayBuffer() : null))
        .catch(() => null);
    }
  }

  async _getClipBuffer(key) {
    if (this._clipBuffers[key]) return this._clipBuffers[key];
    if (this._clipDecodePromises[key]) return this._clipDecodePromises[key];
    const ctx = this._ensure();
    if (!ctx) return null;
    const rawPromise = this._clipRaw[key];
    if (!rawPromise) return null;

    this._clipDecodePromises[key] = rawPromise
      .then(async (raw) => {
        if (!raw || !this.ctx) return null;
        const decoded = await this.ctx.decodeAudioData(raw.slice(0));
        this._clipBuffers[key] = decoded;
        return decoded;
      })
      .catch(() => null);
    return this._clipDecodePromises[key];
  }

  stopClip(key, fadeSec = 0.12) {
    const active = this._activeClips[key];
    if (!active || !this.ctx) return;
    delete this._activeClips[key];
    const now = this.ctx.currentTime;
    try {
      active.gain.gain.cancelScheduledValues(now);
      active.gain.gain.setValueAtTime(Math.max(0.001, active.gain.gain.value), now);
      active.gain.gain.exponentialRampToValueAtTime(0.001, now + fadeSec);
      active.src.stop(now + fadeSec + 0.02);
    } catch {
      // Ignore already stopped source
    }
  }

  stopClips(fadeSec = 0.1) {
    for (const key of Object.keys(this._activeClips)) {
      this.stopClip(key, fadeSec);
    }
  }

  playCustomClip(key, gainVal = 0.95, stopKeys = []) {
    const ctx = this._ensure();
    if (!ctx) return;
    for (const k of stopKeys) this.stopClip(k, 0.14);
    this.stopClip(key, 0.05);

    const startNode = (buf) => {
      if (!buf || !this.sfxEnabled || !this.ctx) return;
      this.stopClip(key, 0.04);
      const t0 = this.ctx.currentTime;
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(gainVal, t0);
      src.connect(g);
      g.connect(this.masterGain || this.ctx.destination);
      const entry = { src, gain: g };
      this._activeClips[key] = entry;
      src.onended = () => {
        if (this._activeClips[key] === entry) delete this._activeClips[key];
      };
      src.start(t0);
    };

    if (this._clipBuffers[key]) {
      startNode(this._clipBuffers[key]);
    } else {
      this._getClipBuffer(key).then((buf) => {
        if (buf) startNode(buf);
      });
    }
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
    const state = { sfxEnabled: this.sfxEnabled };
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
  }

  setSfxEnabled(enabled) {
    this.sfxEnabled = Boolean(enabled);
    if (!this.sfxEnabled) this.stopClips(0.08);
    writePref('edo_sfx_enabled', this.sfxEnabled);
    this._notify();
  }

  toggleSfx() {
    this.setSfxEnabled(!this.sfxEnabled);
    return this.sfxEnabled;
  }

  _ensure() {
    if (!this.sfxEnabled) return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
        const comp = this.ctx.createDynamicsCompressor();
        comp.threshold.value = -14;
        comp.knee.value = 18;
        comp.ratio.value = 6;
        comp.attack.value = 0.004;
        comp.release.value = 0.16;
        const gain = this.ctx.createGain();
        gain.gain.value = 0.92;
        gain.connect(comp);
        comp.connect(this.ctx.destination);
        this.masterGain = gain;
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  _panNode(ctx, panX = 0) {
    if (typeof ctx.createStereoPanner === 'function') {
      const p = ctx.createStereoPanner();
      p.pan.value = Math.max(-0.75, Math.min(0.75, panX / 6.0));
      p.connect(this.masterGain || ctx.destination);
      return p;
    }
    return this.masterGain || ctx.destination;
  }

  playTone(freq, duration = 0.14, type = 'sine', gainVal = 0.12, endFreq = null, delaySec = 0, panX = 0) {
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
    gain.gain.setValueAtTime(Math.max(0.001, gainVal), t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + duration);
    osc.connect(gain);
    gain.connect(this._panNode(ctx, panX));
    osc.start(t0);
    osc.stop(t0 + duration);
  }

  playNoise(duration = 0.12, gainVal = 0.14, filterFreq = 900, filterType = 'bandpass', delaySec = 0, panX = 0, q = 1.1) {
    const ctx = this._ensure();
    if (!ctx) return;
    const t0 = ctx.currentTime + delaySec;
    const len = Math.max(1, Math.floor(ctx.sampleRate * duration));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 1.25);
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(filterFreq, t0);
    filter.Q.value = q;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(Math.max(0.001, gainVal), t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + duration);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this._panNode(ctx, panX));
    src.start(t0);
  }

  /**
   * AI-automated procedural vocal tract formant synthesis per hero ('naruto' | 'itachi' | 'zyrethia' | 'doom').
   * Produces distinct effort grunts, kiais, hurt winces, block braces, and KO shouts without external audio.
   */
  playCharacterVoice(charId = 'naruto', kind = 'jab', panX = 0, slotKey = null) {
    const ctx = this._ensure();
    if (!ctx) return;
    const cooldownKey = slotKey || charId;
    const nowMs = performance.now();
    const minGap = kind === 'ko' || kind === 'victory' || kind === 'special' ? 40 : 165;
    if (nowMs - (this._lastVoiceTs[cooldownKey] || 0) < minGap) return;
    this._lastVoiceTs[cooldownKey] = nowMs;

    const prof = VOICE_PROFILES[charId] || VOICE_PROFILES.naruto;
    const jit = 1 + (Math.random() * 2 - 1) * prof.jitter;
    const [f1, f2] = prof.formants[Math.floor(Math.random() * prof.formants.length)];

    let dur = 0.13;
    let fStart = prof.baseFreq * jit;
    let fPeak = fStart * 1.15;
    let fEnd = fStart * 0.78;
    let vol = 0.22;
    let breath = 0.11;

    if (kind === 'jab' || kind === 'dash') {
      dur = kind === 'dash' ? 0.09 : 0.12;
      fStart = prof.baseFreq * 1.02 * jit;
      fPeak = fStart * 1.16;
      fEnd = fStart * 0.85;
      vol = kind === 'dash' ? 0.13 : 0.18;
      breath = 0.14;
    } else if (kind === 'kick') {
      dur = 0.17;
      fStart = prof.baseFreq * 1.08 * jit;
      fPeak = fStart * 1.32;
      fEnd = fStart * 0.82;
      vol = 0.23;
      breath = 0.15;
    } else if (kind === 'heavy') {
      dur = 0.22;
      fStart = prof.baseFreq * 1.04 * jit;
      fPeak = fStart * 1.42;
      fEnd = fStart * 0.88;
      vol = 0.26;
      breath = 0.18;
    } else if (kind === 'special') {
      dur = 0.38;
      fStart = prof.baseFreq * 0.96 * jit;
      fPeak = fStart * 1.56;
      fEnd = fStart * 1.12;
      vol = 0.30;
      breath = 0.20;
    } else if (kind === 'guard') {
      dur = 0.10;
      fStart = prof.baseFreq * 0.88 * jit;
      fPeak = fStart * 0.95;
      fEnd = fStart * 0.72;
      vol = 0.18;
      breath = 0.16;
    } else if (kind === 'hurt') {
      dur = 0.16;
      fStart = prof.baseFreq * 1.14 * jit;
      fPeak = fStart * 0.95;
      fEnd = fStart * 0.62;
      vol = 0.24;
      breath = 0.13;
    } else if (kind === 'ko') {
      dur = 0.52;
      fStart = prof.baseFreq * 1.18 * jit;
      fPeak = fStart * 0.98;
      fEnd = fStart * 0.44;
      vol = 0.32;
      breath = 0.22;
    } else if (kind === 'victory') {
      dur = 0.26;
      fStart = prof.baseFreq * 0.95 * jit;
      fPeak = fStart * 1.28;
      fEnd = fStart * 1.08;
      vol = 0.24;
      breath = 0.12;
    }

    const t0 = ctx.currentTime;
    const glottal = ctx.createOscillator();
    glottal.type = 'sawtooth';
    glottal.frequency.setValueAtTime(fStart, t0);
    glottal.frequency.linearRampToValueAtTime(fPeak, t0 + dur * 0.28);
    glottal.frequency.exponentialRampToValueAtTime(Math.max(40, fEnd), t0 + dur);

    const sub = ctx.createOscillator();
    sub.type = 'triangle';
    sub.frequency.setValueAtTime(fStart * 0.5, t0);
    sub.frequency.exponentialRampToValueAtTime(Math.max(30, fEnd * 0.5), t0 + dur);

    const bpf1 = ctx.createBiquadFilter();
    bpf1.type = 'bandpass';
    bpf1.frequency.setValueAtTime(f1 * (0.95 + Math.random() * 0.1), t0);
    bpf1.Q.value = 3.6;

    const bpf2 = ctx.createBiquadFilter();
    bpf2.type = 'bandpass';
    bpf2.frequency.setValueAtTime(f2 * (0.95 + Math.random() * 0.1), t0);
    bpf2.Q.value = 4.2;

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.001, t0);
    env.gain.linearRampToValueAtTime(vol, t0 + 0.018);
    env.gain.exponentialRampToValueAtTime(0.001, t0 + dur);

    const dest = this._panNode(ctx, panX);
    glottal.connect(bpf1);
    glottal.connect(bpf2);
    sub.connect(env);
    bpf1.connect(env);
    bpf2.connect(env);
    env.connect(dest);

    glottal.start(t0);
    sub.start(t0);
    glottal.stop(t0 + dur);
    sub.stop(t0 + dur);

    // Aspirated vocal breath transient
    this.playNoise(dur * 0.75, breath, f2 * 1.1, 'bandpass', 0.005, panX, 1.5);
  }

  playClothRustle(panX = 0, heavy = false) {
    this.playNoise(heavy ? 0.14 : 0.08, heavy ? 0.11 : 0.065, 1600 + Math.random() * 600, 'bandpass', 0, panX, 1.3);
  }

  playFootstep(charId = 'naruto', panX = 0, running = false, slotKey = null) {
    const nowMs = performance.now();
    const key = slotKey || charId;
    const interval = running ? 205 : 335;
    if (nowMs - (this._lastStepTs[key] || 0) < interval) return;
    this._lastStepTs[key] = nowMs;

    const pitchShift = charId === 'doom' ? 0.72 : charId === 'itachi' ? 0.88 : charId === 'zyrethia' ? 1.18 : 1.05;
    this.playTone((running ? 124 : 96) * pitchShift * (0.94 + Math.random() * 0.12), 0.055, 'triangle', running ? 0.085 : 0.055, 38, 0, panX);
    this.playNoise(0.045, running ? 0.065 : 0.04, 620, 'lowpass', 0, panX);
    if (running) this.playClothRustle(panX, false);
  }

  playLand(panX = 0, impactSpeed = 5) {
    const scale = Math.min(1.6, Math.max(0.55, impactSpeed / 5.5));
    this.playTone(95, 0.11, 'sine', 0.16 * scale, 32, 0, panX);
    this.playNoise(0.09, 0.14 * scale, 480, 'lowpass', 0, panX);
    this.playClothRustle(panX, true);
  }

  playBounce(panX = 0, impactSpeed = 4) {
    const scale = Math.min(1.4, Math.max(0.6, impactSpeed / 4.0));
    this.playTone(105, 0.14, 'triangle', 0.20 * scale, 34, 0, panX);
    this.playNoise(0.12, 0.18 * scale, 420, 'lowpass', 0, panX);
  }

  playDash(charId = 'naruto', panX = 0, slotKey = null) {
    this.playNoise(0.15, 0.20, 1850, 'bandpass', 0, panX, 1.4);
    this.playTone(300, 0.12, 'sine', 0.11, 95, 0, panX);
    this.playClothRustle(panX, true);
    if (Math.random() < 0.72) this.playCharacterVoice(charId, 'dash', panX, slotKey);
  }

  playJump(charId = 'naruto', panX = 0, slotKey = null) {
    this.playTone(175, 0.15, 'sine', 0.12, 420, 0, panX);
    this.playClothRustle(panX, true);
    this.playCharacterVoice(charId, 'jab', panX, slotKey);
  }

  playWhoosh(charId = 'naruto', panX = 0, heavy = false, slotKey = null) {
    this.playNoise(heavy ? 0.22 : 0.12, heavy ? 0.22 : 0.15, heavy ? 640 : 1450, 'bandpass', 0, panX);
    this.playTone(heavy ? 245 : 350, heavy ? 0.17 : 0.09, 'triangle', 0.08, 86, 0, panX);
    this.playClothRustle(panX, heavy);
    this.playCharacterVoice(charId, heavy ? 'heavy' : 'jab', panX, slotKey);
  }

  playPunchHit(victimChar = 'itachi', panX = 0, victimSlot = null) {
    this.playNoise(0.11, 0.32, 1180, 'bandpass', 0, panX);
    this.playTone(172, 0.13, 'sawtooth', 0.22, 42, 0, panX);
    this.playTone(98, 0.14, 'sine', 0.25, 34, 0, panX);
    this.playCharacterVoice(victimChar, 'hurt', panX, victimSlot);
  }

  playKickHit(victimChar = 'itachi', panX = 0, victimSlot = null) {
    this.playNoise(0.18, 0.36, 740, 'lowpass', 0, panX);
    this.playTone(135, 0.19, 'square', 0.21, 34, 0, panX);
    this.playTone(84, 0.23, 'sine', 0.30, 28, 0, panX);
    this.playCharacterVoice(victimChar, 'hurt', panX, victimSlot);
  }

  playUppercutHit(victimChar = 'itachi', panX = 0, victimSlot = null) {
    this.playNoise(0.21, 0.38, 1380, 'bandpass', 0, panX);
    this.playTone(150, 0.21, 'sawtooth', 0.25, 330, 0, panX);
    this.playTone(90, 0.25, 'sine', 0.30, 30, 0, panX);
    this.playCharacterVoice(victimChar, 'hurt', panX, victimSlot);
  }

  playSpecialCast(charId = 'naruto', panX = 0, slotKey = null) {
    this.playTone(260, 0.28, 'sawtooth', 0.17, 860, 0, panX);
    this.playTone(440, 0.26, 'triangle', 0.14, 1080, 0.04, panX);
    this.playNoise(0.24, 0.20, 1850, 'bandpass', 0, panX);
    this.playCharacterVoice(charId, 'special', panX, slotKey);
  }

  playSpecialHit(victimChar = 'itachi', panX = 0, victimSlot = null) {
    this.playNoise(0.32, 0.42, 640, 'lowpass', 0, panX);
    this.playTone(235, 0.28, 'sawtooth', 0.28, 34, 0, panX);
    this.playTone(88, 0.36, 'sine', 0.34, 24, 0, panX);
    this.playTone(660, 0.22, 'triangle', 0.16, 150, 0.045, panX);
    this.playCharacterVoice(victimChar, 'hurt', panX, victimSlot);
  }

  playBlock(defenderChar = 'itachi', panX = 0, defenderSlot = null) {
    this.playTone(560, 0.10, 'square', 0.16, 210, 0, panX);
    this.playTone(920, 0.09, 'triangle', 0.11, 440, 0, panX);
    this.playNoise(0.08, 0.18, 2200, 'bandpass', 0, panX);
    this.playCharacterVoice(defenderChar, 'guard', panX, defenderSlot);
  }

  playClash(panX = 0) {
    this.playTone(1160, 0.22, 'triangle', 0.22, 620, 0, panX);
    this.playTone(760, 0.19, 'square', 0.15, 390, 0, panX);
    this.playNoise(0.15, 0.26, 2500, 'bandpass', 0, panX);
  }

  playWallSlam(victimChar = 'itachi', panX = 0, victimSlot = null) {
    this.playNoise(0.24, 0.34, 340, 'lowpass', 0, panX);
    this.playTone(98, 0.26, 'sine', 0.32, 26, 0, panX);
    this.playCharacterVoice(victimChar, 'hurt', panX, victimSlot);
  }

  playCombo(hits, panX = 0) {
    const base = Math.min(987, 460 + hits * 78);
    this.playTone(base, 0.11, 'triangle', 0.12, base * 1.25, 0, panX);
  }

  playRoundStart() {
    this.playNoise(0.14, 0.14, 420, 'lowpass');
    this.playCustomClip('start', 0.98, ['kill', 'win']);
  }

  playFightGo() {
    this.playTone(196, 0.24, 'sawtooth', 0.16, 185);
    this.playTone(587.33, 0.24, 'triangle', 0.17, 880);
    this.playNoise(0.14, 0.16, 1100, 'bandpass');
  }

  playKO(loserChar = 'itachi', panX = 0, loserSlot = null) {
    this.playNoise(0.32, 0.28, 420, 'lowpass', 0, panX);
    this.playTone(150, 0.36, 'sawtooth', 0.22, 28, 0, panX);
    this.playCharacterVoice(loserChar, 'ko', panX, loserSlot);
    this.playCustomClip('kill', 1.0, ['start']);
  }

  playVictory(winnerChar = 'naruto', panX = 0, winnerSlot = null) {
    this.playCustomClip('win', 1.0, ['start', 'kill']);
    this.playCharacterVoice(winnerChar, 'victory', panX, winnerSlot);
  }

  playSwitch() {
    this.playTone(420, 0.08, 'sine', 0.10, 620);
  }
}

export const sound = new SoundEngine();
