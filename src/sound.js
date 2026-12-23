// Web Audio API spatial/positional sound engine for Shadow Arena
// Features:
//  - Dedicated mix buses (sfx, voice, ambience, events) into master + compressor
//  - HRTF PannerNode (inverse distance rolloff) + camera Listener sync
//  - Surface-aware footsteps & landings (concrete, wood, grass, gravel) + cloth/armor gear rustles
//  - Pre-rendered 4-variant natural formant/breath vocal pools (zero robotic TTS)
//  - Ambient wind/courtyard bed with smooth crossfading (Light <-> Shadow mode)
//  - Manifest hook (./assets/sfx_manifest.json) preserving sfx_start.mp3 & sfx_win.mp3

const VOICE_PROFILES = {
  naruto: { basePitch: 162, f1: 700, f2: 1280, f3: 2550, breath: 0.42, rasp: 0.25, gear: 'cloth' },
  itachi: { basePitch: 118, f1: 520, f2: 1080, f3: 2280, breath: 0.48, rasp: 0.30, gear: 'cloak' },
  zyrethia: { basePitch: 198, f1: 760, f2: 1620, f3: 2820, breath: 0.45, rasp: 0.22, gear: 'blade' },
  doom: { basePitch: 74, f1: 390, f2: 860, f3: 1920, breath: 0.36, rasp: 0.56, gear: 'armor' },
};

