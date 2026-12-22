/** Shadow Fight 2.5D Three.js Arena Engine — Physics-Driven Combat at DATM Gate. */

import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { FightInputController } from './controls.js';
import { sound } from './sound.js';

const HEROES = {
  naruto: {
    id: 'naruto',
    name: 'Naruto',
    file: './assets/char_naruto.glb',
    moveSpeed: 4.35,
    dashSpeed: 9.8,
    punchDmg: 10,
    uppercutDmg: 16,
    kickDmg: 14,
    lowKickDmg: 12,
    jumpKickDmg: 16,
    specialDmg: 30,
    kickRange: 1.72,
    auraColor: 0x38bdf8,
    shadowGlow: 0x5c2e00,
  },
  itachi: {
    id: 'itachi',
    name: 'Itachi',
    file: './assets/char_itachi.glb',
    moveSpeed: 4.10,
    dashSpeed: 9.3,
    punchDmg: 11,
    uppercutDmg: 17,
    kickDmg: 15,
    lowKickDmg: 13,
    jumpKickDmg: 17,
    specialDmg: 32,
    kickRange: 1.84,
    auraColor: 0xe11d48,
    shadowGlow: 0x450516,
  },
  zyrethia: {
    id: 'zyrethia',
    name: 'Zyrethia',
    file: './assets/char_zyrethia.glb',
    moveSpeed: 4.28,
    dashSpeed: 9.65,
    punchDmg: 11,
    uppercutDmg: 17,
    kickDmg: 14,
    lowKickDmg: 13,
    jumpKickDmg: 16,
    specialDmg: 31,
    kickRange: 1.78,
    auraColor: 0xa855f7,
    shadowGlow: 0x3b0764,
  },
  doom: {
    id: 'doom',
    name: 'Dr. Doom',
    file: './assets/char_doom.glb',
    moveSpeed: 3.92,
    dashSpeed: 8.9,
    punchDmg: 12,
    uppercutDmg: 18,
    kickDmg: 16,
    lowKickDmg: 14,
    jumpKickDmg: 18,
    specialDmg: 34,
    kickRange: 1.86,
    auraColor: 0x22c55e,
    shadowGlow: 0x052e16,
  },
};

const MOVES = {
  punch: { total: 0.37, hitStart: 0.09, hitEnd: 0.22, range: 1.52, chip: 2, superGain: 13, hitStun: 0.24, knock: 1.75, lunge: 1.25, highOnly: true, hitY: 1.38, clip: 'Punch' },
  uppercut: { total: 0.50, hitStart: 0.13, hitEnd: 0.30, range: 1.48, chip: 3, superGain: 16, hitStun: 0.42, knock: 2.35, popY: 5.5, lunge: 1.6, highOnly: false, hitY: 1.32, clip: 'Uppercut' },
  kick: { total: 0.52, hitStart: 0.14, hitEnd: 0.32, range: 1.78, chip: 3, superGain: 16, hitStun: 0.30, knock: 2.95, lunge: 1.4, highOnly: false, hitY: 1.15, clip: 'Kick' },
  lowkick: { total: 0.48, hitStart: 0.12, hitEnd: 0.28, range: 1.74, chip: 2, superGain: 14, hitStun: 0.28, knock: 2.25, lunge: 1.2, lowOnly: true, hitY: 0.38, clip: 'LowKick' },
  jumpkick: { total: 0.50, hitStart: 0.07, hitEnd: 0.40, range: 1.82, chip: 4, superGain: 17, hitStun: 0.36, knock: 3.45, popY: 2.0, lunge: 2.8, highOnly: false, hitY: 1.05, clip: 'JumpKick' },
  special: { total: 0.76, hitStart: 0.19, hitEnd: 0.48, range: 2.40, chip: 11, superCost: 50, hitStun: 0.54, knock: 5.6, popY: 3.8, lunge: 7.4, highOnly: false, hitY: 1.22, clip: 'Special' },
};

const ARENA = {
  minX: -5.65,
  maxX: 5.65,
  laneZ: 0.85,
  p1SpawnX: -2.15,
  p2SpawnX: 2.15,
};

export class ShadowDuelGame {
  constructor(canvas, ui, net) {
    this.canvas = canvas;
    this.ui = ui;
    this.net = net;
    this.input = new FightInputController(ui);

    this.gameState = 'loading'; // loading | menu | fighting | paused | ended
    this.mode = 'solo'; // solo | wifi
    this.aiDifficulty = 'medium'; // easy | medium | hard
    this.shadowStyle = '3d'; // '3d' | 'shadow'
    this.mySlot = 1;
    this.highQuality = true;

    this.loader = new GLTFLoader();
    this.glbBuffers = {};
    this.modelCache = { 1: {}, 2: {} };

    this.fighters = [null, null];
    this.particles = [];
    this.rings = [];
    this.stageProps = { coneL: null, coneR: null, angleL: 0, velL: 0, angleR: 0, velR: 0 };

    this.round = 1;
    this.p1Wins = 0;
    this.p2Wins = 0;
    this.roundTimer = 99;
    this.roundPhase = 'intro';
    this.phaseTimer = 0;
    this.hitstop = 0;
    this.koSlowTimer = 0;
    this.shakeAmt = 0;
    this.bannerTimer = 0;
    this.toastTimer = 0;
    this.attackSeq = 0;
    this.seenHitSeqs = new Set();

    this._netSendAcc = 0;
    this._timerBroadcastSec = 99;
    this._aiDecisionTimer = 0;
    this._aiIntent = { moveX: 0, crouch: false, blocking: false };

    this.camPos = new THREE.Vector3(0, 1.85, 7.2);
    this.camLook = new THREE.Vector3(0, 1.35, -0.5);

    this._initRendererAndScene();
    this._bindResize();
    this._bindNetworkEvents();
    this._clock = new THREE.Clock();
  }

  _initRendererAndScene() {
    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this._applyQuality();

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x9bc8e4);
    this.scene.fog = new THREE.FogExp2(0xcde2f0, 0.012);

