/** Three.js 3D Arena Fighting Engine — supports 1P vs CPU AI, Local 2P, and Wi-Fi LAN Multiplayer. */

import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { FightInputController } from './controls.js';
import { sound } from './sound.js';

const ARCHETYPES = {
  puffer: {
    id: 'puffer',
    name: 'Officer',
    file: './assets/char_1_puffer.glb',
    moveSpeed: 3.65,
    punchDmg: 10,
    kickDmg: 15,
    specialDmg: 28,
    kickRange: 1.72,
  },
  nehru: {
    id: 'nehru',
    name: 'Magistrate',
    file: './assets/char_2_nehru_vest.glb',
    moveSpeed: 3.45,
    punchDmg: 11,
    kickDmg: 16,
    specialDmg: 30,
    kickRange: 1.84,
  },
};

const ATTACK_SPEC = {
  punch: { total: 0.42, hitStart: 0.11, hitEnd: 0.25, range: 1.48, chip: 2, superGain: 14, hitStun: 0.24, knock: 1.45, lunge: 0.8, clip: 'Punch' },
  kick: { total: 0.56, hitStart: 0.16, hitEnd: 0.34, range: 1.76, chip: 3, superGain: 18, hitStun: 0.32, knock: 2.35, lunge: 1.1, clip: 'Kick' },
  special: { total: 0.78, hitStart: 0.22, hitEnd: 0.48, range: 2.18, chip: 9, superCost: 50, hitStun: 0.48, knock: 4.1, lunge: 5.2, clip: 'Special' },
};

const ARENA = {
  minX: -2.10,
  maxX: 2.10,
  minZ: -18.2,
  maxZ: -5.8,
  p1SpawnZ: -13.8,
  p2SpawnZ: -9.8,
};

export class EdoFighterGame {
  constructor(canvas, ui, net) {
    this.canvas = canvas;
    this.ui = ui;
    this.net = net;
    this.input = new FightInputController(ui);

    this.gameState = 'loading'; // loading | menu | fighting | paused | ended
    this.mode = 'ai'; // ai | local | wifi
    this.mySlot = 1; // in ai/local always 1 controls P1; in wifi can be 1 or 2
    this.highQuality = true;

    this.loader = new GLTFLoader();
    this.glbBuffers = {};
    this.modelCache = { 1: {}, 2: {} }; // modelCache[slot][charId] -> { root, mixer, actions }

    this.fighters = [null, null]; // index 0 = P1, index 1 = P2
    this.particles = [];
    this.rings = [];

    // Round & match state
    this.round = 1;
    this.p1Wins = 0;
    this.p2Wins = 0;
    this.roundTimer = 99;
    this.roundPhase = 'intro'; // intro | fight | ko_wait | match_over
    this.phaseTimer = 0;
    this.hitstop = 0;
    this.shakeAmt = 0;
    this.bannerTimer = 0;
    this.toastTimer = 0;
    this.attackSeq = 0;
    this.seenHitSeqs = new Set();

    // Sync throttles
    this._netSendAcc = 0;
    this._timerBroadcastSec = 99;
    this._aiDecisionTimer = 0;
    this._aiIntent = { moveX: 0, moveY: 0, blocking: false, punch: false, kick: false, special: false, jump: false };

    // Camera smoothed state
    this.camPos = new THREE.Vector3(-2.35, 2.05, -11.8);
    this.camLook = new THREE.Vector3(0, 1.15, -11.8);

    this._initRendererAndScene();
    this._bindResize();
    this._bindNetworkEvents();
    this._clock = new THREE.Clock();
  }

  _initRendererAndScene() {
    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this._applyQuality();

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x9bc4de);
    this.scene.fog = new THREE.FogExp2(0xb8d4e6, 0.011);

    this.camera = new THREE.PerspectiveCamera(56, window.innerWidth / window.innerHeight, 0.1, 320);