const BUS_DEFAULTS = {
  sfx: 0.88,
  voice: 0.92,
  ambience: 0.34,
  events: 0.94,
};

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function makeSeededRng(seed) {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

class SoundEngine {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.compressor = null;
    this.buses = {};
    this.busGains = { ...BUS_DEFAULTS };
    this._noiseBuffer = null;
    this._enabled = true;
    this._listeners = new Set();
    this._cooldowns = new Map();
    this._decodedBuffers = new Map();
    this._surfacePools = new Map();
    this._vocalPools = new Map();
    this._manifest = null;
    this._manifestPromise = null;
    this._activeEventSources = [];
    this._fallbackAudios = {};
    this._ambience = null;
    this._ambienceActive = false;
    this._shadowMode = false;
  }

  get enabled() {
    return this._enabled;
  }

  get sfxEnabled() {
    return this._enabled;
  }

  get muted() {
    return !this._enabled;
  }

  onChange(fn) {
    this._listeners.add(fn);
    return () => this._listeners.delete(fn);
  }

  _emit() {
    for (const fn of this._listeners) {
      try {
        fn({ enabled: this._enabled, buses: { ...this.busGains } });
      } catch {
        // ignore listener failure
      }
    }
  }

  _canPlay(key, minGapSec = 0.045) {
    if (!this.ctx) return true;
    const now = this.ctx.currentTime;
    const prev = this._cooldowns.get(key) ?? -999;
    if (now - prev < minGapSec) return false;
    this._cooldowns.set(key, now);
    return true;
  }

  _ensure() {
    if (typeof window === 'undefined') return null;
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;

    if (!this.ctx) {
      this.ctx = new Ctx();
      this.compressor = this.ctx.createDynamicsCompressor();
      this.compressor.threshold.value = -13;
      this.compressor.knee.value = 18;
      this.compressor.ratio.value = 6.5;
      this.compressor.attack.value = 0.002;
      this.compressor.release.value = 0.16;

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this._enabled ? 0.88 : 0.0;
      this.masterGain.connect(this.compressor);
      this.compressor.connect(this.ctx.destination);

      for (const [name, level] of Object.entries(this.busGains)) {
        const g = this.ctx.createGain();
        g.gain.value = level;
        g.connect(this.masterGain);
        this.buses[name] = g;
      }

      // Default listener oriented looking toward arena -Z / +Z
      this.updateListener({ x: 0, y: 2.3, z: 9.8 }, { x: 0, y: 1.3, z: 0 });

      // 2.5s white noise buffer for synth layers
      const len = Math.floor(this.ctx.sampleRate * 2.5);
      this._noiseBuffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = this._noiseBuffer.getChannelData(0);
      const rng = makeSeededRng(7331);
      for (let i = 0; i < len; i++) {
        data[i] = rng() * 2 - 1;
      }

      this._buildSurfacePools();
      this.loadManifest('./assets/sfx_manifest.json');
      if (this._ambienceActive) this._startAmbienceNodes();
    }

    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  unlock() {
    this._ensure();
    this.loadManifest('./assets/sfx_manifest.json');
  }

  setBusGain(busName, value) {
    const v = clamp(Number(value) || 0, 0, 1.5);
    this.busGains[busName] = v;
    const node = this.buses[busName];
    if (node && this.ctx) {
      node.gain.setTargetAtTime(v, this.ctx.currentTime, 0.03);
    }
    this._emit();
  }

  setMuted(muted) {
    this.setSfxEnabled(!muted);
  }

  toggleSfx() {
    this.setSfxEnabled(!this._enabled);
    return this._enabled;
  }

  setSfxEnabled(val) {
    this._enabled = Boolean(val);
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this._enabled ? 0.88 : 0.0, this.ctx.currentTime, 0.025);
    }
    if (!this._enabled) {
      this.stopClips(0.05);
    }
    this._emit();
  }

  updateListener(pos, lookAt) {
    const ctx = this.ctx;
    if (!ctx || !ctx.listener) return;
    const l = ctx.listener;
    const px = pos?.x ?? 0;
    const py = pos?.y ?? 2.3;
    const pz = pos?.z ?? 9.8;
    const tx = lookAt?.x ?? 0;
    const ty = lookAt?.y ?? 1.3;
    const tz = lookAt?.z ?? 0;
    const dx = tx - px;
    const dy = ty - py;
    const dz = tz - pz;
    const dLen = Math.hypot(dx, dy, dz) || 1;
    const fx = dx / dLen;
    const fy = dy / dLen;
    const fz = dz / dLen;
    const now = ctx.currentTime;

    if (l.positionX) {
      l.positionX.setValueAtTime(px, now);
      l.positionY.setValueAtTime(py, now);
      l.positionZ.setValueAtTime(pz, now);
      l.forwardX.setValueAtTime(fx, now);
      l.forwardY.setValueAtTime(fy, now);
      l.forwardZ.setValueAtTime(fz, now);
      l.upX.setValueAtTime(0, now);
      l.upY.setValueAtTime(1, now);
      l.upZ.setValueAtTime(0, now);
    } else if (l.setPosition) {
      l.setPosition(px, py, pz);
      l.setOrientation(fx, fy, fz, 0, 1, 0);
    }
  }

  _spatialNode(posOrPan = 0, busName = 'sfx') {
    const ctx = this._ensure();
    const dest = this.buses[busName] || this.masterGain;
    let x = 0;
    let y = 1.0;
    let z = 0;
    if (typeof posOrPan === 'number') {
      x = clamp(posOrPan, -1.5, 1.5) * 4.8;
    } else if (posOrPan && typeof posOrPan === 'object') {
      x = Number(posOrPan.x) || 0;
      y = Number(posOrPan.y) || 0.8;
      z = Number(posOrPan.z) || 0;
    }

    if (ctx.createPanner) {
      const p = ctx.createPanner();
      p.panningModel = 'HRTF';
      p.distanceModel = 'inverse';
      p.refDistance = 3.8;
      p.maxDistance = 42;
      p.rolloffFactor = 1.15;
      p.coneInnerAngle = 360;
      const now = ctx.currentTime;
      if (p.positionX) {
        p.positionX.setValueAtTime(x, now);
        p.positionY.setValueAtTime(y, now);
        p.positionZ.setValueAtTime(z, now);
      } else if (p.setPosition) {
        p.setPosition(x, y, z);
      }
      p.connect(dest);
      return p;
    }

    const sp = ctx.createStereoPanner();
    sp.pan.value = clamp(x / 5.5, -0.92, 0.92);
    sp.connect(dest);
    return sp;
  }

  // ---------------------------------------------------------------------------
  // Manifest Loader & Pre-decoded Event Audio (zero 404s)
  // ---------------------------------------------------------------------------
  async loadManifest(url = './assets/sfx_manifest.json') {
    if (this._manifestPromise) return this._manifestPromise;
    this._manifestPromise = (async () => {
      try {
        const res = await fetch(url);
        if (!res.ok) return null;
        this._manifest = await res.json();
        const urls = [];
        if (this._manifest?.events?.start) urls.push(this._manifest.events.start);
        if (this._manifest?.events?.win) urls.push(this._manifest.events.win);
        for (const group of ['ambience', 'surfaces', 'vocals']) {
          const obj = this._manifest?.[group];
          if (!obj) continue;
          for (const list of Object.values(obj)) {
            if (Array.isArray(list)) urls.push(...list);
          }
        }
        await Promise.all(urls.map((u) => this._decodeUrl(u)));
        return this._manifest;
      } catch {
        return null;
      }
    })();
    return this._manifestPromise;
  }

  async _decodeUrl(url) {
    if (!url || this._decodedBuffers.has(url)) return this._decodedBuffers.get(url) || null;
    const ctx = this._ensure();
    if (!ctx) return null;
    try {
      const res = await fetch(url);
      if (!res.ok) return null;
      const arr = await res.arrayBuffer();
      const buf = await ctx.decodeAudioData(arr);
      this._decodedBuffers.set(url, buf);
      return buf;
    } catch {
      return null;
    }
  }

  getStats() {
    return {
      initialized: Boolean(this.ctx),
      state: this.ctx?.state || 'uninitialized',
      muted: !this._enabled,
      buses: Object.keys(this.buses),
      busGains: { ...this.busGains },
      decodedUrls: Array.from(this._decodedBuffers.keys()),
      surfacePools: Array.from(this._surfacePools.keys()),
      vocalPools: this._vocalPools.size,
      ambienceActive: this._ambienceActive,
      manifestLoaded: Boolean(this._manifest),
    };
  }

  // ---------------------------------------------------------------------------
  // Ambient Courtyard / Shadow Wind Bed (smooth crossfading)
  // ---------------------------------------------------------------------------
  _startAmbienceNodes() {
    const ctx = this.ctx;
    if (!ctx || this._ambience) return;
    const src = ctx.createBufferSource();
    src.buffer = this._noiseBuffer;
    src.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = this._shadowMode ? 240 : 420;
    filter.Q.value = this._shadowMode ? 1.6 : 0.9;

    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.frequency.value = 0.14;
    lfoGain.gain.value = 95;
    lfo.connect(lfoGain);
    lfoGain.connect(filter.frequency);

    const airGain = ctx.createGain();
    airGain.gain.value = 0.0001;

    src.connect(filter);
    filter.connect(airGain);
    airGain.connect(this.buses.ambience || this.masterGain);
    src.start();
    lfo.start();
    this._ambience = { src, filter, lfo, airGain };
  }

  setAmbienceActive(active, shadowMode = false) {
    this._ambienceActive = Boolean(active);
    this._shadowMode = Boolean(shadowMode);
    if (!this.ctx) return;
    if (this._ambienceActive && !this._ambience) {
      this._startAmbienceNodes();
    }
    if (!this._ambience) return;
    const now = this.ctx.currentTime;
    const targetGain = this._ambienceActive ? (this._shadowMode ? 0.24 : 0.15) : 0.0001;
    const targetFreq = this._shadowMode ? 235 : 440;
    this._ambience.airGain.gain.setTargetAtTime(targetGain, now, 0.45);
    this._ambience.filter.frequency.setTargetAtTime(targetFreq, now, 0.55);
    this._ambience.filter.Q.setTargetAtTime(this._shadowMode ? 1.75 : 0.85, now, 0.55);
  }

  // ---------------------------------------------------------------------------
  // Surface-Aware Footstep & Landing Variation Buffer Pools
  // ---------------------------------------------------------------------------
  _buildSurfacePools() {
    const ctx = this.ctx;
    if (!ctx) return;
    const sr = ctx.sampleRate;
    const surfaces = ['concrete', 'wood', 'grass', 'gravel'];

    for (const surface of surfaces) {
      const variants = [];
      for (let v = 0; v < 4; v++) {
        const dur = surface === 'gravel' ? 0.16 : surface === 'grass' ? 0.14 : 0.12;
        const n = Math.floor(sr * dur);
        const buf = ctx.createBuffer(1, n, sr);
        const ch = buf.getChannelData(0);
        const rng = makeSeededRng(1000 + surfaces.indexOf(surface) * 97 + v * 31);
        let lp = 0;
        let bp = 0;

        // Pre-seed gravel micro-pebble impulse timings
        const pebbles = [];
        if (surface === 'gravel') {
          for (let k = 0; k < 10; k++) {
            pebbles.push(Math.floor((0.005 + rng() * 0.11) * sr));
          }
        }

        for (let i = 0; i < n; i++) {
          const t = i / sr;
          const noise = rng() * 2 - 1;
          lp += 0.18 * (noise - lp);
          bp += 0.38 * ((noise - lp) - bp);

          let sample = 0;
          if (surface === 'concrete') {
            const heel = Math.sin(Math.PI * 2 * (135 - t * 380) * t) * Math.exp(-t * 48) * 0.55;
            const grit = bp * Math.exp(-t * 58) * 0.38;
            sample = heel + grit;
          } else if (surface === 'wood') {
            const hollow = Math.sin(Math.PI * 2 * (108 + v * 9) * t) * Math.exp(-t * 28) * 0.65;
            const knock = Math.sin(Math.PI * 2 * (238 - t * 400) * t) * Math.exp(-t * 46) * 0.32;
            const grain = lp * Math.exp(-t * 40) * 0.25;
            sample = hollow + knock + grain;
          } else if (surface === 'grass') {
            const swishEnv = Math.sin(clamp(t / 0.12, 0, 1) * Math.PI) * Math.exp(-t * 14);
            const turf = Math.sin(Math.PI * 2 * 78 * t) * Math.exp(-t * 34) * 0.22;
            sample = bp * swishEnv * 0.62 + turf;
          } else {
            // Crushed gravel scatter
            let peb = 0;
            for (const pIdx of pebbles) {
              const dt = i - pIdx;
              if (dt >= 0 && dt < 220) {
                peb += Math.sin(dt * 0.55) * Math.exp(-dt * 0.032) * 0.48;
              }
            }
            const crunch = (noise - lp) * Math.exp(-t * 22) * 0.34;
            sample = peb + crunch + Math.sin(Math.PI * 2 * 92 * t) * Math.exp(-t * 38) * 0.22;
          }
          ch[i] = clamp(sample, -0.95, 0.95);
        }
        variants.push(buf);
      }
      this._surfacePools.set(surface, variants);
    }
  }

  playClothRustle(charId = 'naruto', posOrPan = 0, intensity = 0.35, slotKey = 'p1') {
    if (!this._enabled || !this._canPlay(`cloth:${slotKey}`, 0.09)) return;
    const ctx = this._ensure();
    if (!ctx || !this._noiseBuffer) return;

    const prof = VOICE_PROFILES[charId] || VOICE_PROFILES.naruto;
    const out = this._spatialNode(posOrPan, 'sfx');
    const now = ctx.currentTime;

    const n = ctx.createBufferSource();
    n.buffer = this._noiseBuffer;
    n.playbackRate.value = 0.9 + Math.random() * 0.22;

    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.setValueAtTime(prof.gear === 'armor' ? 1950 : prof.gear === 'blade' ? 2400 : 1250, now);
    f.Q.value = prof.gear === 'armor' ? 2.8 : 1.1;

    const g = ctx.createGain();
    const peak = clamp(intensity * (prof.gear === 'cloak' ? 0.16 : 0.11), 0.02, 0.20);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(peak, now + 0.025);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.15);

    n.connect(f);
    f.connect(g);
    g.connect(out);
    n.start(now, Math.random() * 1.4, 0.17);

    // Subtle metallic clasp chink for armored / bladed characters
    if (prof.gear === 'armor' || prof.gear === 'blade') {
      const o = ctx.createOscillator();
      const og = ctx.createGain();
      o.type = 'triangle';
      o.frequency.value = prof.gear === 'armor' ? 680 + Math.random() * 140 : 1480 + Math.random() * 240;
      og.gain.setValueAtTime(0.025, now);
      og.gain.exponentialRampToValueAtTime(0.0001, now + 0.045);
      o.connect(og);
      og.connect(out);
      o.start(now);
      o.stop(now + 0.05);
    }
  }

  playFootstep(charId = 'naruto', posOrPan = 0, running = false, slotKey = 'p1', surface = 'concrete') {
    if (!this._enabled || !this._canPlay(`step:${slotKey}`, running ? 0.16 : 0.24)) return;
    const ctx = this._ensure();
    if (!ctx) return;

    const key = this._surfacePools.has(surface) ? surface : 'concrete';
    const pool = this._surfacePools.get(key);
    if (!pool || !pool.length) return;
    const buf = pool[Math.floor(Math.random() * pool.length)];

    const out = this._spatialNode(posOrPan, 'sfx');
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = (running ? 1.05 : 0.96) * (0.91 + Math.random() * 0.18);

    const g = ctx.createGain();
    g.gain.value = (charId === 'doom' ? 0.56 : 0.38) * (running ? 1.15 : 0.88);
    src.connect(g);
    g.connect(out);
    src.start();

    this.playClothRustle(charId, posOrPan, running ? 0.72 : 0.38, slotKey);
  }

  playLand(posOrPan = 0, impactSpeed = 4.0, surface = 'concrete', charId = 'naruto', slotKey = 'p1') {
    if (!this._enabled || !this._canPlay(`land:${slotKey}`, 0.09)) return;
    const ctx = this._ensure();
    if (!ctx) return;

    const strength = clamp((impactSpeed - 1.5) / 7.5, 0.28, 1.0);
    const key = this._surfacePools.has(surface) ? surface : 'concrete';
    const pool = this._surfacePools.get(key);
    const out = this._spatialNode(posOrPan, 'sfx');
    const now = ctx.currentTime;

    // Two offset footsteps + sub-bass weight thud
    if (pool && pool.length) {
      for (let i = 0; i < 2; i++) {
        const s = ctx.createBufferSource();
        s.buffer = pool[Math.floor(Math.random() * pool.length)];
        s.playbackRate.value = 0.82 + Math.random() * 0.14;
        const g = ctx.createGain();
        g.gain.value = (charId === 'doom' ? 0.65 : 0.45) * strength;
        s.connect(g);
        g.connect(out);
        s.start(now + i * 0.028);
      }
    }

    const thud = ctx.createOscillator();
    const tg = ctx.createGain();
    thud.type = 'sine';
    thud.frequency.setValueAtTime(110, now);
    thud.frequency.exponentialRampToValueAtTime(36, now + 0.14);
    tg.gain.setValueAtTime(0.32 * strength, now);
    tg.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
    thud.connect(tg);
    tg.connect(out);
    thud.start(now);
    thud.stop(now + 0.17);

    this.playClothRustle(charId, posOrPan, strength * 0.85, slotKey);
    if (impactSpeed > 6.5) {
      this.playCharacterVoice(charId, 'effort', posOrPan, slotKey);
    }
  }

  playPropHit(speed = 3.0, posOrPan = 0, propKind = 'cone') {
    if (!this._enabled || !this._canPlay(`prop:${propKind}`, 0.07)) return;
    const ctx = this._ensure();
    if (!ctx) return;

    const strength = clamp(speed / 9.0, 0.2, 1.0);
    const out = this._spatialNode(posOrPan, 'sfx');
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    if (propKind === 'wood') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(215 + Math.random() * 40, now);
      osc.frequency.exponentialRampToValueAtTime(88, now + 0.13);
    } else {
      // Hollow PVC safety cone clatter
      osc.type = 'sine';
      osc.frequency.setValueAtTime(340 + Math.random() * 60, now);
      osc.frequency.exponentialRampToValueAtTime(170, now + 0.11);
    }
    g.gain.setValueAtTime(0.24 * strength, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);
    osc.connect(g);
    g.connect(out);
    osc.start(now);
    osc.stop(now + 0.15);
  }

  // ---------------------------------------------------------------------------
  // Pre-rendered Multi-Variant Organic Formant/Breath Vocal Pool (zero TTS)
  // ---------------------------------------------------------------------------
  _getVocalPool(charId, kind) {
    const key = `${charId}:${kind}`;
    if (this._vocalPools.has(key)) return this._vocalPools.get(key);
    const ctx = this.ctx;
    if (!ctx) return null;

    const p = VOICE_PROFILES[charId] || VOICE_PROFILES.naruto;
    const sr = ctx.sampleRate;
    const dur = kind === 'ko' ? 0.62 : kind === 'win' ? 0.48 : kind === 'heavy' ? 0.28 : kind === 'hurt' ? 0.30 : 0.19;
    const n = Math.floor(sr * dur);
    const pool = [];

    for (let v = 0; v < 4; v++) {
      const buf = ctx.createBuffer(1, n, sr);
      const ch = buf.getChannelData(0);
      const rng = makeSeededRng(4200 + v * 137 + charId.length * 19 + kind.charCodeAt(0));
      const pVar = p.basePitch * (0.93 + v * 0.045);

      let phase = 0;
      let y1a = 0; let y1b = 0;
      let y2a = 0; let y2b = 0;
      let y3a = 0; let y3b = 0;

      const f1Base = kind === 'hurt' ? p.f1 * 1.15 : kind === 'ko' ? p.f1 * 0.85 : p.f1;
      const f2Base = kind === 'heavy' ? p.f2 * 1.12 : kind === 'guard' ? p.f2 * 0.82 : p.f2;

      for (let i = 0; i < n; i++) {
        const t = i / sr;
        const u = t / dur;
        // Natural pitch contour per vocal intent
        let pitch = pVar;
        if (kind === 'effort') pitch = pVar * (1.06 + 0.16 * (1 - u));
        else if (kind === 'heavy') pitch = pVar * (1.28 - 0.34 * u);
        else if (kind === 'hurt') pitch = pVar * (1.35 - 0.55 * Math.pow(u, 0.8));
        else if (kind === 'ko') pitch = pVar * (1.18 * Math.exp(-u * 1.15));
        else if (kind === 'dash' || kind === 'guard') pitch = pVar * (1.02 - 0.12 * u);
        else if (kind === 'win') pitch = pVar * (0.98 + 0.24 * Math.sin(u * Math.PI));

        // Subtle glottal jitter + shimmer
        pitch *= 1 + (rng() - 0.5) * 0.015;
        phase += pitch / sr;
        if (phase >= 1) phase -= 1;

        // Glottal pulse (Rosenberg-like soft rounded waveform)
        const glottal = phase < 0.45 ? Math.sin((phase / 0.45) * Math.PI) : -0.18 * Math.sin(((phase - 0.45) / 0.55) * Math.PI);
        const breath = (rng() * 2 - 1) * p.breath * (kind === 'dash' ? 1.4 : 0.75);
        const rasp = (phase < 0.12 ? 0.35 : 0.0) * p.rasp * (rng() * 2 - 1);
        const srcSig = glottal + breath + rasp;

        // Three parallel 2-pole vocal tract formant resonators
        const d1 = 2 * Math.cos((Math.PI * 2 * (f1Base * (1 - 0.14 * u))) / sr);
        const d2 = 2 * Math.cos((Math.PI * 2 * (f2Base * (1 - 0.10 * u))) / sr);
        const d3 = 2 * Math.cos((Math.PI * 2 * p.f3) / sr);
        const r1 = 0.935; const r2 = 0.92; const r3 = 0.90;

        const out1 = srcSig * 0.16 + r1 * d1 * y1a - r1 * r1 * y1b;
        y1b = y1a; y1a = out1;
        const out2 = srcSig * 0.10 + r2 * d2 * y2a - r2 * r2 * y2b;
        y2b = y2a; y2a = out2;
        const out3 = srcSig * 0.04 + r3 * d3 * y3a - r3 * r3 * y3b;
        y3b = y3a; y3a = out3;

        const atk = clamp(t / 0.022, 0, 1);
        const rel = clamp((dur - t) / (dur * 0.42), 0, 1);
        const env = atk * Math.pow(rel, 1.35);
        ch[i] = clamp((out1 + out2 * 0.72 + out3 * 0.4) * env, -0.92, 0.92);
      }
      pool.push(buf);
    }
    this._vocalPools.set(key, pool);
    return pool;
  }

  playCharacterVoice(charId = 'naruto', kind = 'effort', posOrPan = 0, slotKey = 'p1') {
    if (!this._enabled) return;
    const cd = kind === 'ko' || kind === 'win' ? 0.35 : 0.14;
    if (!this._canPlay(`voice:${slotKey}:${kind}`, cd)) return;

    const ctx = this._ensure();
    if (!ctx) return;

    const pool = this._getVocalPool(charId, kind);
    if (!pool || !pool.length) return;
    const buf = pool[Math.floor(Math.random() * pool.length)];

    const out = this._spatialNode(posOrPan, 'voice');
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = 0.94 + Math.random() * 0.12;

    const g = ctx.createGain();
    g.gain.value = kind === 'ko' ? 0.92 : kind === 'hurt' ? 0.80 : 0.72;
    src.connect(g);
    g.connect(out);
    src.start();
  }

  // ---------------------------------------------------------------------------
  // Combat Foley & Impacts
  // ---------------------------------------------------------------------------
  playDash(charId = 'naruto', posOrPan = 0, slotKey = 'p1') {
    if (!this._enabled || !this._canPlay(`dash:${slotKey}`, 0.10)) return;
    const ctx = this._ensure();
    if (!ctx) return;
    const out = this._spatialNode(posOrPan, 'sfx');
    const now = ctx.currentTime;

    const noise = ctx.createBufferSource();
    noise.buffer = this._noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1250, now);
    bp.frequency.exponentialRampToValueAtTime(240, now + 0.18);
    bp.Q.value = 1.7;

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.exponentialRampToValueAtTime(0.28, now + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.20);
    noise.connect(bp);
    bp.connect(g);
    g.connect(out);
    noise.start(now, Math.random() * 1.2, 0.22);

    this.playClothRustle(charId, posOrPan, 0.95, slotKey);
    this.playCharacterVoice(charId, 'dash', posOrPan, slotKey);
  }

  playJump(charId = 'naruto', posOrPan = 0, slotKey = 'p1', surface = 'concrete') {
    if (!this._enabled || !this._canPlay(`jump:${slotKey}`, 0.12)) return;
    const ctx = this._ensure();
    if (!ctx) return;
    const out = this._spatialNode(posOrPan, 'sfx');
    const now = ctx.currentTime;

    // Push-off surface scuff
    const pool = this._surfacePools.get(surface) || this._surfacePools.get('concrete');
    if (pool && pool.length) {
      const s = ctx.createBufferSource();
      s.buffer = pool[0];
      s.playbackRate.value = 1.15;
      const sg = ctx.createGain();
      sg.gain.value = 0.36;
      s.connect(sg);
      sg.connect(out);
      s.start(now);
    }

    const noise = ctx.createBufferSource();
    noise.buffer = this._noiseBuffer;
    const hp = ctx.createBiquadFilter();
    hp.type = 'bandpass';
    hp.frequency.setValueAtTime(420, now);
    hp.frequency.exponentialRampToValueAtTime(1150, now + 0.12);
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.14, now);
    ng.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);
    noise.connect(hp);
    hp.connect(ng);
    ng.connect(out);
    noise.start(now, Math.random() * 1.5, 0.15);

    this.playClothRustle(charId, posOrPan, 0.65, slotKey);
    this.playCharacterVoice(charId, 'effort', posOrPan, slotKey);
  }

  playBounce(posOrPan = 0, impactSpeed = 3.5) {
    this.playLand(posOrPan, impactSpeed, 'concrete', 'naruto', 'bounce');
  }

  playWhoosh(charId = 'naruto', posOrPan = 0, heavy = false, slotKey = 'p1') {
    if (!this._enabled || !this._canPlay(`whoosh:${slotKey}`, 0.07)) return;
    const ctx = this._ensure();
    if (!ctx) return;
    const out = this._spatialNode(posOrPan, 'sfx');
    const now = ctx.currentTime;

    const dur = heavy ? 0.24 : 0.16;
    const n = ctx.createBufferSource();
    n.buffer = this._noiseBuffer;
    n.playbackRate.value = 0.92 + Math.random() * 0.16;

    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.setValueAtTime(heavy ? 540 : 880, now);
    f.frequency.exponentialRampToValueAtTime(heavy ? 140 : 280, now + dur);
    f.Q.value = heavy ? 1.5 : 2.1;

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.exponentialRampToValueAtTime(heavy ? 0.36 : 0.22, now + 0.028);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    n.connect(f);
    f.connect(g);
    g.connect(out);
    n.start(now, Math.random() * 1.5, dur + 0.02);

    this.playClothRustle(charId, posOrPan, heavy ? 0.85 : 0.48, slotKey);
    this.playCharacterVoice(charId, heavy ? 'heavy' : 'effort', posOrPan, slotKey);
  }

  _playImpactBody(posOrPan, heavy = false, crunch = 1.0) {
    const ctx = this._ensure();
    if (!ctx) return;
    const out = this._spatialNode(posOrPan, 'sfx');
    const now = ctx.currentTime;

    const o = ctx.createOscillator();
    const og = ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(heavy ? 145 : 175, now);
    o.frequency.exponentialRampToValueAtTime(34, now + (heavy ? 0.20 : 0.13));
    og.gain.setValueAtTime(heavy ? 0.65 : 0.48, now);
    og.gain.exponentialRampToValueAtTime(0.0001, now + (heavy ? 0.22 : 0.14));
    o.connect(og);
    og.connect(out);
    o.start(now);
    o.stop(now + 0.23);

    const n = ctx.createBufferSource();
    n.buffer = this._noiseBuffer;
    const lp = ctx.createBiquadFilter();
    lp.type = 'bandpass';
    lp.frequency.setValueAtTime(heavy ? 1200 : 1700, now);
    lp.Q.value = 0.85;
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.32 * crunch, now);
    ng.gain.exponentialRampToValueAtTime(0.0001, now + (heavy ? 0.14 : 0.09));
    n.connect(lp);
    lp.connect(ng);
    ng.connect(out);
    n.start(now, Math.random() * 1.4, 0.16);
  }

  playPunchHit(victimChar = 'naruto', posOrPan = 0, victimSlot = 'p2') {
    if (!this._enabled || !this._canPlay(`hit:${victimSlot}`, 0.045)) return;
    this._playImpactBody(posOrPan, false, 1.0);
    this.playClothRustle(victimChar, posOrPan, 0.7, victimSlot);
    this.playCharacterVoice(victimChar, 'hurt', posOrPan, victimSlot);
  }

  playKickHit(victimChar = 'naruto', posOrPan = 0, victimSlot = 'p2') {
    if (!this._enabled || !this._canPlay(`hit:${victimSlot}`, 0.045)) return;
    this._playImpactBody(posOrPan, true, 1.15);
    this.playClothRustle(victimChar, posOrPan, 0.9, victimSlot);
    this.playCharacterVoice(victimChar, 'hurt', posOrPan, victimSlot);
  }

  playUppercutHit(victimChar = 'naruto', posOrPan = 0, victimSlot = 'p2') {
    if (!this._enabled || !this._canPlay(`hit:${victimSlot}`, 0.05)) return;
    this._playImpactBody(posOrPan, true, 1.28);
    this.playCharacterVoice(victimChar, 'hurt', posOrPan, victimSlot);
  }

  playSpecialCast(charId = 'naruto', posOrPan = 0, slotKey = 'p1') {
    if (!this._enabled || !this._canPlay(`cast:${slotKey}`, 0.15)) return;
    const ctx = this._ensure();
    if (!ctx) return;
    const out = this._spatialNode(posOrPan, 'sfx');
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = charId === 'doom' ? 'sawtooth' : 'triangle';
    osc.frequency.setValueAtTime(charId === 'doom' ? 140 : 280, now);
    osc.frequency.exponentialRampToValueAtTime(charId === 'doom' ? 320 : 620, now + 0.24);
    g.gain.setValueAtTime(0.001, now);
    g.gain.exponentialRampToValueAtTime(0.18, now + 0.06);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.26);
    osc.connect(g);
    g.connect(out);
    osc.start(now);
    osc.stop(now + 0.27);

    this.playCharacterVoice(charId, 'heavy', posOrPan, slotKey);
  }

  playSpecialHit(victimChar = 'naruto', posOrPan = 0, victimSlot = 'p2') {
    if (!this._enabled || !this._canPlay(`sp_hit:${victimSlot}`, 0.06)) return;
    this._playImpactBody(posOrPan, true, 1.4);
    this.playClothRustle(victimChar, posOrPan, 1.0, victimSlot);
    this.playCharacterVoice(victimChar, 'hurt', posOrPan, victimSlot);
  }

  playBlock(defenderChar = 'naruto', posOrPan = 0, defenderSlot = 'p2') {
    if (!this._enabled || !this._canPlay(`blk:${defenderSlot}`, 0.045)) return;
    const ctx = this._ensure();
    if (!ctx) return;
    const out = this._spatialNode(posOrPan, 'sfx');
    const now = ctx.currentTime;

    const isArmored = defenderChar === 'doom' || defenderChar === 'zyrethia';
    const f1 = isArmored ? 760 : 340;
    const f2 = isArmored ? 1480 : 540;
    for (const freq of [f1, f2]) {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = isArmored ? 'triangle' : 'sine';
      o.frequency.setValueAtTime(freq, now);
      o.frequency.exponentialRampToValueAtTime(freq * 0.62, now + 0.08);
      g.gain.setValueAtTime(0.14, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);
      o.connect(g);
      g.connect(out);
      o.start(now);
      o.stop(now + 0.095);
    }

    this.playCharacterVoice(defenderChar, 'guard', posOrPan, defenderSlot);
  }

  playClash(posOrPan = 0) {
    if (!this._enabled || !this._canPlay('clash', 0.09)) return;
    const ctx = this._ensure();
    if (!ctx) return;
    const out = this._spatialNode(posOrPan, 'sfx');
    const now = ctx.currentTime;

    for (const freq of [1380, 2120]) {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'triangle';
      o.frequency.setValueAtTime(freq, now);
      o.frequency.exponentialRampToValueAtTime(freq * 0.45, now + 0.22);
      g.gain.setValueAtTime(0.18, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.23);
      o.connect(g);
      g.connect(out);
      o.start(now);
      o.stop(now + 0.24);
    }
  }

  playWallSlam(victimChar = 'naruto', posOrPan = 0, victimSlot = 'p2') {
    if (!this._enabled || !this._canPlay(`wall:${victimSlot}`, 0.14)) return;
    this._playImpactBody(posOrPan, true, 1.35);
    this.playCharacterVoice(victimChar, 'hurt', posOrPan, victimSlot);
  }

  playCombo(hits = 2, posOrPan = 0) {
    if (!this._enabled || !this._canPlay('combo', 0.10)) return;
    const ctx = this._ensure();
    if (!ctx) return;
    const out = this._spatialNode(posOrPan, 'sfx');
    const now = ctx.currentTime;

    const base = 360 + Math.min(hits, 6) * 55;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(base, now);
    o.frequency.exponentialRampToValueAtTime(base * 1.18, now + 0.08);
    g.gain.setValueAtTime(0.06, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);
    o.connect(g);
    g.connect(out);
    o.start(now);
    o.stop(now + 0.10);
  }

  // ---------------------------------------------------------------------------
  // Match Event Audio (Start & Win MP3s via Events Bus + Procedural Gong/Chime)
  // ---------------------------------------------------------------------------
  stopClips(fadeSec = 0.08) {
    if (this.ctx) {
      const now = this.ctx.currentTime;
      for (const item of this._activeEventSources) {
        try {
          item.gain.gain.setTargetAtTime(0.0001, now, Math.max(0.01, fadeSec * 0.4));
          item.src.stop(now + fadeSec + 0.04);
        } catch {
          // already stopped
        }
      }
      this._activeEventSources = [];
    }
    for (const a of Object.values(this._fallbackAudios)) {
      try {
        a.pause();
        a.currentTime = 0;
      } catch {
        // ignore
      }
    }
  }

  playCustomClip(key, volume = 0.90) {
    if (!this._enabled) return;
    const url = this._manifest?.events?.[key] || (key === 'start' ? './assets/sfx_start.mp3' : './assets/sfx_win.mp3');
    if (!url) return;
    this.stopClips(0.05);

    const ctx = this._ensure();
    const buf = this._decodedBuffers.get(url);
    if (ctx && buf) {
      try {
        const src = ctx.createBufferSource();
        src.buffer = buf;
        const g = ctx.createGain();
        g.gain.value = volume;
        src.connect(g);
        g.connect(this.buses.events || this.masterGain);
        src.start();
        const rec = { src, gain: g };
        this._activeEventSources.push(rec);
        src.onended = () => {
          this._activeEventSources = this._activeEventSources.filter((x) => x !== rec);
        };
        return;
      } catch {
        // fallback below
      }
    }

    // Fallback HTMLAudioElement while buffer is still decoding
    this._decodeUrl(url);
    try {
      const a = this._fallbackAudios[key] || new Audio(url);
      this._fallbackAudios[key] = a;
      a.currentTime = 0;
      a.volume = clamp(volume, 0, 1);
      a.play().catch(() => {});
    } catch {
      // ignore
    }
  }

  playRoundStart() {
    if (!this._enabled || !this._canPlay('round_start', 0.25)) return;
    this.playCustomClip('start', 0.90);
  }

  playFightGo() {
    if (!this._enabled || !this._canPlay('fight_go', 0.25)) return;
    const ctx = this._ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    const out = this.buses.events || this.masterGain;

    for (const freq of [130, 260, 390]) {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = freq === 130 ? 'sine' : 'triangle';
      o.frequency.setValueAtTime(freq, now);
      g.gain.setValueAtTime(freq === 130 ? 0.22 : 0.10, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.38);
      o.connect(g);
      g.connect(out);
      o.start(now);
      o.stop(now + 0.40);
    }
  }

  playKO(loserChar = 'naruto', posOrPan = 0, loserSlot = 'p2') {
    if (!this._enabled || !this._canPlay('ko', 0.30)) return;
    this._playImpactBody(posOrPan, true, 1.5);
    this.playCharacterVoice(loserChar, 'ko', posOrPan, loserSlot);
  }

  playVictory(winnerChar = 'naruto', posOrPan = 0, winnerSlot = 'p1') {
    if (!this._enabled || !this._canPlay('victory', 0.30)) return;
    this.playCustomClip('win', 0.92);
    this.playCharacterVoice(winnerChar, 'win', posOrPan, winnerSlot);
  }

  playSwitch() {
    if (!this._enabled || !this._canPlay('ui_switch', 0.06)) return;
    const ctx = this._ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(520, now);
    o.frequency.exponentialRampToValueAtTime(760, now + 0.055);
    g.gain.setValueAtTime(0.08, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.065);
    o.connect(g);
    g.connect(this.buses.sfx || this.masterGain);
    o.start(now);
    o.stop(now + 0.07);
  }

  // -------------------------------------------------------------------------
  // 2D Contra Arcade Weapons, Explosions, Powerups & Boss Alert SFX
  // -------------------------------------------------------------------------
  playGunshot(weapon = 'N', pan = 0, slotKey = 'p1') {
    const gap = weapon === 'M' ? 0.045 : weapon === 'L' ? 0.07 : 0.055;
    if (!this._enabled || !this._canPlay(`shot:${slotKey}:${weapon}`, gap)) return;
    const ctx = this._ensure();
    if (!ctx) return;
    const out = this._spatialNode(pan, 'sfx');
    const now = ctx.currentTime;
    const jitter = 0.94 + Math.random() * 0.12;

    if (weapon === 'L') {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(1450 * jitter, now);
      o.frequency.exponentialRampToValueAtTime(210 * jitter, now + 0.14);
      g.gain.setValueAtTime(0.16, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.15);
      o.connect(g);
      g.connect(out);
      o.start(now);
      o.stop(now + 0.16);
      return;
    }

    if (weapon === 'F') {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'triangle';
      o.frequency.setValueAtTime(620 * jitter, now);
      o.frequency.exponentialRampToValueAtTime(160 * jitter, now + 0.18);
      g.gain.setValueAtTime(0.18, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.19);
      o.connect(g);
      g.connect(out);
      o.start(now);
      o.stop(now + 0.2);
      return;
    }

    // Crisp rifle / spread / machine-gun punch + high-pass snap
    const isSpread = weapon === 'S';
    const isHeavy = weapon === 'M';
    const o = ctx.createOscillator();
    const og = ctx.createGain();
    o.type = isSpread ? 'square' : 'triangle';
    o.frequency.setValueAtTime((isSpread ? 360 : isHeavy ? 290 : 420) * jitter, now);
    o.frequency.exponentialRampToValueAtTime(65, now + (isSpread ? 0.11 : 0.075));
    og.gain.setValueAtTime(isSpread ? 0.18 : 0.14, now);
    og.gain.exponentialRampToValueAtTime(0.0001, now + (isSpread ? 0.12 : 0.08));
    o.connect(og);
    og.connect(out);
    o.start(now);
    o.stop(now + 0.125);

    if (this._noiseBuffer) {
      const n = ctx.createBufferSource();
      n.buffer = this._noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(isSpread ? 1650 : 2300, now);
      bp.Q.value = 1.2;
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(isSpread ? 0.24 : 0.17, now);
      ng.gain.exponentialRampToValueAtTime(0.0001, now + (isSpread ? 0.095 : 0.055));
      n.connect(bp);
      bp.connect(ng);
      ng.connect(out);
      n.start(now, Math.random() * 1.4, 0.11);
    }
  }

  playJump(pan = 0, slotKey = 'p1') {
    if (!this._enabled || !this._canPlay(`jump:${slotKey}`, 0.08)) return;
    const ctx = this._ensure();
    if (!ctx) return;
    const out = this._spatialNode(pan, 'sfx');
    const now = ctx.currentTime;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'square';
    o.frequency.setValueAtTime(210, now);
    o.frequency.exponentialRampToValueAtTime(490, now + 0.09);
    g.gain.setValueAtTime(0.065, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.1);
    o.connect(g);
    g.connect(out);
    o.start(now);
    o.stop(now + 0.11);
  }

  playPickup(badge = 'S', pan = 0) {
    if (!this._enabled || !this._canPlay(`pickup:${badge}`, 0.06)) return;
    const ctx = this._ensure();
    if (!ctx) return;
    const out = this._spatialNode(pan, 'events');
    const now = ctx.currentTime;
    const notes = badge === 'B' ? [523, 659, 784, 1046] : [587, 740, 880, 1175];
    notes.forEach((freq, idx) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'square';
      const t = now + idx * 0.045;
      o.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(0.11, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
      o.connect(g);
      g.connect(out);
      o.start(t);
      o.stop(t + 0.095);
    });
  }

  playHitArmor(pan = 0, slotKey = 'enemy') {
    if (!this._enabled || !this._canPlay(`armor:${slotKey}`, 0.04)) return;
    const ctx = this._ensure();
    if (!ctx) return;
    const out = this._spatialNode(pan, 'sfx');
    const now = ctx.currentTime;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'triangle';
    o.frequency.setValueAtTime(980 + Math.random() * 180, now);
    o.frequency.exponentialRampToValueAtTime(340, now + 0.05);
    g.gain.setValueAtTime(0.11, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.055);
    o.connect(g);
    g.connect(out);
    o.start(now);
    o.stop(now + 0.06);
  }

  playExplosion(size = 1.0, pan = 0, key = 'exp') {
    const mult = clamp(size, 0.5, 2.2);
    if (!this._enabled || !this._canPlay(`exp:${key}`, mult > 1.3 ? 0.08 : 0.04)) return;
    const ctx = this._ensure();
    if (!ctx) return;
    const out = this._spatialNode(pan, 'sfx');
    const now = ctx.currentTime;
    const dur = 0.24 * mult;

    const sub = ctx.createOscillator();
    const sg = ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(145 / Math.sqrt(mult), now);
    sub.frequency.exponentialRampToValueAtTime(28, now + dur);
    sg.gain.setValueAtTime(0.32 * Math.min(1.4, mult), now);
    sg.gain.exponentialRampToValueAtTime(0.0001, now + dur + 0.04);
    sub.connect(sg);
    sg.connect(out);
    sub.start(now);
    sub.stop(now + dur + 0.05);

    if (this._noiseBuffer) {
      const n = ctx.createBufferSource();
      n.buffer = this._noiseBuffer;
      n.playbackRate.value = 0.72 + Math.random() * 0.25;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(1100, now);
      lp.frequency.exponentialRampToValueAtTime(160, now + dur);
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.36 * Math.min(1.3, mult), now);
      ng.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      n.connect(lp);
      lp.connect(ng);
      ng.connect(out);
      n.start(now, Math.random() * 1.2, dur + 0.03);
    }
  }

  playBossAlert() {
    if (!this._enabled || !this._canPlay('boss_alert', 0.8)) return;
    const ctx = this._ensure();
    if (!ctx) return;
    const out = this.buses.events || this.masterGain;
    const now = ctx.currentTime;
    for (let i = 0; i < 3; i++) {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      const t = now + i * 0.28;
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(260, t);
      o.frequency.linearRampToValueAtTime(520, t + 0.12);
      o.frequency.linearRampToValueAtTime(240, t + 0.24);
      g.gain.setValueAtTime(0.14, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.25);
      o.connect(g);
      g.connect(out);
      o.start(t);
      o.stop(t + 0.26);
    }
  }

  playFireball(charId = 'naruto', pan = 0, slotKey = 'p1') {
    if (!this._enabled || !this._canPlay(`fb:${slotKey}`, 0.12)) return;
    const ctx = this._ensure();
    if (!ctx) return;
    const out = this._spatialNode(pan, 'sfx');
    const now = ctx.currentTime;

    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = charId === 'doom' ? 'sawtooth' : 'triangle';
    o.frequency.setValueAtTime(charId === 'zyrethia' ? 760 : 540, now);
    o.frequency.exponentialRampToValueAtTime(160, now + 0.22);
    g.gain.setValueAtTime(0.22, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);
    o.connect(g);
    g.connect(out);
    o.start(now);
    o.stop(now + 0.25);

    this.playCharacterVoice(charId, 'effort', pan, slotKey);
  }

  playSuperFlash(charId = 'naruto', pan = 0, slotKey = 'p1') {
    if (!this._enabled || !this._canPlay(`superflash:${slotKey}`, 0.35)) return;
    const ctx = this._ensure();
    if (!ctx) return;
    const out = this.buses.events || this.masterGain;
    const now = ctx.currentTime;

    // Iconic Street Fighter Super Combo Freeze chime
    for (const [freq, delay] of [[523, 0], [784, 0.04], [1046, 0.08], [1568, 0.12]]) {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'sine';
      const t = now + delay;
      o.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(0.16, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.28);
      o.connect(g);
      g.connect(out);
      o.start(t);
      o.stop(t + 0.29);
    }
    this.playCharacterVoice(charId, 'heavy', pan, slotKey);
  }
}

export const sound = new SoundEngine();

export function surfaceAtX(x) {
  const ax = Math.abs(x);
  if (ax <= 3.6) return 'concrete';
  if (ax <= 4.7) return 'wood';
  if (ax <= 5.45) return 'grass';
  return 'gravel';
}