    this.camera = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.1, 260);

    const skyGeo = new THREE.SphereGeometry(180, 24, 16);
    this.skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        topColor: { value: new THREE.Color(0x3478b4) },
        horizonColor: { value: new THREE.Color(0xdcf0fc) },
      },
      vertexShader: `varying vec3 vWorld; void main(){ vec4 wp = modelMatrix * vec4(position,1.0); vWorld = wp.xyz; gl_Position = projectionMatrix * viewMatrix * wp; }`,
      fragmentShader: `uniform vec3 topColor; uniform vec3 horizonColor; varying vec3 vWorld; void main(){ float h = clamp(normalize(vWorld).y * 1.4, 0.0, 1.0); gl_FragColor = vec4(mix(horizonColor, topColor, pow(h, 0.65)), 1.0); }`,
    });
    this.scene.add(new THREE.Mesh(skyGeo, this.skyMat));

    this.hemiLight = new THREE.HemisphereLight(0xe5f4ff, 0x6e6052, 0.95);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff5e4, 2.35);
    this.sunLight.position.set(-9, 16, 11);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 1;
    this.sunLight.shadow.camera.far = 55;
    const d = 14;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.scene.add(this.sunLight);
    this.sunLight.target.position.set(0, 1.0, 0);
    this.scene.add(this.sunLight.target);

    this.rimLight = new THREE.DirectionalLight(0xc2e2ff, 0.55);
    this.rimLight.position.set(4, 6, -12);
    this.scene.add(this.rimLight);

    // Lightweight procedural environment map so metallic PBR armor & blades reflect skylight cleanly
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const envScene = new THREE.Scene();
    envScene.background = new THREE.Color(0x9dc4e5);
    const envKey = new THREE.DirectionalLight(0xfff5e4, 3.0);
    envKey.position.set(-4, 8, 6);
    envScene.add(envKey);
    envScene.add(new THREE.HemisphereLight(0xdbeafe, 0x3b2f28, 2.2));
    this.scene.environment = pmrem.fromScene(envScene, 0.04).texture;
    pmrem.dispose();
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

  setShadowStyle(style) {
    this.shadowStyle = style === 'shadow' ? 'shadow' : '3d';
    const isShadow = this.shadowStyle === 'shadow';

    if (isShadow) {
      this.skyMat.uniforms.topColor.value.setHex(0x160a24);
      this.skyMat.uniforms.horizonColor.value.setHex(0xf97316);
      this.scene.fog.color.setHex(0x2a1428);
      this.sunLight.intensity = 1.15;
      this.hemiLight.intensity = 0.45;
      this.rimLight.color.setHex(0xfb923c);
      this.rimLight.intensity = 1.85;
    } else {
      this.skyMat.uniforms.topColor.value.setHex(0x3478b4);
      this.skyMat.uniforms.horizonColor.value.setHex(0xdcf0fc);
      this.scene.fog.color.setHex(0xcde2f0);
      this.sunLight.intensity = 2.35;
      this.hemiLight.intensity = 0.95;
      this.rimLight.color.setHex(0xc2e2ff);
      this.rimLight.intensity = 0.55;
    }

    for (const sl of [1, 2]) {
      for (const entry of Object.values(this.modelCache[sl])) {
        entry.root.traverse((obj) => {
          if (obj.isMesh && obj.userData.origMat) {
            obj.material = isShadow ? obj.userData.shadowMat : obj.userData.origMat;
          }
        });
      }
    }
  }

  toggleShadowStyle() {
    this.setShadowStyle(this.shadowStyle === '3d' ? 'shadow' : '3d');
    return this.shadowStyle;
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

    setProg(18, 'Loading DATM Campus Gate 3D Arena…');
    const arenaGltf = await this.loader.loadAsync('./assets/datm_arena.glb');
    arenaGltf.scene.traverse((obj) => {
      if (obj.isMesh) {
        const isGround = obj.name.includes('Street_Asphalt') || obj.name.includes('Checker') || obj.name.includes('Courtyard_Floor');
        obj.castShadow = !isGround;
        obj.receiveShadow = true;
        if (obj.name === 'ArenaCone_L') {
          this.stageProps.coneL = obj;
          obj.userData.baseRotZ = obj.rotation.z;
        } else if (obj.name === 'ArenaCone_R') {
          this.stageProps.coneR = obj;
          obj.userData.baseRotZ = obj.rotation.z;
        }
      }
    });
    this.scene.add(arenaGltf.scene);
    this._addArenaFloorMarkers();

    setProg(38, 'Loading Naruto Uzumaki rigged fighter…');
    this.glbBuffers.naruto = await (await fetch(HEROES.naruto.file)).arrayBuffer();
    await this._ensureSlotModel(1, 'naruto');

    setProg(58, 'Loading Itachi Uchiha rigged fighter…');
    this.glbBuffers.itachi = await (await fetch(HEROES.itachi.file)).arrayBuffer();
    await this._ensureSlotModel(2, 'itachi');

    setProg(76, 'Loading Zyrethia (Onyx Ghostblade) rigged fighter…');
    this.glbBuffers.zyrethia = await (await fetch(HEROES.zyrethia.file)).arrayBuffer();

    setProg(92, 'Loading Victor Von Doom rigged fighter…');
    this.glbBuffers.doom = await (await fetch(HEROES.doom.file)).arrayBuffer();

    await this.setupMatchFighters('naruto', 'itachi');
    this.gameState = 'menu';
    setProg(100, 'Ready!');
    this.ui.loadingScreen.classList.add('hidden');
    this.ui.menuScreen.classList.remove('hidden');
    this._snapCameraImmediate();
    this._animate();
  }

  _addArenaFloorMarkers() {
    const ringGeo = new THREE.RingGeometry(0.42, 0.50, 28);
    ringGeo.rotateX(-Math.PI / 2);
    this.rings = [
      new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.72, side: THREE.DoubleSide })),
      new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0xe11d48, transparent: true, opacity: 0.72, side: THREE.DoubleSide })),
    ];
    this.rings.forEach((r) => {
      r.visible = true;
      this.scene.add(r);
    });
  }

  async _ensureSlotModel(slot, charId) {
    if (this.modelCache[slot][charId]) return this.modelCache[slot][charId];
    const buf = this.glbBuffers[charId];
    const gltf = await this.loader.parseAsync(buf.slice(0), './assets/');
    const root = gltf.scene;
    const cfg = HEROES[charId];

    const shadowMat = new THREE.MeshStandardMaterial({
      color: 0x05050a,
      roughness: 0.92,
      metalness: 0.08,
      emissive: cfg.shadowGlow,
      emissiveIntensity: 0.65,
    });

    root.traverse((obj) => {
      if (obj.isMesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
        obj.frustumCulled = false;
        if (obj.material?.isMeshStandardMaterial && (charId === 'zyrethia' || charId === 'doom')) {
          obj.material.envMapIntensity = 1.35;
        }
        obj.userData.origMat = obj.material;
        obj.userData.shadowMat = shadowMat;
        if (this.shadowStyle === 'shadow') {
          obj.material = shadowMat;
        }
      }
    });
    root.visible = false;
    this.scene.add(root);

    const mixer = new THREE.AnimationMixer(root);
    const actions = {};
    const oneShotClips = new Set(['Jump', 'JumpKick', 'Dash', 'LowKick', 'Punch', 'Uppercut', 'Kick', 'Special', 'Hit', 'KO']);
    for (const clip of gltf.animations) {
      const key = clip.name.split('_').pop();
      const act = mixer.clipAction(clip);
      if (oneShotClips.has(key)) {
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
      cfg: HEROES[charId],
      model,
      pos: new THREE.Vector3(slot === 1 ? ARENA.p1SpawnX : ARENA.p2SpawnX, 0, ARENA.laneZ),
      vel: new THREE.Vector3(),
      yaw: slot === 1 ? Math.PI * 0.44 : -Math.PI * 0.44,
      hp: 100,
      maxHp: 100,
      superMeter: 25,
      onGround: true,
      crouch: false,
      blocking: false,
      state: 'idle',
      stateTime: 0,
      attackType: null,
      attackDidHit: false,
      attackSeq: 0,
      hitStun: 0,
      dashTimer: 0,
      bounceLeft: 1,
      wallBounced: false,
      squashY: 1.0,
      squashVel: 0.0,
      leanZ: 0.0,
      dustAcc: 0.0,
      comboCount: 0,
      comboResetTimer: 0,
      curClip: null,
    };
  }

  async setupMatchFighters(p1CharId, p2CharId) {
    for (const sl of [1, 2]) {
      for (const m of Object.values(this.modelCache[sl])) {
        m.root.visible = false;
      }
    }
    const m1 = await this._ensureSlotModel(1, p1CharId);
    const m2 = await this._ensureSlotModel(2, p2CharId);
    m1.root.visible = true;
    m2.root.visible = true;
    this.rings?.[0]?.material.color.setHex(HEROES[p1CharId]?.auraColor || 0xf59e0b);
    this.rings?.[1]?.material.color.setHex(HEROES[p2CharId]?.auraColor || 0xe11d48);

    this.fighters[0] = this._makeFighterObj(1, p1CharId, m1);
    this.fighters[1] = this._makeFighterObj(2, p2CharId, m2);
    this._resetRoundPositions();
  }

  _resetRoundPositions() {
    const [f1, f2] = this.fighters;
    if (!f1 || !f2) return;

    for (const f of this.fighters) {
      f.pos.set(f.slot === 1 ? ARENA.p1SpawnX : ARENA.p2SpawnX, 0, ARENA.laneZ);
      f.vel.set(0, 0, 0);
      f.yaw = f.slot === 1 ? Math.PI * 0.44 : -Math.PI * 0.44;
      f.hp = f.maxHp;
      f.crouch = false;
      f.blocking = false;
      f.state = 'idle';
      f.stateTime = 0;
      f.attackType = null;
      f.attackDidHit = false;
      f.hitStun = 0;
      f.bounceLeft = 1;
      f.wallBounced = false;
      f.squashY = 1.0;
      f.squashVel = 0.0;
      f.leanZ = 0.0;
      f.comboCount = 0;
      f.model.root.position.copy(f.pos);
      f.model.root.rotation.set(0, f.yaw, 0);
      f.model.root.scale.set(1, 1, 1);
      this._playClip(f, 'FightIdle', 0.05);
    }

    this.koSlowTimer = 0;
    this.hitstop = 0;
    this.seenHitSeqs.clear();
  }

  async startMatch({ mode, p1Char, p2Char, mySlot = 1, aiDifficulty = 'medium' }) {
    this.mode = (mode === 'wifi' || mode === 'online') ? 'wifi' : 'solo';
    this.aiDifficulty = aiDifficulty;
    this.mySlot = mySlot;
    this.round = 1;
    this.p1Wins = 0;
    this.p2Wins = 0;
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
      this.ui.hudNetPill.classList.toggle('hidden', this.mode !== 'wifi');
    }
    if (this.ui.pcHints) {
      this.ui.pcHints.classList.toggle('hidden', this.input.touchVisible);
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
    this.phaseTimer = 1.3;
    this._resetRoundPositions();
    this._snapCameraImmediate();
    this.showBanner(`ROUND ${r}`, 1.15);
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
      if (this.mode === 'solo') tag = ' (AI)';
      else if (this.mode === 'wifi' && this.mySlot === 2) tag = ' (YOU)';
      this.ui.p2Name.textContent = `P2 · ${f2.cfg.name.toUpperCase()}${tag}`;
    }
  }

  _playClip(fighter, name, fade = 0.10) {
    const acts = fighter.model.actions;
    const next = acts[name] || acts.FightIdle || acts.Idle;
    if (!next) return;
    const isOneShot = ['Jump', 'JumpKick', 'Dash', 'LowKick', 'Punch', 'Uppercut', 'Kick', 'Special', 'Hit', 'KO'].includes(name);
    if (fighter.curClip === name && !isOneShot) return;

    const prev = fighter.curClip ? acts[fighter.curClip] : null;
    const speed = name === 'Walk' || name === 'Run' ? 1.25 : name === 'Dash' ? 1.4 : 1.0;
    next.reset().setEffectiveTimeScale(speed).setEffectiveWeight(1.0).play();
    if (prev && prev !== next) {
      prev.crossFadeTo(next, fade, true);
    }
    fighter.curClip = name;
  }

  showBanner(msg, dur = 1.2) {
    if (!this.ui.centerBanner) return;
    this.ui.centerBanner.textContent = msg;
    this.ui.centerBanner.classList.remove('hidden');
    this.bannerTimer = dur;
  }

  showToast(msg, dur = 1.8) {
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
    sound.stopClips(0.08);
    this.gameState = 'menu';
    this.ui.hud.classList.add('hidden');
    this.ui.pauseScreen.classList.add('hidden');
    this.ui.endScreen.classList.add('hidden');
    this.ui.menuScreen.classList.remove('hidden');
  }

  // -------------------------------------------------------------------------
  // Wi-Fi 1v1 Sync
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
        yaw: Number(msg.yaw),
        hp: Number(msg.hp),
        superMeter: Number(msg.sup),
        blocking: Boolean(msg.blk),
        crouch: Boolean(msg.cr),
        state: msg.st || 'idle',
        attackType: msg.st && MOVES[msg.st] ? msg.st : null,
        clip: msg.anim || 'FightIdle',
        leanZ: Number(msg.lz || 0),
        squashY: Number(msg.sy || 1),
      };
      if (rf.curClip !== rf.netTarget.clip) {
        this._playClip(rf, rf.netTarget.clip, 0.08);
      }
      if (msg.atkSeq && msg.atkSeq !== rf.lastRemoteAtkSeq) {
        rf.lastRemoteAtkSeq = msg.atkSeq;
        if (msg.atkKind === 'special') sound.playSpecialCast(rf.charId, rf.pos.x, rf.slot);
        else if (msg.atkKind === 'dash') sound.playDash(rf.charId, rf.pos.x, rf.slot);
        else if (msg.atkKind === 'jump') sound.playJump(rf.charId, rf.pos.x, rf.slot);
        else if (msg.atkKind) {
          const heavy = msg.atkKind === 'kick' || msg.atkKind === 'jumpkick' || msg.atkKind === 'uppercut';
          sound.playWhoosh(rf.charId, rf.pos.x, heavy, rf.slot);
        }
      }
    });

    this.net.on('hit_attempt', (msg) => {
      if (this.mode !== 'wifi' || this.roundPhase !== 'fight') return;
      const me = this.fighters[this.mySlot - 1];
      if (!me || msg.targetSlot !== this.mySlot) return;
      if (this.seenHitSeqs.has(msg.seq)) return;
      this.seenHitSeqs.add(msg.seq);

      const attacker = this.fighters[msg.fromSlot - 1];

      if (attacker && me.attackType && MOVES[me.attackType] && !me.attackDidHit) {
        me.attackDidHit = true;
        me.vel.x = Math.sign(me.pos.x - attacker.pos.x || 1) * 4.2;
        const mx = (me.pos.x + attacker.pos.x) * 0.5;
        this._spawnSparks(new THREE.Vector3(mx, 1.25, ARENA.laneZ), 0xfef08a, 24);
        sound.playClash(mx);
        this.showBanner('CLASH!', 0.7);
        this.net.send({
          type: 'damage_ack',
          seq: msg.seq,
          clash: true,
          victimSlot: this.mySlot,
          attackerSlot: msg.fromSlot,
          newHp: me.hp,
          newSuper: Math.min(100, me.superMeter + 8),
          attackerSuper: Math.min(100, attacker.superMeter + 8),
        });
        return;
      }

      const res = this._applyDamageLocal(me, attacker, msg.attackType, msg.dmg, msg.chip, msg.knock, msg.popY || 0, msg.hitStun);
      this.net.send({
        type: 'damage_ack',
        seq: msg.seq,
        victimSlot: this.mySlot,
        attackerSlot: msg.fromSlot,
        newHp: me.hp,
        newSuper: me.superMeter,
        attackerSuper: attacker ? Math.min(100, attacker.superMeter + (res.blocked ? 5 : 14)) : 0,
        blocked: res.blocked,
        wallSlam: res.wallSlam,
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

      if (msg.clash) {
        victim.superMeter = msg.newSuper;
        if (attacker) {
          attacker.superMeter = msg.attackerSuper;
          attacker.vel.x = Math.sign(attacker.pos.x - victim.pos.x || -1) * 4.2;
        }
        const mx = (victim.pos.x + (attacker?.pos.x || 0)) * 0.5;
        this._spawnSparks(new THREE.Vector3(mx, 1.25, ARENA.laneZ), 0xfef08a, 24);
        sound.playClash(mx);
        this.showBanner('CLASH!', 0.7);
        return;
      }

      victim.hp = msg.newHp;
      victim.superMeter = msg.newSuper;
      if (attacker) {
        attacker.superMeter = Math.min(100, msg.attackerSuper ?? attacker.superMeter);
        attacker.comboCount = msg.blocked ? 0 : attacker.comboCount + 1;
        attacker.comboResetTimer = 1.4;
        if (!msg.blocked && attacker.comboCount >= 2) sound.playCombo(attacker.comboCount, attacker.pos.x);
      }

      const specY = MOVES[msg.attackType]?.hitY || 1.22;
      const impact = new THREE.Vector3(victim.pos.x, victim.pos.y + (victim.crouch ? 0.65 : specY), ARENA.laneZ);
      const colHex = msg.blocked ? 0x38bdf8 : msg.attackType === 'special' ? attacker?.cfg.auraColor || 0xf59e0b : 0xfde047;
      this._spawnSparks(impact, colHex, msg.blocked ? 10 : 22);

      if (msg.blocked) sound.playBlock(victim.charId, victim.pos.x, victim.slot);
      else if (msg.attackType === 'special') sound.playSpecialHit(victim.charId, victim.pos.x, victim.slot);
      else if (msg.attackType === 'uppercut') sound.playUppercutHit(victim.charId, victim.pos.x, victim.slot);
      else if (msg.attackType === 'kick' || msg.attackType === 'lowkick' || msg.attackType === 'jumpkick') {
        sound.playKickHit(victim.charId, victim.pos.x, victim.slot);
      } else sound.playPunchHit(victim.charId, victim.pos.x, victim.slot);

      if (msg.wallSlam) {
        this.showToast('WALL SLAM! +5', 1.1);
        sound.playWallSlam(victim.charId, victim.pos.x, victim.slot);
        if (victim.pos.x < 0) this.stageProps.velL = -7.5;
        else this.stageProps.velR = 7.5;
      }

      this.hitstop = msg.attackType === 'special' ? 0.085 : 0.045;
      this.shakeAmt = msg.attackType === 'special' ? 0.25 : 0.10;

      if (msg.ko) {
        victim.state = 'ko';
        this.koSlowTimer = 0.90;
        this._playClip(victim, 'KO', 0.06);
        sound.playKO(victim.charId, victim.pos.x, victim.slot);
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
        this.showBanner('FIGHT!', 0.85);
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
        this.showToast(`Opponent left Room ${this.net.roomCode || ''}`.trim(), 2.8);
        setTimeout(() => this.backToMenu(), 1200);
      }
    });
  }

  // -------------------------------------------------------------------------
  // Physics-Driven Combat Mechanics
  // -------------------------------------------------------------------------
  _startDash(fighter, dirX) {
    if (fighter.state !== 'idle' || !fighter.onGround || dirX === 0) return;
    fighter.state = 'dash';
    fighter.stateTime = 0;
    fighter.dashTimer = 0.24;
    fighter.blocking = false;
    fighter.crouch = false;
    fighter.vel.x = dirX * fighter.cfg.dashSpeed * 1.12;
    fighter.squashY = 0.92;
    fighter.leanZ = -dirX * 0.14;
    fighter.attackSeq = ++this.attackSeq;
    sound.playDash(fighter.charId, fighter.pos.x, fighter.slot);
    this._playClip(fighter, 'Dash', 0.05);
    this._spawnDust(new THREE.Vector3(fighter.pos.x, 0.06, ARENA.laneZ), -dirX, 8);
    if (this.mode === 'wifi' && fighter.slot === this.mySlot) {
      this._sendMyNetState(true, 'dash');
    }
  }

  _startAttack(fighter, kind) {
    const canAirKick = kind === 'jumpkick' && !fighter.onGround && fighter.state === 'idle';
    if (!canAirKick && (fighter.state !== 'idle' || !fighter.onGround)) return false;

    const spec = MOVES[kind];
    if (!spec) return false;
    if (kind === 'special' && fighter.superMeter < spec.superCost) {
      if (fighter.slot === this.mySlot || this.mode !== 'wifi') {
        this.showToast('Need 50% SHADOW energy!', 1.2);
      }
      return false;
    }

    if (kind === 'special') {
      fighter.superMeter -= spec.superCost;
      fighter.squashY = 1.07;
      sound.playSpecialCast(fighter.charId, fighter.pos.x, fighter.slot);
      this._spawnSparks(new THREE.Vector3(fighter.pos.x, 1.1, ARENA.laneZ), fighter.cfg.auraColor, 20);
      this._spawnDust(new THREE.Vector3(fighter.pos.x, 0.06, ARENA.laneZ), -(fighter.yaw >= 0 ? 1 : -1), 10);
    } else {
      const heavy = kind === 'kick' || kind === 'jumpkick' || kind === 'uppercut';
      sound.playWhoosh(fighter.charId, fighter.pos.x, heavy, fighter.slot);
    }

    fighter.state = kind;
    fighter.stateTime = 0;
    fighter.attackType = kind;
    fighter.attackDidHit = false;
    fighter.blocking = false;
    fighter.crouch = false;
    fighter.attackSeq = ++this.attackSeq;

    this._playClip(fighter, spec.clip, 0.05);
    if (this.mode === 'wifi' && fighter.slot === this.mySlot) {
      this._sendMyNetState(true, kind);
    }
    return true;
  }

  _getMoveDamage(fighter, kind) {
    const c = fighter.cfg;
    if (kind === 'punch') return c.punchDmg;
    if (kind === 'uppercut') return c.uppercutDmg;
    if (kind === 'kick') return c.kickDmg;
    if (kind === 'lowkick') return c.lowKickDmg;
    if (kind === 'jumpkick') return c.jumpKickDmg;
    return c.specialDmg;
  }

  _triggerWallSlam(victim, knockSign) {
    if (victim.wallBounced) return false;
    victim.wallBounced = true;
    victim.hp = Math.max(0, victim.hp - 5);
    victim.vel.x = -knockSign * Math.max(2.6, Math.abs(victim.vel.x) * 0.62);
    victim.vel.y = Math.max(victim.vel.y, 2.3);
    victim.onGround = false;
    if (victim.pos.x < 0) this.stageProps.velL = -8.5;
    else this.stageProps.velR = 8.5;
    sound.playWallSlam(victim.charId, victim.pos.x, victim.slot);
    this._spawnSparks(new THREE.Vector3(victim.pos.x, Math.max(0.8, victim.pos.y + 0.7), ARENA.laneZ), 0xf97316, 16);
    this.showToast('WALL SLAM! +5', 1.1);
    return true;
  }

  _applyDamageLocal(victim, attacker, kind, dmg, chip, knock, popY, hitStun) {
    const isBlocked = victim.blocking && victim.state === 'idle' && victim.onGround && !(kind === 'lowkick' && !victim.crouch);
    const actualDmg = isBlocked ? chip : dmg;
    victim.hp = Math.max(0, victim.hp - actualDmg);
    victim.superMeter = Math.min(100, victim.superMeter + (isBlocked ? 10 : 8));
    victim.wallBounced = false;
    victim.bounceLeft = 1;

    const knockSign = attacker ? Math.sign(victim.pos.x - attacker.pos.x) || 1 : 1;
    const kScale = isBlocked ? 0.45 : 1.0;
    victim.vel.x = knockSign * knock * kScale;
    victim.leanZ = -knockSign * (isBlocked ? 0.08 : 0.24);
    victim.squashY = isBlocked ? 0.94 : 0.89;

    if (!isBlocked && popY > 0) {
      victim.vel.y = Math.max(victim.vel.y, popY);
      victim.onGround = false;
    }

    let wallSlam = false;
    if (!isBlocked && (victim.pos.x <= ARENA.minX + 0.16 || victim.pos.x >= ARENA.maxX - 0.16)) {
      wallSlam = this._triggerWallSlam(victim, knockSign);
    }

    const specY = MOVES[kind]?.hitY || 1.2;
    const impactColor = isBlocked ? 0x38bdf8 : kind === 'special' ? attacker?.cfg.auraColor || 0xf59e0b : 0xfde047;
    this._spawnSparks(new THREE.Vector3(victim.pos.x, victim.pos.y + (victim.crouch ? 0.65 : specY), ARENA.laneZ), impactColor, isBlocked ? 10 : 22);

    if (victim.hp <= 0) {
      victim.state = 'ko';
      victim.hitStun = 99;
      victim.vel.y = Math.max(victim.vel.y, 2.8);
      victim.onGround = false;
      this.koSlowTimer = 0.90;
      this._playClip(victim, 'KO', 0.06);
      sound.playKO(victim.charId, victim.pos.x, victim.slot);
      this.hitstop = 0.11;
      this.shakeAmt = 0.30;
    } else if (isBlocked) {
      sound.playBlock(victim.charId, victim.pos.x, victim.slot);
      this.hitstop = 0.03;
      this.shakeAmt = 0.04;
    } else {
      victim.state = 'hit';
      victim.stateTime = 0;
      victim.hitStun = hitStun;
      this._playClip(victim, 'Hit', 0.05);
      if (kind === 'special') sound.playSpecialHit(victim.charId, victim.pos.x, victim.slot);
      else if (kind === 'uppercut') sound.playUppercutHit(victim.charId, victim.pos.x, victim.slot);
      else if (kind === 'kick' || kind === 'lowkick' || kind === 'jumpkick') {
        sound.playKickHit(victim.charId, victim.pos.x, victim.slot);
      } else sound.playPunchHit(victim.charId, victim.pos.x, victim.slot);
      this.hitstop = kind === 'special' ? 0.085 : 0.045;
      this.shakeAmt = kind === 'special' ? 0.25 : 0.10;
    }

    return { blocked: isBlocked, wallSlam };
  }

  _checkAttackHit(attacker, defender) {
    if (!attacker.attackType || attacker.attackDidHit) return;
    const spec = MOVES[attacker.attackType];
    if (!spec || attacker.stateTime < spec.hitStart || attacker.stateTime > spec.hitEnd) return;

    const maxRange = attacker.attackType === 'kick' ? attacker.cfg.kickRange : spec.range;
    const dx = defender.pos.x - attacker.pos.x;
    const dist = Math.abs(dx);
    const dy = Math.abs(defender.pos.y - attacker.pos.y);
    if (dist > maxRange || dy > 1.35) return;

    const facingSign = attacker.yaw >= 0 ? 1 : -1;
    if (dx * facingSign < -0.18) return;

    if (spec.highOnly && defender.crouch && defender.onGround) return;
    if (spec.lowOnly && defender.pos.y > 0.35) return;

    attacker.attackDidHit = true;
    const dmg = this._getMoveDamage(attacker, attacker.attackType);

    if (this.mode === 'wifi') {
      this.net.send({
        type: 'hit_attempt',
        targetSlot: defender.slot,
        seq: attacker.attackSeq,
        attackType: attacker.attackType,
        dmg,
        chip: spec.chip,
        knock: spec.knock,
        popY: spec.popY || 0,
        hitStun: spec.hitStun,
      });
      return;
    }

    if (defender.attackType && MOVES[defender.attackType] && !defender.attackDidHit && defender.stateTime >= MOVES[defender.attackType].hitStart * 0.6) {
      defender.attackDidHit = true;
      attacker.vel.x = -facingSign * 4.2;
      defender.vel.x = facingSign * 4.2;
      attacker.superMeter = Math.min(100, attacker.superMeter + 8);
      defender.superMeter = Math.min(100, defender.superMeter + 8);
      const mx = (attacker.pos.x + defender.pos.x) * 0.5;
      this._spawnSparks(new THREE.Vector3(mx, 1.25, ARENA.laneZ), 0xfef08a, 24);
      sound.playClash(mx);
      this.showBanner('CLASH!', 0.7);
      return;
    }

    const res = this._applyDamageLocal(defender, attacker, attacker.attackType, dmg, spec.chip, spec.knock, spec.popY || 0, spec.hitStun);
    attacker.superMeter = Math.min(100, attacker.superMeter + (spec.superGain || 8));
    if (!res.blocked) {
      attacker.comboCount += 1;
      attacker.comboResetTimer = 1.4;
      if (attacker.comboCount >= 2) sound.playCombo(attacker.comboCount, attacker.pos.x);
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
    this.phaseTimer = 2.6;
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
    const winner = this.fighters[winnerSlot - 1];
    sound.playVictory(winner?.charId || 'naruto', winner?.pos.x || 0, winner?.slot);
    const wName = winner ? winner.cfg.name.toUpperCase() : `PLAYER ${winnerSlot}`;
    if (this.ui.endBadge) this.ui.endBadge.textContent = `MATCH COMPLETE · ${this.p1Wins} - ${this.p2Wins}`;
    if (this.ui.endTitle) this.ui.endTitle.textContent = `P${winnerSlot} · ${wName} WINS!`;
    if (this.ui.endSummary) {
      this.ui.endSummary.textContent =
        this.mode === 'wifi'
          ? 'Both fighters can tap Request Rematch to fight again!'
          : 'Shadow Fight Victory at the DATM Campus Gate Arena!';
    }
    if (this.ui.btnPlayAgain) {
      this.ui.btnPlayAgain.disabled = false;
      this.ui.btnPlayAgain.textContent = this.mode === 'wifi' ? 'Request Rematch' : 'Rematch';
    }
    this.ui.endScreen.classList.remove('hidden');
  }

  // -------------------------------------------------------------------------
  // Tactical Shadow Fight AI
  // -------------------------------------------------------------------------
  _getAiInput(dt, ai, player) {
    this._aiDecisionTimer -= dt;
    const dx = player.pos.x - ai.pos.x;
    const dist = Math.abs(dx);
    const dir = Math.sign(dx) || -1;

    const out = {
      moveX: this._aiIntent.moveX,
      crouch: this._aiIntent.crouch,
      blocking: this._aiIntent.blocking,
      punch: false,
      kick: false,
      special: false,
      jump: false,
      dashDir: 0,
    };

    if (this._aiDecisionTimer > 0) return out;
    const diffCfg =
      this.aiDifficulty === 'hard'
        ? { react: 0.14, guardProb: 0.65, aggro: 0.72 }
        : this.aiDifficulty === 'easy'
        ? { react: 0.34, guardProb: 0.25, aggro: 0.35 }
        : { react: 0.22, guardProb: 0.45, aggro: 0.52 };

    this._aiDecisionTimer = diffCfg.react + Math.random() * 0.12;
    this._aiIntent.crouch = false;
    this._aiIntent.blocking = false;

    const playerAtk = player.attackType;
    if (playerAtk && dist < 2.25 && Math.random() < diffCfg.guardProb) {
      if (playerAtk === 'punch' && Math.random() < 0.45) {
        this._aiIntent.crouch = true;
        out.crouch = true;
        if (Math.random() < 0.55) out.kick = true;
      } else {
        this._aiIntent.blocking = true;
        out.blocking = true;
      }
      this._aiIntent.moveX = 0;
      return out;
    }

    if (dist > 3.1 && Math.random() < 0.38) {
      out.dashDir = dir;
    } else if (dist > 1.75) {
      this._aiIntent.moveX = dir;
      out.moveX = dir;
      if (dist < 2.6 && Math.random() < 0.18) {
        out.jump = true;
      }
    } else if (!ai.onGround && dist < 2.0 && Math.random() < 0.65) {
      out.kick = true;
    } else if (dist <= 2.1 && ai.superMeter >= 50 && Math.random() < diffCfg.aggro * 0.55) {
      out.special = true;
    } else if (dist <= 1.7 && Math.random() < diffCfg.aggro) {
      const r = Math.random();
      if (r < 0.32) out.punch = true;
      else if (r < 0.58) out.kick = true;
      else if (r < 0.80) {
        out.crouch = true;
        out.kick = true;
      } else {
        out.crouch = true;
        out.punch = true;
      }
      this._aiIntent.moveX = 0;
    } else {
      this._aiIntent.moveX = Math.random() < 0.5 ? -dir : 0;
      out.moveX = this._aiIntent.moveX;
    }

    return out;
  }

  // -------------------------------------------------------------------------
  // Weighty Physics Simulation (Acceleration, Hang-Time, Bounce, Lean, Recoil)
  // -------------------------------------------------------------------------
  _updateFighterLocal(fighter, foe, inp, dt) {
    if (fighter.comboResetTimer > 0) {
      fighter.comboResetTimer -= dt;
      if (fighter.comboResetTimer <= 0) fighter.comboCount = 0;
    }

    if ((fighter.state === 'idle' || fighter.state === 'dash') && foe) {
      const sign = foe.pos.x >= fighter.pos.x ? 1 : -1;
      const targetYaw = sign * Math.PI * 0.44;
      let diff = targetYaw - fighter.yaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      fighter.yaw += diff * Math.min(1, dt * 15);
    }

    const canControl = this.roundPhase === 'fight' && fighter.state === 'idle';
    const facingSign = fighter.yaw >= 0 ? 1 : -1;
    const holdingAway = canControl && inp.moveX * facingSign < -0.35 && foe && Math.abs(foe.pos.x - fighter.pos.x) < 2.9 && Boolean(foe.attackType);

    fighter.crouch = canControl && Boolean(inp.crouch) && fighter.onGround && !inp.blocking;
    fighter.blocking = canControl && fighter.onGround && (Boolean(inp.blocking) || holdingAway);

    // Trigger jump, air kick, ground strikes, dash
    if (canControl) {
      if (inp.jump && fighter.onGround && !fighter.blocking) {
        fighter.vel.y = 6.95;
        fighter.vel.x = inp.moveX * fighter.cfg.moveSpeed * 1.15 + fighter.vel.x * 0.25;
        fighter.onGround = false;
        fighter.crouch = false;
        fighter.squashY = 1.09;
        this._playClip(fighter, 'Jump', 0.06);
        sound.playJump(fighter.charId, fighter.pos.x, fighter.slot);
        this._spawnDust(new THREE.Vector3(fighter.pos.x, 0.05, ARENA.laneZ), 0, 6);
        if (this.mode === 'wifi' && fighter.slot === this.mySlot) {
          this._sendMyNetState(true, 'jump');
        }
      } else if (!fighter.onGround && inp.kick) {
        this._startAttack(fighter, 'jumpkick');
      } else if (fighter.onGround && !fighter.blocking) {
        if (inp.special) this._startAttack(fighter, 'special');
        else if (inp.kick) this._startAttack(fighter, fighter.crouch ? 'lowkick' : 'kick');
        else if (inp.punch) this._startAttack(fighter, fighter.crouch ? 'uppercut' : 'punch');
        else if (inp.dashDir) this._startDash(fighter, inp.dashDir);
      }
    }

    // Horizontal motion with real traction / inertia / aerodynamic friction
    if (fighter.state === 'dash') {
      fighter.stateTime += dt;
      fighter.dashTimer -= dt;
      fighter.vel.x *= Math.exp(-dt * 4.2);
      fighter.dustAcc += dt;
      if (fighter.dustAcc > 0.055) {
        fighter.dustAcc = 0;
        this._spawnDust(new THREE.Vector3(fighter.pos.x, 0.05, ARENA.laneZ), -Math.sign(fighter.vel.x), 2);
      }
      if (fighter.dashTimer <= 0) fighter.state = 'idle';
    } else if (MOVES[fighter.state]) {
      fighter.stateTime += dt;
      const spec = MOVES[fighter.state];
      if (fighter.onGround) {
        if (fighter.stateTime < spec.hitStart * 1.15) {
          const targetLunge = facingSign * spec.lunge;
          fighter.vel.x += (targetLunge - fighter.vel.x) * Math.min(1, dt * 22);
        } else {
          fighter.vel.x *= Math.exp(-dt * 12);
        }
      }
      if (foe) this._checkAttackHit(fighter, foe);
      if (fighter.stateTime >= spec.total) {
        fighter.state = 'idle';
        fighter.attackType = null;
      }
    } else if (fighter.state === 'hit') {
      fighter.hitStun -= dt;
      const drag = fighter.onGround ? 6.5 : 1.8;
      fighter.vel.x *= Math.exp(-dt * drag);
      if (fighter.onGround && Math.abs(fighter.vel.x) > 1.8) {
        fighter.dustAcc += dt;
        if (fighter.dustAcc > 0.06) {
          fighter.dustAcc = 0;
          this._spawnDust(new THREE.Vector3(fighter.pos.x, 0.05, ARENA.laneZ), 0, 2);
        }
      }
      if (fighter.hitStun <= 0 && fighter.onGround) fighter.state = 'idle';
    } else if (fighter.state === 'ko' || fighter.state === 'victory') {
      fighter.vel.x *= Math.exp(-dt * (fighter.onGround ? 5.8 : 1.5));
    } else if (canControl) {
      if (fighter.onGround) {
        const targetVx = (fighter.blocking || fighter.crouch || Math.abs(inp.moveX) < 0.08) ? 0 : inp.moveX * fighter.cfg.moveSpeed;
        const rate = Math.abs(targetVx) > 0.1 ? 38 : 22;
        if (targetVx * fighter.vel.x < -1.5) {
          this._spawnDust(new THREE.Vector3(fighter.pos.x, 0.05, ARENA.laneZ), -Math.sign(targetVx), 2);
        }
        fighter.vel.x += (targetVx - fighter.vel.x) * Math.min(1, dt * rate);
      } else {
        // Gentle air steering preserving jump arc momentum
        fighter.vel.x += (inp.moveX * fighter.cfg.moveSpeed * 0.9 - fighter.vel.x) * Math.min(1, dt * 4.5);
      }
    }

    // Asymmetric Shadow Fight gravity (subtle apex hang + brisk fall)
    const preVy = fighter.vel.y;
    if (!fighter.onGround) {
      const grav = Math.abs(fighter.vel.y) < 1.45 ? 13.5 : 22.0;
      fighter.vel.y -= grav * dt;
    }

    fighter.pos.x += fighter.vel.x * dt;
    fighter.pos.y += fighter.vel.y * dt;
    fighter.pos.z = THREE.MathUtils.lerp(fighter.pos.z, ARENA.laneZ, Math.min(1, dt * 12));

    // Mid-flight live wall ricochet on hard knockback
    if ((fighter.state === 'hit' || fighter.state === 'ko') && !fighter.wallBounced && Math.abs(fighter.vel.x) > 2.2) {
      if (fighter.pos.x <= ARENA.minX + 0.08 || fighter.pos.x >= ARENA.maxX - 0.08) {
        this._triggerWallSlam(fighter, Math.sign(fighter.pos.x));
      }
    }

    // Ground landing & air juggle bounce
    if (fighter.pos.y <= 0) {
      if (!fighter.onGround && preVy < -2.2) {
        if ((fighter.state === 'hit' || fighter.state === 'ko') && fighter.bounceLeft > 0 && -preVy > 3.7) {
          fighter.bounceLeft = 0;
          fighter.pos.y = 0.02;
          fighter.vel.y = Math.min(3.4, -preVy * 0.35);
          fighter.vel.x *= 0.72;
          fighter.onGround = false;
          fighter.squashY = 0.85;
          sound.playBounce(fighter.pos.x, -preVy);
          this._spawnDust(new THREE.Vector3(fighter.pos.x, 0.06, ARENA.laneZ), 0, 9);
        } else {
          fighter.pos.y = 0;
          fighter.vel.y = 0;
          fighter.onGround = true;
          fighter.bounceLeft = 1;
          fighter.squashY = Math.max(0.86, 1.0 - (-preVy * 0.015));
          sound.playLand(fighter.pos.x, -preVy);
          this._spawnDust(new THREE.Vector3(fighter.pos.x, 0.05, ARENA.laneZ), 0, 5);
        }
      } else {
        fighter.pos.y = 0;
        fighter.vel.y = 0;
        fighter.onGround = true;
        fighter.bounceLeft = 1;
      }
      if (fighter.onGround && fighter.state === 'jumpkick') {
        fighter.state = 'idle';
        fighter.attackType = null;
      }
    }

    fighter.pos.x = THREE.MathUtils.clamp(fighter.pos.x, ARENA.minX, ARENA.maxX);

    // Damped spring squash & stretch + dynamic forward/recoil tilt
    const sqForce = (1.0 - fighter.squashY) * 210 - fighter.squashVel * 16;
    fighter.squashVel += sqForce * dt;
    fighter.squashY = THREE.MathUtils.clamp(fighter.squashY + fighter.squashVel * dt, 0.82, 1.15);
    const invXZ = 1.0 / Math.sqrt(fighter.squashY);

    let targetLean = 0;
    if (fighter.state === 'dash') targetLean = -Math.sign(fighter.vel.x) * 0.14;
    else if (fighter.state === 'hit') targetLean = Math.sign(fighter.vel.x) * 0.18;
    else if (fighter.state === 'idle' && Math.abs(fighter.vel.x) > 1.2) targetLean = -Math.sign(fighter.vel.x) * 0.05;
    fighter.leanZ += (targetLean - fighter.leanZ) * Math.min(1, dt * 14);

    if (fighter.state === 'idle') {
      if (!fighter.onGround) {
        this._playClip(fighter, 'Jump', 0.07);
      } else if (fighter.blocking) {
        this._playClip(fighter, 'Block', 0.07);
      } else if (fighter.crouch) {
        this._playClip(fighter, 'Crouch', 0.07);
      } else if (Math.abs(fighter.vel.x) > 0.35) {
        const fast = Math.abs(fighter.vel.x) > 3.2;
        this._playClip(fighter, fast ? 'Run' : 'Walk', 0.09);
        sound.playFootstep(fighter.charId, fighter.pos.x, fast, fighter.slot);
      } else {
        this._playClip(fighter, 'FightIdle', 0.10);
      }
    }

    fighter.model.root.position.copy(fighter.pos);
    fighter.model.root.rotation.set(0, fighter.yaw, fighter.leanZ);
    fighter.model.root.scale.set(invXZ, fighter.squashY, invXZ);
  }

  _updateRemoteFighter(rf, dt) {
    const t = rf.netTarget;
    if (t) {
      const blend = Math.min(1, dt * 18);
      rf.pos.x = THREE.MathUtils.lerp(rf.pos.x, t.x, blend);
      rf.pos.y = THREE.MathUtils.lerp(rf.pos.y, t.y, blend);
      rf.pos.z = ARENA.laneZ;
      let dYaw = t.yaw - rf.yaw;
      while (dYaw > Math.PI) dYaw -= Math.PI * 2;
      while (dYaw < -Math.PI) dYaw += Math.PI * 2;
      rf.yaw += dYaw * blend;
      rf.hp = t.hp;
      rf.superMeter = t.superMeter;
      rf.blocking = t.blocking;
      rf.crouch = t.crouch;
      rf.state = t.state;
      rf.attackType = t.attackType;
      rf.leanZ = THREE.MathUtils.lerp(rf.leanZ, t.leanZ, blend);
      rf.squashY = THREE.MathUtils.lerp(rf.squashY, t.squashY, blend);
    }
    const invXZ = 1.0 / Math.sqrt(Math.max(0.8, rf.squashY));
    rf.model.root.position.copy(rf.pos);
    rf.model.root.rotation.set(0, rf.yaw, rf.leanZ);
    rf.model.root.scale.set(invXZ, rf.squashY, invXZ);
  }

  _resolveBodySeparation() {
    const [f1, f2] = this.fighters;
    if (!f1 || !f2 || f1.state === 'ko' || f2.state === 'ko') return;
    if (Math.abs(f1.pos.y - f2.pos.y) > 0.72) return;
    const dx = f2.pos.x - f1.pos.x;
    const minDist = 0.80;
    if (Math.abs(dx) < minDist) {
      const sign = dx >= 0 ? 1 : -1;
      const overlap = minDist - Math.abs(dx);
      const push = overlap * 0.5;
      f1.pos.x = THREE.MathUtils.clamp(f1.pos.x - sign * push, ARENA.minX, ARENA.maxX);
      f2.pos.x = THREE.MathUtils.clamp(f2.pos.x + sign * push, ARENA.minX, ARENA.maxX);
    }
  }

  _sendMyNetState(force = false, atkKind = null) {
    if (this.mode !== 'wifi') return;
    const me = this.fighters[this.mySlot - 1];
    if (!me) return;
    this.net.send({
      type: 'state',
      x: Number(me.pos.x.toFixed(3)),
      y: Number(me.pos.y.toFixed(3)),
      yaw: Number(me.yaw.toFixed(3)),
      hp: Math.round(me.hp),
      sup: Math.round(me.superMeter),
      blk: me.blocking ? 1 : 0,
      cr: me.crouch ? 1 : 0,
      lz: Number(me.leanZ.toFixed(3)),
      sy: Number(me.squashY.toFixed(3)),
      st: me.state,
      anim: me.curClip || 'FightIdle',
      atkSeq: force ? me.attackSeq : 0,
      atkKind: force ? atkKind : null,
    });
  }

  _spawnSparks(pos, colorHex, count = 14) {
    const geo = new THREE.SphereGeometry(0.05, 6, 5);
    const mat = new THREE.MeshBasicMaterial({ color: colorHex });
    for (let i = 0; i < count; i++) {
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.copy(pos);
      this.scene.add(mesh);
      const ang = Math.random() * Math.PI * 2;
      const spd = 2.0 + Math.random() * 4.8;
      this.particles.push({
        mesh,
        vel: new THREE.Vector3(Math.cos(ang) * spd, 1.4 + Math.random() * 4.0, (Math.random() - 0.5) * 2.2),
        life: 0.24 + Math.random() * 0.28,
        grav: 10.5,
      });
    }
  }

  _spawnDust(pos, dirX = 0, count = 5) {
    const geo = new THREE.SphereGeometry(0.06, 6, 5);
    const mat = new THREE.MeshBasicMaterial({ color: 0xd6d3d1, transparent: true, opacity: 0.65 });
    for (let i = 0; i < count; i++) {
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.copy(pos);
      this.scene.add(mesh);
      this.particles.push({
        mesh,
        vel: new THREE.Vector3(dirX * (0.8 + Math.random() * 2.0) + (Math.random() - 0.5) * 1.4, 0.4 + Math.random() * 1.2, (Math.random() - 0.5) * 0.8),
        life: 0.22 + Math.random() * 0.18,
        grav: 2.0,
      });
    }
  }

  _updateParticlesAndProps(dt) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.scene.remove(p.mesh);
        this.particles.splice(i, 1);
        continue;
      }
      p.vel.y -= (p.grav ?? 9.8) * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      p.mesh.scale.setScalar(Math.max(0.1, p.life * 3.0));
    }

    // Harmonic spring-damper physics on DATM arena boundary cones
    const k = 75;
    const damp = 6.5;
    if (this.stageProps.coneL) {
      const acc = -k * this.stageProps.angleL - damp * this.stageProps.velL;
      this.stageProps.velL += acc * dt;
      this.stageProps.angleL += this.stageProps.velL * dt;
      this.stageProps.coneL.rotation.z = (this.stageProps.coneL.userData.baseRotZ || 0) + this.stageProps.angleL;
    }
    if (this.stageProps.coneR) {
      const acc = -k * this.stageProps.angleR - damp * this.stageProps.velR;
      this.stageProps.velR += acc * dt;
      this.stageProps.angleR += this.stageProps.velR * dt;
      this.stageProps.coneR.rotation.z = (this.stageProps.coneR.userData.baseRotZ || 0) + this.stageProps.angleR;
    }
  }

  _getDesiredCamera() {
    const [f1, f2] = this.fighters;
    if (!f1 || !f2) return { pos: this.camPos.clone(), look: this.camLook.clone() };

    const midX = (f1.pos.x + f2.pos.x) * 0.5;
    const dist = Math.abs(f2.pos.x - f1.pos.x);
    const maxY = Math.max(f1.pos.y, f2.pos.y);
    const aspect = Math.max(0.5, window.innerWidth / Math.max(1, window.innerHeight));
    const portraitPad = aspect < 1.0 ? (1.0 - aspect) * 4.4 : 0;

    if (this.gameState === 'menu') {
      return {
        pos: new THREE.Vector3(0.0, 1.85, 7.6 + portraitPad * 0.8),
        look: new THREE.Vector3(0.0, 1.55, -1.2),
      };
    }

    let zoomZ = THREE.MathUtils.clamp(4.85 + dist * 0.65 + portraitPad, 5.1, 10.2);
    let targetX = midX * 0.90;
    let targetY = 1.65 + dist * 0.06 + maxY * 0.35;

    if (this.koSlowTimer > 0) {
      const loser = f1.hp <= 0 ? f1 : f2.hp <= 0 ? f2 : null;
      if (loser) {
        targetX = THREE.MathUtils.lerp(targetX, loser.pos.x, 0.55);
        zoomZ -= 1.35;
        targetY = 1.35 + loser.pos.y * 0.4;
      }
    }

    return {
      pos: new THREE.Vector3(targetX, targetY, ARENA.laneZ + zoomZ),
      look: new THREE.Vector3(targetX, 1.25 + maxY * 0.25, -1.2),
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
    const k = Math.min(1, dt * 8.0);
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
    if (this.ui.p1SuperTag) this.ui.p1SuperTag.textContent = `SHADOW ${Math.round(f1.superMeter)}%`;
    if (this.ui.p2SuperTag) this.ui.p2SuperTag.textContent = `SHADOW ${Math.round(f2.superMeter)}%`;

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
      const tag = this.net.roomCode ? `ROOM ${this.net.roomCode}` : 'ONLINE';
      this.ui.hudNetPill.textContent = `${tag} · ${this.net.pingMs || '--'}ms`;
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
      if (this.rings.length === 2) {
        this.rings[0].position.set(f1.pos.x, 0.02, f1.pos.z);
        this.rings[1].position.set(f2.pos.x, 0.02, f2.pos.z);
      }
      this._updateCamera(rawDt);
      this.renderer.render(this.scene, this.camera);
      return;
    }

    if (this.gameState === 'fighting' && f1 && f2) {
      let dt = rawDt;
      if (this.hitstop > 0) {
        this.hitstop -= rawDt;
        dt = rawDt * 0.07;
      } else if (this.koSlowTimer > 0) {
        this.koSlowTimer -= rawDt;
        dt = rawDt * 0.25;
      }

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

      if (this.mode === 'solo') {
        const p1In = this.input.getInput();
        const aiIn = this._getAiInput(dt, f2, f1);
        this._updateFighterLocal(f1, f2, p1In, dt);
        this._updateFighterLocal(f2, f1, aiIn, dt);
        this._resolveBodySeparation();
      } else {
        const me = this.fighters[this.mySlot - 1];
        const remote = this.fighters[this.mySlot === 1 ? 1 : 0];
        const myIn = this.input.getInput();
        this._updateFighterLocal(me, remote, myIn, dt);
        this._updateRemoteFighter(remote, dt);
        this._resolveBodySeparation();

        this._netSendAcc += rawDt;
        if (this._netSendAcc >= 0.04) {
          this._netSendAcc = 0;
          this._sendMyNetState(false);
        }
      }

      if (this.rings.length === 2) {
        this.rings[0].position.set(f1.pos.x, 0.02, f1.pos.z);
        this.rings[1].position.set(f2.pos.x, 0.02, f2.pos.z);
      }

      f1.model.mixer.update(dt);
      f2.model.mixer.update(dt);
      this._updateParticlesAndProps(rawDt);
      this._updateCamera(rawDt);
      this._updateHud();
    } else if (f1 && f2) {
      f1.model.mixer.update(0);
      f2.model.mixer.update(0);
      this._updateParticlesAndProps(rawDt);
    }

    this.renderer.render(this.scene, this.camera);
  }
}