    const skyGeo = new THREE.SphereGeometry(220, 24, 16);
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        topColor: { value: new THREE.Color(0x3a7ca5) },
        horizonColor: { value: new THREE.Color(0xd7ebf5) },
      },
      vertexShader: `varying vec3 vWorld; void main(){ vec4 wp = modelMatrix * vec4(position,1.0); vWorld = wp.xyz; gl_Position = projectionMatrix * viewMatrix * wp; }`,
      fragmentShader: `uniform vec3 topColor; uniform vec3 horizonColor; varying vec3 vWorld; void main(){ float h = clamp(normalize(vWorld).y * 1.4, 0.0, 1.0); gl_FragColor = vec4(mix(horizonColor, topColor, pow(h, 0.65)), 1.0); }`,
    });
    this.scene.add(new THREE.Mesh(skyGeo, skyMat));

    this.scene.add(new THREE.HemisphereLight(0xdff2ff, 0x736350, 0.9));

    this.sunLight = new THREE.DirectionalLight(0xfff4e0, 2.3);
    this.sunLight.position.set(12, 24, 10);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 1;
    this.sunLight.shadow.camera.far = 70;
    const d = 16;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.scene.add(this.sunLight);
    this.sunLight.target.position.set(0, 0, -11.8);
    this.scene.add(this.sunLight.target);

    const fill = new THREE.DirectionalLight(0xc2e2ff, 0.65);
    fill.position.set(-10, 9, 14);
    this.scene.add(fill);
  }

  _applyQuality() {
    const maxPr = this.highQuality ? 2 : 1.15;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxPr));
    this.renderer.setSize(window.innerWidth, window.innerHeight, false);
    this.renderer.shadowMap.enabled = this.highQuality;
    if (this.ui.btnQuality) {
      this.ui.btnQuality.textContent = `Graphics: ${this.highQuality ? 'High' : 'Mobile Eco'}`;
    }
  }

  toggleQuality() {
    this.highQuality = !this.highQuality;
    this._applyQuality();
  }

  _bindResize() {
    window.addEventListener('resize', () => {
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
      this._applyQuality();
    });
  }

  async loadAssets() {
    const setProg = (pct, msg) => {
      if (this.ui.loadingBar) this.ui.loadingBar.style.width = `${pct}%`;
      if (this.ui.loadingText) this.ui.loadingText.textContent = msg;
    };

    setProg(15, 'Loading Edo Street Arena stage…');
    const streetGltf = await this.loader.loadAsync('./assets/edo_street.glb');
    streetGltf.scene.traverse((obj) => {
      if (obj.isMesh) {
        obj.castShadow = !obj.name.includes('Street_Road') && !obj.name.includes('Mountain');
        obj.receiveShadow = true;
      }
    });
    this.scene.add(streetGltf.scene);
    this._addArenaMarkers();

    setProg(48, 'Loading Officer 54-bone fighter model…');
    this.glbBuffers.puffer = await (await fetch(ARCHETYPES.puffer.file)).arrayBuffer();
    await this._ensureSlotModel(1, 'puffer');

    setProg(80, 'Loading Magistrate 54-bone fighter model…');
    this.glbBuffers.nehru = await (await fetch(ARCHETYPES.nehru.file)).arrayBuffer();
    await this._ensureSlotModel(2, 'nehru');

    // Showcase attract setup on Title Screen
    await this.setupMatchFighters('puffer', 'nehru');
    this.gameState = 'menu';
    setProg(100, 'Ready!');
    this.ui.loadingScreen.classList.add('hidden');
    this.ui.menuScreen.classList.remove('hidden');
    this._animate();
  }

  _addArenaMarkers() {
    // Subtle glowing boundary lines across street edges & player floor rings
    const lineMat = new THREE.MeshBasicMaterial({ color: 0xf5b942, transparent: true, opacity: 0.42 });
    for (const zEdge of [ARENA.minZ, ARENA.maxZ]) {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.015, 0.07), lineMat);
      strip.position.set(0, 0.015, zEdge);
      this.scene.add(strip);
    }

    const ringGeo = new THREE.RingGeometry(0.36, 0.44, 28);
    ringGeo.rotateX(-Math.PI / 2);
    this.rings = [
      new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.72, side: THREE.DoubleSide })),
      new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0xfb7185, transparent: true, opacity: 0.72, side: THREE.DoubleSide })),
    ];
    this.rings.forEach((r) => {
      r.visible = false;
      this.scene.add(r);
    });
  }

  async _ensureSlotModel(slot, charId) {
    if (this.modelCache[slot][charId]) return this.modelCache[slot][charId];
    const buf = this.glbBuffers[charId];
    const gltf = await this.loader.parseAsync(buf.slice(0), './assets/');
    const root = gltf.scene;
    root.traverse((obj) => {
      if (obj.isMesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
        obj.frustumCulled = false;
      }
    });
    root.visible = false;
    this.scene.add(root);

    const mixer = new THREE.AnimationMixer(root);
    const actions = {};
    for (const clip of gltf.animations) {
      const key = clip.name.split('_').pop();
      const act = mixer.clipAction(clip);
      if (['Jump', 'Wave', 'Punch', 'Kick', 'Special', 'Hit', 'KO'].includes(key)) {
        act.setLoop(THREE.LoopOnce, 1);
        act.clampWhenFinished = true;
      } else {
        act.setLoop(THREE.LoopRepeat);
      }
      actions[key] = act;
    }

    const entry = { root, mixer, actions };
    this.modelCache[slot][charId] = entry;
    return entry;
  }

  _makeFighterObj(slot, charId, model) {
    return {
      slot,
      charId,
      cfg: ARCHETYPES[charId],
      model,
      pos: new THREE.Vector3(0, 0, slot === 1 ? ARENA.p1SpawnZ : ARENA.p2SpawnZ),
      vel: new THREE.Vector3(),
      yaw: slot === 1 ? 0 : Math.PI,
      hp: 100,
      maxHp: 100,
      superMeter: 25,
      onGround: true,
      blocking: false,
      state: 'idle', // idle | punch | kick | special | hit | ko | victory
      stateTime: 0,
      attackType: null,
      attackDidHit: false,
      attackSeq: 0,
      hitStun: 0,
      comboCount: 0,
      comboResetTimer: 0,
      curClip: null,
    };
  }

  async setupMatchFighters(p1CharId, p2CharId) {
    // Hide all cached models first
    for (const sl of [1, 2]) {
      for (const m of Object.values(this.modelCache[sl])) {
        m.root.visible = false;
      }
    }
    const m1 = await this._ensureSlotModel(1, p1CharId);
    const m2 = await this._ensureSlotModel(2, p2CharId);
    m1.root.visible = true;
    m2.root.visible = true;

    this.fighters[0] = this._makeFighterObj(1, p1CharId, m1);
    this.fighters[1] = this._makeFighterObj(2, p2CharId, m2);
    this._resetRoundPositions();
  }

  _resetRoundPositions() {
    const [f1, f2] = this.fighters;
    if (!f1 || !f2) return;

    f1.pos.set(0, 0, ARENA.p1SpawnZ);
    f1.vel.set(0, 0, 0);
    f1.yaw = 0;
    f1.hp = f1.maxHp;
    f1.blocking = false;
    f1.state = 'idle';
    f1.stateTime = 0;
    f1.attackType = null;
    f1.attackDidHit = false;
    f1.hitStun = 0;
    f1.comboCount = 0;

    f2.pos.set(0, 0, ARENA.p2SpawnZ);
    f2.vel.set(0, 0, 0);
    f2.yaw = Math.PI;
    f2.hp = f2.maxHp;
    f2.blocking = false;
    f2.state = 'idle';
    f2.stateTime = 0;
    f2.attackType = null;
    f2.attackDidHit = false;
    f2.hitStun = 0;
    f2.comboCount = 0;

    for (const f of this.fighters) {
      f.model.root.position.copy(f.pos);
      f.model.root.rotation.y = f.yaw;
      this._playClip(f, 'FightIdle', 0.05);
    }

    if (this.rings.length === 2) {
      this.rings[0].visible = true;
      this.rings[1].visible = true;
    }
    this.seenHitSeqs.clear();
  }

  async startMatch({ mode, p1Char, p2Char, mySlot = 1 }) {
    this.mode = mode;
    this.mySlot = mySlot;
    this.round = 1;
    this.p1Wins = 0;
    this.p2Wins = 0;
    this.hitstop = 0;
    this.shakeAmt = 0;
    this.input.clearEdges();

    await this.setupMatchFighters(p1Char, p2Char);
    this.fighters[0].superMeter = 25;
    this.fighters[1].superMeter = 25;
    sound.unlock();

    this.gameState = 'fighting';
    this.ui.menuScreen.classList.add('hidden');
    this.ui.pauseScreen.classList.add('hidden');
    this.ui.endScreen.classList.add('hidden');
    this.ui.hud.classList.remove('hidden');

    if (this.ui.hudNetPill) {
      this.ui.hudNetPill.classList.toggle('hidden', mode !== 'wifi');
    }
    if (this.ui.pcHints) {
      this.ui.pcHints.classList.toggle('hidden', this.input.touchVisible);
      this.ui.pcHints.innerHTML =
        mode === 'local'
          ? '<span><strong>P1:</strong> WASD · Punch <kbd>J</kbd> · Kick <kbd>K</kbd> · Special <kbd>L</kbd> · Block <kbd>F</kbd> · Jump <kbd>Space</kbd></span><span><strong>P2:</strong> Arrows · Punch <kbd>U</kbd> · Kick <kbd>I</kbd> · Special <kbd>O</kbd> · Block <kbd>Shift</kbd> · Jump <kbd>Enter</kbd></span>'
          : '<span>Move: <kbd>WASD</kbd>/<kbd>Arrows</kbd></span><span>Punch: <kbd>J</kbd></span><span>Kick: <kbd>K</kbd></span><span>Special (50%+): <kbd>L</kbd></span><span>Block: <kbd>Shift</kbd>/<kbd>F</kbd></span><span>Jump: <kbd>Space</kbd></span>';
    }

    this._beginRound(1);
    this._syncHudNames();
    this._updateHud();
  }

  _beginRound(r) {
    this.round = r;
    this.roundTimer = 99;
    this._timerBroadcastSec = 99;
    this.roundPhase = 'intro';
    this.phaseTimer = 1.35;
    this._resetRoundPositions();
    this._snapCameraImmediate();
    this.showBanner(`ROUND ${r}`, 1.2);
    sound.playRoundStart();
  }

  _syncHudNames() {
    const [f1, f2] = this.fighters;
    if (!f1 || !f2) return;
    if (this.ui.p1Name) {
      const tag = this.mode === 'wifi' && this.mySlot === 1 ? ' (YOU)' : '';
      this.ui.p1Name.textContent = `P1 · ${f1.cfg.name.toUpperCase()}${tag}`;
    }
    if (this.ui.p2Name) {
      let tag = '';
      if (this.mode === 'ai') tag = ' (CPU)';
      else if (this.mode === 'wifi' && this.mySlot === 2) tag = ' (YOU)';
      this.ui.p2Name.textContent = `P2 · ${f2.cfg.name.toUpperCase()}${tag}`;
    }
  }

  _playClip(fighter, name, fade = 0.12) {
    const acts = fighter.model.actions;
    const next = acts[name] || acts.FightIdle || acts.Idle;
    if (!next) return;
    const isOneShot = ['Punch', 'Kick', 'Special', 'Hit', 'KO', 'Jump', 'Wave'].includes(name);
    if (fighter.curClip === name && !isOneShot) return;

    const prev = fighter.curClip ? acts[fighter.curClip] : null;
    next.reset().setEffectiveTimeScale(name === 'Walk' || name === 'Run' ? 1.15 : 1.0).setEffectiveWeight(1.0).play();
    if (prev && prev !== next) {
      prev.crossFadeTo(next, fade, true);
    }
    fighter.curClip = name;
  }

  showBanner(msg, dur = 1.3) {
    if (!this.ui.centerBanner) return;
    this.ui.centerBanner.textContent = msg;
    this.ui.centerBanner.classList.remove('hidden');
    this.bannerTimer = dur;
  }

  showToast(msg, dur = 2.0) {
    if (!this.ui.toastMsg) return;
    this.ui.toastMsg.textContent = msg;
    this.ui.toastMsg.classList.remove('hidden');
    this.toastTimer = dur;
  }

  pause() {
    if (this.gameState !== 'fighting' || this.mode === 'wifi') return;
    this.gameState = 'paused';
    this.ui.pauseScreen.classList.remove('hidden');
  }

  resume() {
    if (this.gameState !== 'paused') return;
    this.gameState = 'fighting';
    this.ui.pauseScreen.classList.add('hidden');
  }

  backToMenu() {
    if (this.mode === 'wifi') this.net.leaveRoom();
    this.gameState = 'menu';
    this.ui.hud.classList.add('hidden');
    this.ui.pauseScreen.classList.add('hidden');
    this.ui.endScreen.classList.add('hidden');
    this.ui.menuScreen.classList.remove('hidden');
  }

  // -------------------------------------------------------------------------
  // Wi-Fi Network Handlers
  // -------------------------------------------------------------------------
  _bindNetworkEvents() {
    this.net.on('state', (msg) => {
      if (this.mode !== 'wifi' || !this.fighters[0] || !this.fighters[1]) return;
      const remoteSlot = this.mySlot === 1 ? 2 : 1;
      if (msg.fromSlot !== remoteSlot) return;
      const rf = this.fighters[remoteSlot - 1];
      rf.netTarget = {
        x: Number(msg.x),
        y: Number(msg.y),
        z: Number(msg.z),
        yaw: Number(msg.yaw),
        vx: Number(msg.vx || 0),
        vz: Number(msg.vz || 0),
        hp: Number(msg.hp),
        superMeter: Number(msg.sup),
        blocking: Boolean(msg.blk),
        state: msg.st || 'idle',
        clip: msg.anim || 'FightIdle',
        ts: performance.now(),
      };
      if (rf.curClip !== rf.netTarget.clip) {
        this._playClip(rf, rf.netTarget.clip, 0.08);
      }
      if (msg.atkSeq && msg.atkSeq !== rf.lastRemoteAtkSeq) {
        rf.lastRemoteAtkSeq = msg.atkSeq;
        if (msg.atkKind === 'special') sound.playSpecialCast();
        else if (msg.atkKind) sound.playWhoosh(msg.atkKind === 'kick');
      }
    });

    this.net.on('hit_attempt', (msg) => {
      if (this.mode !== 'wifi' || this.roundPhase !== 'fight') return;
      const me = this.fighters[this.mySlot - 1];
      if (!me || msg.targetSlot !== this.mySlot) return;
      if (this.seenHitSeqs.has(msg.seq)) return;
      this.seenHitSeqs.add(msg.seq);

      const attacker = this.fighters[msg.fromSlot - 1];
      const res = this._applyDamageLocal(me, attacker, msg.attackType, msg.dmg, msg.chip, msg.knock, msg.hitStun);
      this.net.send({
        type: 'damage_ack',
        seq: msg.seq,
        victimSlot: this.mySlot,
        attackerSlot: msg.fromSlot,
        newHp: me.hp,
        newSuper: me.superMeter,
        attackerSuper: attacker ? Math.min(100, attacker.superMeter + (res.blocked ? 5 : 14)) : 0,
        blocked: res.blocked,
        knockX: res.knockX,
        knockZ: res.knockZ,
        ko: me.hp <= 0,
        attackType: msg.attackType,
      });

      if (attacker) {
        attacker.comboCount = res.blocked ? 0 : attacker.comboCount + 1;
        attacker.comboResetTimer = 1.4;
        if (!res.blocked) attacker.superMeter = Math.min(100, attacker.superMeter + 12);
      }
      if (me.hp <= 0 && this.mySlot === 1) {
        this._triggerRoundKO(msg.fromSlot);
      }
    });

    this.net.on('damage_ack', (msg) => {
      if (this.mode !== 'wifi') return;
      const victim = this.fighters[msg.victimSlot - 1];
      const attacker = this.fighters[msg.attackerSlot - 1];
      if (!victim) return;

      // Update visuals & meters on the sender's screen
      victim.hp = msg.newHp;
      victim.superMeter = msg.newSuper;
      if (attacker) {
        attacker.superMeter = Math.min(100, msg.attackerSuper ?? attacker.superMeter);
        attacker.comboCount = msg.blocked ? 0 : attacker.comboCount + 1;
        attacker.comboResetTimer = 1.4;
        if (!msg.blocked && attacker.comboCount >= 2) sound.playCombo(attacker.comboCount);
      }

      const impact = new THREE.Vector3(victim.pos.x, 1.25, victim.pos.z);
      this._spawnSparks(impact, msg.blocked ? 0x38bdf8 : msg.attackType === 'special' ? 0xf59e0b : 0xfde047, msg.blocked ? 10 : 18);
      if (msg.blocked) sound.playBlock();
      else if (msg.attackType === 'special') sound.playSpecialHit();
      else if (msg.attackType === 'kick') sound.playKickHit();
      else sound.playPunchHit();

      this.hitstop = msg.attackType === 'special' ? 0.08 : 0.04;
      this.shakeAmt = msg.attackType === 'special' ? 0.22 : 0.09;

      if (msg.ko) {
        victim.state = 'ko';
        this._playClip(victim, 'KO', 0.06);
        sound.playKO();
        if (this.mySlot === 1) {
          this._triggerRoundKO(msg.attackerSlot);
        }
      } else if (!msg.blocked) {
        victim.state = 'hit';
        victim.hitStun = 0.28;
        this._playClip(victim, 'Hit', 0.05);
      }
    });

    this.net.on('round_sync', (msg) => {
      if (this.mode !== 'wifi' || this.mySlot === 1) return;
      this.round = Number(msg.round);
      this.p1Wins = Number(msg.p1Wins);
      this.p2Wins = Number(msg.p2Wins);
      this.roundTimer = Number(msg.timer);
      if (msg.event === 'next_round') {
        this._beginRound(this.round);
      } else if (msg.event === 'fight_go') {
        this.roundPhase = 'fight';
        this.showBanner('FIGHT!', 0.9);
        sound.playFightGo();
      } else if (msg.event === 'round_over') {
        this.roundPhase = 'ko_wait';
        this._applyRoundWinnerVisuals(msg.winnerSlot, msg.reason);
      } else if (msg.event === 'match_over') {
        this._finishMatch(msg.winnerSlot);
      }
    });

    this.net.on('peer_left', () => {
      if (this.mode === 'wifi' && (this.gameState === 'fighting' || this.gameState === 'ended')) {
        this.showToast('Opponent left the Wi-Fi room', 2.8);
        setTimeout(() => this.backToMenu(), 1200);
      }
    });
  }

  // -------------------------------------------------------------------------
  // Combat Logic
  // -------------------------------------------------------------------------
  _startAttack(fighter, kind) {
    if (fighter.state !== 'idle' || !fighter.onGround) return false;
    if (kind === 'special' && fighter.superMeter < ATTACK_SPEC.special.superCost) {
      if (fighter.slot === this.mySlot || this.mode !== 'wifi') {
        this.showToast('Need 50% SUPER meter!', 1.2);
      }
      return false;
    }

    const spec = ATTACK_SPEC[kind];
    if (kind === 'special') {
      fighter.superMeter -= spec.superCost;
      sound.playSpecialCast();
      this._spawnSparks(new THREE.Vector3(fighter.pos.x, 1.1, fighter.pos.z), 0xff9f1c, 14);
    } else {
      sound.playWhoosh(kind === 'kick');
    }

    fighter.state = kind;
    fighter.stateTime = 0;
    fighter.attackType = kind;
    fighter.attackDidHit = false;
    fighter.blocking = false;
    fighter.attackSeq = ++this.attackSeq;

    this._playClip(fighter, spec.clip, 0.06);
    if (this.mode === 'wifi' && fighter.slot === this.mySlot) {
      this._sendMyNetState(true);
    }
    return true;
  }

  _applyDamageLocal(victim, attacker, kind, dmg, chip, knock, hitStun) {
    let isBlocking = victim.blocking && victim.state === 'idle' && victim.onGround;
    if (isBlocking && attacker) {
      const toAtk = new THREE.Vector3(attacker.pos.x - victim.pos.x, 0, attacker.pos.z - victim.pos.z).normalize();
      const vicFwd = new THREE.Vector3(Math.sin(victim.yaw), 0, Math.cos(victim.yaw));
      if (vicFwd.dot(toAtk) < -0.15) isBlocking = false; // hit from behind
    }

    const actualDmg = isBlocking ? chip : dmg;
    victim.hp = Math.max(0, victim.hp - actualDmg);
    victim.superMeter = Math.min(100, victim.superMeter + (isBlocking ? 10 : 8));

    let knockDirX = 0;
    let knockDirZ = 1;
    if (attacker) {
      const dx = victim.pos.x - attacker.pos.x;
      const dz = victim.pos.z - attacker.pos.z;
      const len = Math.hypot(dx, dz) || 1;
      knockDirX = dx / len;
      knockDirZ = dz / len;
    }

    const kScale = isBlocking ? 0.45 : 1.0;
    victim.vel.x = knockDirX * knock * kScale;
    victim.vel.z = knockDirZ * knock * kScale;

    const impactPos = new THREE.Vector3(victim.pos.x, 1.25, victim.pos.z);
    this._spawnSparks(impactPos, isBlocking ? 0x38bdf8 : kind === 'special' ? 0xff7b00 : 0xfde047, isBlocking ? 10 : 18);

    if (victim.hp <= 0) {
      victim.state = 'ko';
      victim.hitStun = 99;
      this._playClip(victim, 'KO', 0.06);
      sound.playKO();
      this.hitstop = 0.12;
      this.shakeAmt = 0.30;
    } else if (isBlocking) {
      sound.playBlock();
      this.hitstop = 0.03;
      this.shakeAmt = 0.04;
    } else {
      victim.state = 'hit';
      victim.stateTime = 0;
      victim.hitStun = hitStun;
      this._playClip(victim, 'Hit', 0.05);
      if (kind === 'special') sound.playSpecialHit();
      else if (kind === 'kick') sound.playKickHit();
      else sound.playPunchHit();
      this.hitstop = kind === 'special' ? 0.085 : 0.045;
      this.shakeAmt = kind === 'special' ? 0.24 : 0.10;
    }

    return { blocked: isBlocking, knockX: victim.vel.x, knockZ: victim.vel.z };
  }

  _checkAttackHit(attacker, defender) {
    if (!attacker.attackType || attacker.attackDidHit) return;
    const spec = ATTACK_SPEC[attacker.attackType];
    if (attacker.stateTime < spec.hitStart || attacker.stateTime > spec.hitEnd) return;

    const maxRange = attacker.attackType === 'kick' ? attacker.cfg.kickRange : spec.range;
    const dx = defender.pos.x - attacker.pos.x;
    const dz = defender.pos.z - attacker.pos.z;
    const dist = Math.hypot(dx, dz);
    const dy = Math.abs(defender.pos.y - attacker.pos.y);
    if (dist > maxRange || dy > 1.2) return;

    const fwdX = Math.sin(attacker.yaw);
    const fwdZ = Math.cos(attacker.yaw);
    const dot = (dx * fwdX + dz * fwdZ) / (dist || 1);
    if (dot < 0.28) return;

    attacker.attackDidHit = true;

    const dmg =
      attacker.attackType === 'punch'
        ? attacker.cfg.punchDmg
        : attacker.attackType === 'kick'
        ? attacker.cfg.kickDmg
        : attacker.cfg.specialDmg;

    if (this.mode === 'wifi') {
      // Attacker initiates hit_attempt over Wi-Fi; Defender confirms block/hp authoritatively
      this.net.send({
        type: 'hit_attempt',
        targetSlot: defender.slot,
        seq: attacker.attackSeq,
        attackType: attacker.attackType,
        dmg,
        chip: spec.chip,
        knock: spec.knock,
        hitStun: spec.hitStun,
      });
      return;
    }

    // Local (AI or Local 2P) immediate resolution
    const res = this._applyDamageLocal(defender, attacker, attacker.attackType, dmg, spec.chip, spec.knock, spec.hitStun);
    attacker.superMeter = Math.min(100, attacker.superMeter + (spec.superGain || 6));
    if (!res.blocked) {
      attacker.comboCount += 1;
      attacker.comboResetTimer = 1.4;
      if (attacker.comboCount >= 2) sound.playCombo(attacker.comboCount);
    } else {
      attacker.comboCount = 0;
    }

    if (defender.hp <= 0) {
      this._triggerRoundKO(attacker.slot);
    }
  }

  _triggerRoundKO(winnerSlot, reason = 'K.O.!') {
    if (this.roundPhase !== 'fight') return;
    this.roundPhase = 'ko_wait';
    this.phaseTimer = 2.4;
    if (winnerSlot === 1) this.p1Wins += 1;
    else this.p2Wins += 1;

    this._applyRoundWinnerVisuals(winnerSlot, reason);
    if (this.mode === 'wifi' && this.mySlot === 1) {
      this.net.send({
        type: 'round_sync',
        event: 'round_over',
        round: this.round,
        p1Wins: this.p1Wins,
        p2Wins: this.p2Wins,
        timer: Math.ceil(this.roundTimer),
        winnerSlot,
        reason,
      });
    }
  }

  _applyRoundWinnerVisuals(winnerSlot, reason) {
    const winner = this.fighters[winnerSlot - 1];
    const loser = this.fighters[winnerSlot === 1 ? 1 : 0];
    if (winner && winner.hp > 0) {
      winner.state = 'victory';
      this._playClip(winner, 'Victory', 0.14);
    }
    if (loser && loser.hp <= 0) {
      loser.state = 'ko';
      this._playClip(loser, 'KO', 0.08);
    }
    this.showBanner(reason, 1.9);
  }

  _finishMatch(winnerSlot) {
    this.roundPhase = 'match_over';
    this.gameState = 'ended';
    sound.playVictory();
    const winner = this.fighters[winnerSlot - 1];
    const wName = winner ? winner.cfg.name.toUpperCase() : `PLAYER ${winnerSlot}`;
    if (this.ui.endBadge) this.ui.endBadge.textContent = `MATCH COMPLETE · ${this.p1Wins} - ${this.p2Wins}`;
    if (this.ui.endTitle) this.ui.endTitle.textContent = `P${winnerSlot} ${wName} WINS!`;
    if (this.ui.endSummary) {
      this.ui.endSummary.textContent =
        this.mode === 'wifi'
          ? 'Both fighters can tap Rematch to fight again on Wi-Fi!'
          : 'Victory in the Edo Lantern Street Arena!';
    }
    if (this.ui.btnPlayAgain) {
      this.ui.btnPlayAgain.disabled = false;
      this.ui.btnPlayAgain.textContent = this.mode === 'wifi' ? 'Request Rematch' : 'Rematch';
    }
    this.ui.endScreen.classList.remove('hidden');
  }

  // -------------------------------------------------------------------------
  // CPU AI Opponent Logic
  // -------------------------------------------------------------------------
  _getAiInput(dt, ai, player) {
    this._aiDecisionTimer -= dt;
    const dx = player.pos.x - ai.pos.x;
    const dz = player.pos.z - ai.pos.z;
    const dist = Math.hypot(dx, dz);

    // Clear one-frame attack edges first
    const out = {
      moveX: this._aiIntent.moveX,
      moveY: this._aiIntent.moveY,
      blocking: this._aiIntent.blocking,
      punch: false,
      kick: false,
      special: false,
      jump: false,
    };

    if (this._aiDecisionTimer > 0) return out;
    this._aiDecisionTimer = 0.18 + Math.random() * 0.20;

    // Camera-aligned input mapping not needed if we steer directly for AI: convert world wish to camera basis!
    const playerAttacking = player.state === 'punch' || player.state === 'kick' || player.state === 'special';
    if (playerAttacking && dist < 2.15 && Math.random() < 0.45) {
      this._aiIntent.blocking = true;
      this._aiIntent.moveX = 0;
      this._aiIntent.moveY = 0;
      return { ...this._aiIntent, punch: false, kick: false, special: false, jump: false };
    }
    this._aiIntent.blocking = false;

    if (dist <= 1.95 && ai.superMeter >= 50 && Math.random() < 0.35) {
      out.special = true;
    } else if (dist <= 1.42 && Math.random() < 0.55) {
      out.punch = true;
    } else if (dist <= 1.78 && Math.random() < 0.45) {
      out.kick = true;
    }

    // Approach or strafe
    if (dist > 1.55) {
      this._aiIntent.worldDirX = dx / (dist || 1);
      this._aiIntent.worldDirZ = dz / (dist || 1);
      this._aiIntent.strafe = (Math.random() - 0.5) * 0.45;
    } else if (dist < 0.95) {
      this._aiIntent.worldDirX = -dx / (dist || 1);
      this._aiIntent.worldDirZ = -dz / (dist || 1);
      this._aiIntent.strafe = (Math.random() - 0.5) * 0.8;
    } else {
      this._aiIntent.worldDirX = 0;
      this._aiIntent.worldDirZ = 0;
      this._aiIntent.strafe = Math.random() < 0.5 ? -0.65 : 0.65;
    }

    out.worldOverride = {
      wx: (this._aiIntent.worldDirX || 0) - (dz / (dist || 1)) * (this._aiIntent.strafe || 0),
      wz: (this._aiIntent.worldDirZ || 0) + (dx / (dist || 1)) * (this._aiIntent.strafe || 0),
    };
    this._aiIntent.worldOverride = out.worldOverride;
    return out;
  }

  // -------------------------------------------------------------------------
  // Fighter Simulation & Network Sync
  // -------------------------------------------------------------------------
  _updateFighterLocal(fighter, foe, inp, dt, camFwd, camRight) {
    if (fighter.comboResetTimer > 0) {
      fighter.comboResetTimer -= dt;
      if (fighter.comboResetTimer <= 0) fighter.comboCount = 0;
    }

    // Face opponent gently while idle/blocking
    if ((fighter.state === 'idle' || fighter.state === 'block') && foe) {
      const targetYaw = Math.atan2(foe.pos.x - fighter.pos.x, foe.pos.z - fighter.pos.z);
      let diff = targetYaw - fighter.yaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      fighter.yaw += diff * Math.min(1, dt * 11);
    }

    const canControl = this.roundPhase === 'fight' && fighter.state === 'idle';
    fighter.blocking = canControl && Boolean(inp.blocking) && fighter.onGround;

    if (canControl && !fighter.blocking) {
      if (inp.special) this._startAttack(fighter, 'special');
      else if (inp.kick) this._startAttack(fighter, 'kick');
      else if (inp.punch) this._startAttack(fighter, 'punch');
      else if (inp.jump && fighter.onGround) {
        fighter.vel.y = 5.4;
        fighter.onGround = false;
        this._playClip(fighter, 'Jump', 0.08);
        sound.playJump();
      }
    }

    // State timers & hit detection
    if (fighter.state === 'punch' || fighter.state === 'kick' || fighter.state === 'special') {
      fighter.stateTime += dt;
      const spec = ATTACK_SPEC[fighter.state];
      if (fighter.stateTime < spec.hitStart * 1.15 && foe) {
        // Gentle forward lunge toward opponent during strike startup
        const fx = Math.sin(fighter.yaw);
        const fz = Math.cos(fighter.yaw);
        fighter.vel.x = fx * spec.lunge;
        fighter.vel.z = fz * spec.lunge;
      } else {
        fighter.vel.x *= Math.exp(-dt * 12);
        fighter.vel.z *= Math.exp(-dt * 12);
      }
      if (foe) this._checkAttackHit(fighter, foe);
      if (fighter.stateTime >= spec.total) {
        fighter.state = 'idle';
        fighter.attackType = null;
      }
    } else if (fighter.state === 'hit') {
      fighter.hitStun -= dt;
      fighter.vel.x *= Math.exp(-dt * 8);
      fighter.vel.z *= Math.exp(-dt * 8);
      if (fighter.hitStun <= 0) {
        fighter.state = 'idle';
      }
    } else if (fighter.state === 'ko' || fighter.state === 'victory') {
      fighter.vel.x *= Math.exp(-dt * 7);
      fighter.vel.z *= Math.exp(-dt * 7);
    } else {
      // Locomotion velocity
      let wx = 0;
      let wz = 0;
      if (canControl && !fighter.blocking) {
        if (inp.worldOverride) {
          wx = inp.worldOverride.wx;
          wz = inp.worldOverride.wz;
        } else {
          wx = camRight.x * inp.moveX + camFwd.x * inp.moveY;
          wz = camRight.z * inp.moveX + camFwd.z * inp.moveY;
        }
        const mLen = Math.hypot(wx, wz);
        if (mLen > 0.05) {
          const spd = fighter.cfg.moveSpeed;
          fighter.vel.x = (wx / Math.max(1, mLen)) * spd;
          fighter.vel.z = (wz / Math.max(1, mLen)) * spd;
        } else {
          fighter.vel.x = 0;
          fighter.vel.z = 0;
        }
      } else {
        fighter.vel.x *= Math.exp(-dt * 14);
        fighter.vel.z *= Math.exp(-dt * 14);
      }
    }

    // Gravity & floor integration
    if (!fighter.onGround) {
      fighter.vel.y -= 17.0 * dt;
    }
    fighter.pos.x += fighter.vel.x * dt;
    fighter.pos.y += fighter.vel.y * dt;
    fighter.pos.z += fighter.vel.z * dt;

    if (fighter.pos.y <= 0) {
      fighter.pos.y = 0;
      fighter.vel.y = 0;
      fighter.onGround = true;
    }

    // Arena boundary clamp
    fighter.pos.x = THREE.MathUtils.clamp(fighter.pos.x, ARENA.minX, ARENA.maxX);
    fighter.pos.z = THREE.MathUtils.clamp(fighter.pos.z, ARENA.minZ, ARENA.maxZ);

    // Choose locomotion clip cleanly
    if (fighter.state === 'idle') {
      if (!fighter.onGround) {
        this._playClip(fighter, 'Jump', 0.08);
      } else if (fighter.blocking) {
        this._playClip(fighter, 'Block', 0.08);
      } else {
        const horizSpeed = Math.hypot(fighter.vel.x, fighter.vel.z);
        if (horizSpeed > 0.35) {
          this._playClip(fighter, horizSpeed > 2.8 ? 'Run' : 'Walk', 0.10);
          sound.playFootstep(horizSpeed > 2.8);
        } else {
          this._playClip(fighter, 'FightIdle', 0.12);
        }
      }
    }

    fighter.model.root.position.copy(fighter.pos);
    fighter.model.root.rotation.y = fighter.yaw;
  }

  _updateRemoteFighter(rf, dt) {
    const t = rf.netTarget;
    if (t) {
      const blend = Math.min(1, dt * 18);
      rf.pos.x = THREE.MathUtils.lerp(rf.pos.x, t.x, blend);
      rf.pos.y = THREE.MathUtils.lerp(rf.pos.y, t.y, blend);
      rf.pos.z = THREE.MathUtils.lerp(rf.pos.z, t.z, blend);
      let dYaw = t.yaw - rf.yaw;
      while (dYaw > Math.PI) dYaw -= Math.PI * 2;
      while (dYaw < -Math.PI) dYaw += Math.PI * 2;
      rf.yaw += dYaw * blend;
      rf.hp = t.hp;
      rf.superMeter = t.superMeter;
      rf.blocking = t.blocking;
      rf.state = t.state;
    }
    rf.model.root.position.copy(rf.pos);
    rf.model.root.rotation.y = rf.yaw;
  }

  _resolveBodySeparation() {
    const [f1, f2] = this.fighters;
    if (!f1 || !f2 || f1.state === 'ko' || f2.state === 'ko') return;
    const dx = f2.pos.x - f1.pos.x;
    const dz = f2.pos.z - f1.pos.z;
    const dist = Math.hypot(dx, dz);
    const minDist = 0.78;
    if (dist < minDist) {
      const nx = dist > 0.001 ? dx / dist : 0;
      const nz = dist > 0.001 ? dz / dist : 1;
      const push = (minDist - dist) * 0.5;
      f1.pos.x = THREE.MathUtils.clamp(f1.pos.x - nx * push, ARENA.minX, ARENA.maxX);
      f1.pos.z = THREE.MathUtils.clamp(f1.pos.z - nz * push, ARENA.minZ, ARENA.maxZ);
      f2.pos.x = THREE.MathUtils.clamp(f2.pos.x + nx * push, ARENA.minX, ARENA.maxX);
      f2.pos.z = THREE.MathUtils.clamp(f2.pos.z + nz * push, ARENA.minZ, ARENA.maxZ);
    }
  }

  _sendMyNetState(force = false) {
    if (this.mode !== 'wifi') return;
    const me = this.fighters[this.mySlot - 1];
    if (!me) return;
    this.net.send({
      type: 'state',
      x: Number(me.pos.x.toFixed(3)),
      y: Number(me.pos.y.toFixed(3)),
      z: Number(me.pos.z.toFixed(3)),
      yaw: Number(me.yaw.toFixed(3)),
      vx: Number(me.vel.x.toFixed(2)),
      vz: Number(me.vel.z.toFixed(2)),
      hp: Math.round(me.hp),
      sup: Math.round(me.superMeter),
      blk: me.blocking ? 1 : 0,
      st: me.state,
      anim: me.curClip || 'FightIdle',
      atkSeq: force ? me.attackSeq : 0,
      atkKind: force ? me.attackType : null,
    });
  }

  _spawnSparks(pos, colorHex, count = 14) {
    const geo = new THREE.SphereGeometry(0.045, 6, 5);
    const mat = new THREE.MeshBasicMaterial({ color: colorHex });
    for (let i = 0; i < count; i++) {
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.copy(pos);
      this.scene.add(mesh);
      const ang = Math.random() * Math.PI * 2;
      const spd = 1.8 + Math.random() * 4.2;
      this.particles.push({
        mesh,
        vel: new THREE.Vector3(Math.cos(ang) * spd, 1.2 + Math.random() * 3.5, Math.sin(ang) * spd),
        life: 0.25 + Math.random() * 0.28,
      });
    }
  }

  _updateParticles(dt) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.scene.remove(p.mesh);
        this.particles.splice(i, 1);
        continue;
      }
      p.vel.y -= 9.8 * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      const s = Math.max(0.1, p.life * 3.0);
      p.mesh.scale.setScalar(s);
    }
  }

  _getDesiredCamera() {
    const [f1, f2] = this.fighters;
    if (!f1 || !f2) return { pos: this.camPos.clone(), look: this.camLook.clone() };

    const midX = (f1.pos.x + f2.pos.x) * 0.5;
    const midZ = (f1.pos.z + f2.pos.z) * 0.5;
    const dist = Math.hypot(f2.pos.x - f1.pos.x, f2.pos.z - f1.pos.z);

    if (this.gameState === 'menu') {
      return {
        pos: new THREE.Vector3(-2.35, 1.95, -11.8),
        look: new THREE.Vector3(0, 1.2, -11.8),
      };
    }

    if (this.mode === 'local') {
      // Side curb camera with P1 on Left (-Z) and P2 on Right (+Z)
      const camX = THREE.MathUtils.clamp(midX - 2.38, -2.55, -1.75);
      const zoomOffset = Math.max(0, (dist - 3.6) * 0.25);
      return {
        pos: new THREE.Vector3(camX - zoomOffset * 0.15, 1.95, midZ),
        look: new THREE.Vector3(midX + 0.2, 1.12, midZ),
      };
    }

    // 1P vs AI & Wi-Fi: Dramatic 3/4 behind-your-fighter street corridor camera (great on Portrait Mobile & Widescreen PC!)
    const me = this.fighters[this.mySlot - 1] || f1;
    const foe = this.fighters[this.mySlot === 1 ? 1 : 0] || f2;
    const dx = foe.pos.x - me.pos.x;
    const dz = foe.pos.z - me.pos.z;
    const len = Math.hypot(dx, dz) || 1;
    const dirX = dx / len;
    const dirZ = dz / len;
    // Lateral offset keeps both fighters unobstructed while keeping camera inside [-2.40, +2.40]
    const sideSign = me.pos.x > 0.3 ? -1 : 1;
    const desiredCamX = THREE.MathUtils.clamp(me.pos.x - dirX * 3.1 + sideSign * 1.15, -2.42, 2.42);
    const desiredCamZ = me.pos.z - dirZ * 3.35;
    return {
      pos: new THREE.Vector3(desiredCamX, 1.92, desiredCamZ),
      look: new THREE.Vector3((me.pos.x * 0.35 + foe.pos.x * 0.65), 1.14, (me.pos.z * 0.35 + foe.pos.z * 0.65)),
    };
  }

  _snapCameraImmediate() {
    const { pos, look } = this._getDesiredCamera();
    this.camPos.copy(pos);
    this.camLook.copy(look);
    this.camera.position.copy(pos);
    this.camera.lookAt(look);
  }

  _updateCamera(dt) {
    const { pos, look } = this._getDesiredCamera();
    const k = Math.min(1, dt * 6.5);
    this.camPos.lerp(pos, k);
    this.camLook.lerp(look, k);

    if (this.shakeAmt > 0.001) {
      this.camera.position.set(
        this.camPos.x + (Math.random() - 0.5) * this.shakeAmt,
        this.camPos.y + (Math.random() - 0.5) * this.shakeAmt,
        this.camPos.z + (Math.random() - 0.5) * this.shakeAmt
      );
      this.shakeAmt *= Math.exp(-dt * 12);
    } else {
      this.camera.position.copy(this.camPos);
    }
    this.camera.lookAt(this.camLook);
  }

  _updateHud() {
    const [f1, f2] = this.fighters;
    if (!f1 || !f2) return;

    const p1Pct = `${Math.max(0, Math.min(100, f1.hp))}%`;
    const p2Pct = `${Math.max(0, Math.min(100, f2.hp))}%`;
    if (this.ui.p1HpFill) this.ui.p1HpFill.style.width = p1Pct;
    if (this.ui.p1HpTrail) this.ui.p1HpTrail.style.width = p1Pct;
    if (this.ui.p2HpFill) this.ui.p2HpFill.style.width = p2Pct;
    if (this.ui.p2HpTrail) this.ui.p2HpTrail.style.width = p2Pct;

    if (this.ui.p1Super) this.ui.p1Super.style.width = `${Math.round(f1.superMeter)}%`;
    if (this.ui.p2Super) this.ui.p2Super.style.width = `${Math.round(f2.superMeter)}%`;
    if (this.ui.p1SuperTag) this.ui.p1SuperTag.textContent = `SUPER ${Math.round(f1.superMeter)}%`;
    if (this.ui.p2SuperTag) this.ui.p2SuperTag.textContent = `SUPER ${Math.round(f2.superMeter)}%`;

    if (this.ui.touchSpecial) {
      const me = this.fighters[this.mySlot - 1] || f1;
      this.ui.touchSpecial.classList.toggle('ready', me.superMeter >= 50);
    }

    if (this.ui.p1Dots) this.ui.p1Dots.textContent = `${this.p1Wins >= 1 ? '●' : '○'} ${this.p1Wins >= 2 ? '●' : '○'}`;
    if (this.ui.p2Dots) this.ui.p2Dots.textContent = `${this.p2Wins >= 2 ? '●' : '○'} ${this.p2Wins >= 1 ? '●' : '○'}`;
    if (this.ui.hudRoundLabel) this.ui.hudRoundLabel.textContent = `ROUND ${this.round}`;
    if (this.ui.hudTimer) this.ui.hudTimer.textContent = String(Math.max(0, Math.ceil(this.roundTimer)));

    if (this.ui.comboP1) {
      this.ui.comboP1.classList.toggle('hidden', f1.comboCount < 2);
      if (f1.comboCount >= 2) this.ui.comboP1.textContent = `${f1.comboCount} HIT COMBO!`;
    }
    if (this.ui.comboP2) {
      this.ui.comboP2.classList.toggle('hidden', f2.comboCount < 2);
      if (f2.comboCount >= 2) this.ui.comboP2.textContent = `${f2.comboCount} HIT COMBO!`;
    }

    if (this.ui.hudNetPill && this.mode === 'wifi') {
      this.ui.hudNetPill.textContent = `Wi-Fi ${this.net.pingMs || '--'}ms`;
    }
  }

  _animate() {
    requestAnimationFrame(() => this._animate());
    const rawDt = Math.min(this._clock.getDelta(), 0.05);

    if (this.input.consumePauseEdge()) {
      if (this.gameState === 'fighting') this.pause();
      else if (this.gameState === 'paused') this.resume();
    }

    if (this.bannerTimer > 0) {
      this.bannerTimer -= rawDt;
      if (this.bannerTimer <= 0 && this.ui.centerBanner) this.ui.centerBanner.classList.add('hidden');
    }
    if (this.toastTimer > 0) {
      this.toastTimer -= rawDt;
      if (this.toastTimer <= 0 && this.ui.toastMsg) this.ui.toastMsg.classList.add('hidden');
    }

    const [f1, f2] = this.fighters;

    if (this.gameState === 'menu' && f1 && f2) {
      f1.model.mixer.update(rawDt);
      f2.model.mixer.update(rawDt);
      this._updateCamera(rawDt);
      this.renderer.render(this.scene, this.camera);
      return;
    }

    if (this.gameState === 'fighting' && f1 && f2) {
      let dt = rawDt;
      if (this.hitstop > 0) {
        this.hitstop -= rawDt;
        dt = rawDt * 0.08;
      }

      // Camera basis in XZ for directional controls
      const camFwd = new THREE.Vector3();
      this.camera.getWorldDirection(camFwd);
      camFwd.y = 0;
      if (camFwd.lengthSq() < 0.001) camFwd.set(0, 0, 1);
      camFwd.normalize();
      const camRight = new THREE.Vector3().crossVectors(camFwd, new THREE.Vector3(0, 1, 0)).normalize();

      // Round flow state machine
      if (this.roundPhase === 'intro') {
        this.phaseTimer -= rawDt;
        if (this.phaseTimer <= 0 && (this.mode !== 'wifi' || this.mySlot === 1)) {
          this.roundPhase = 'fight';
          this.showBanner('FIGHT!', 0.85);
          sound.playFightGo();
          if (this.mode === 'wifi' && this.mySlot === 1) {
            this.net.send({
              type: 'round_sync',
              event: 'fight_go',
              round: this.round,
              p1Wins: this.p1Wins,
              p2Wins: this.p2Wins,
              timer: 99,
            });
          }
        }
      } else if (this.roundPhase === 'fight') {
        if (this.mode !== 'wifi' || this.mySlot === 1) {
          this.roundTimer -= dt;
          const ceilSec = Math.ceil(this.roundTimer);
          if (this.mode === 'wifi' && ceilSec !== this._timerBroadcastSec) {
            this._timerBroadcastSec = ceilSec;
            this.net.send({
              type: 'round_sync',
              event: 'tick',
              round: this.round,
              p1Wins: this.p1Wins,
              p2Wins: this.p2Wins,
              timer: Math.max(0, ceilSec),
            });
          }
          if (this.roundTimer <= 0) {
            const winSlot = f1.hp >= f2.hp ? 1 : 2;
            this._triggerRoundKO(winSlot, 'TIME OVER!');
          }
        }
      } else if (this.roundPhase === 'ko_wait') {
        this.phaseTimer -= rawDt;
        if (this.phaseTimer <= 0 && (this.mode !== 'wifi' || this.mySlot === 1)) {
          if (this.p1Wins >= 2 || this.p2Wins >= 2) {
            const wSlot = this.p1Wins >= 2 ? 1 : 2;
            if (this.mode === 'wifi') {
              this.net.send({
                type: 'round_sync',
                event: 'match_over',
                round: this.round,
                p1Wins: this.p1Wins,
                p2Wins: this.p2Wins,
                timer: Math.ceil(this.roundTimer),
                winnerSlot: wSlot,
                phase: 'match_over',
              });
            }
            this._finishMatch(wSlot);
          } else {
            const nextR = this.round + 1;
            if (this.mode === 'wifi') {
              this.net.send({
                type: 'round_sync',
                event: 'next_round',
                round: nextR,
                p1Wins: this.p1Wins,
                p2Wins: this.p2Wins,
                timer: 99,
                phase: 'fighting',
              });
            }
            this._beginRound(nextR);
          }
        }
      }

      // Update fighters per mode
      if (this.mode === 'ai') {
        const p1In = this.input.getPlayerInput(1, false);
        const aiIn = this._getAiInput(dt, f2, f1);
        this._updateFighterLocal(f1, f2, p1In, dt, camFwd, camRight);
        this._updateFighterLocal(f2, f1, aiIn, dt, camFwd, camRight);
        this._resolveBodySeparation();
      } else if (this.mode === 'local') {
        const p1In = this.input.getPlayerInput(1, true);
        const p2In = this.input.getPlayerInput(2, true);
        this._updateFighterLocal(f1, f2, p1In, dt, camFwd, camRight);
        this._updateFighterLocal(f2, f1, p2In, dt, camFwd, camRight);
        this._resolveBodySeparation();
      } else if (this.mode === 'wifi') {
        const me = this.fighters[this.mySlot - 1];
        const remote = this.fighters[this.mySlot === 1 ? 1 : 0];
        const myIn = this.input.getPlayerInput(1, false);
        this._updateFighterLocal(me, remote, myIn, dt, camFwd, camRight);
        this._updateRemoteFighter(remote, dt);
        this._resolveBodySeparation();

        this._netSendAcc += rawDt;
        if (this._netSendAcc >= 0.04) {
          this._netSendAcc = 0;
          this._sendMyNetState(false);
        }
      }

      // Update floor rings & mixers
      if (this.rings.length === 2) {
        this.rings[0].position.set(f1.pos.x, 0.02, f1.pos.z);
        this.rings[1].position.set(f2.pos.x, 0.02, f2.pos.z);
      }

      f1.model.mixer.update(dt);
      f2.model.mixer.update(dt);
      this._updateParticles(rawDt);
      this._updateCamera(rawDt);
      this._updateHud();
    } else if (f1 && f2) {
      f1.model.mixer.update(0);
      f2.model.mixer.update(0);
      this._updateParticles(rawDt);
    }

    this.renderer.render(this.scene, this.camera);
  }
}
