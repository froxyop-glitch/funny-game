/** Shadow Fight 2.5D Three.js Arena Engine — Fixed 60 Hz Cannon-es Physics, Draco Env Kit, LODs & Spatial Audio. */

import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { FightInputController } from './controls.js';
import { sound, surfaceAtX } from './sound.js';
import { CharacterPhysicsRig } from './characterPhysics.js';

const HEROES = {
  naruto: {
    id: 'naruto',
    name: 'Naruto',
    file: './assets/char_naruto.glb',
    mass: 72,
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
    mass: 74,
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
    mass: 68,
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
    mass: 94,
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
  punch: { total: 0.37, hitStart: 0.09, hitEnd: 0.22, range: 1.52, chip: 2, superGain: 13, hitStun: 0.24, knock: 2.0, lunge: 1.35, highOnly: true, hitY: 1.38, clip: 'Punch' },
  uppercut: { total: 0.50, hitStart: 0.13, hitEnd: 0.30, range: 1.48, chip: 3, superGain: 16, hitStun: 0.42, knock: 2.6, popY: 5.8, lunge: 1.65, highOnly: false, hitY: 1.32, clip: 'Uppercut' },
  kick: { total: 0.52, hitStart: 0.14, hitEnd: 0.32, range: 1.78, chip: 3, superGain: 16, hitStun: 0.30, knock: 3.2, lunge: 1.45, highOnly: false, hitY: 1.15, clip: 'Kick' },
  lowkick: { total: 0.48, hitStart: 0.12, hitEnd: 0.28, range: 1.74, chip: 2, superGain: 14, hitStun: 0.28, knock: 2.4, lunge: 1.25, lowOnly: true, hitY: 0.38, clip: 'LowKick' },
  jumpkick: { total: 0.50, hitStart: 0.07, hitEnd: 0.40, range: 1.82, chip: 4, superGain: 17, hitStun: 0.36, knock: 3.6, popY: 2.1, lunge: 2.9, highOnly: false, hitY: 1.05, clip: 'JumpKick' },
  fireball: { total: 0.44, hitStart: 0.14, hitEnd: 0.20, range: 0, chip: 3, superGain: 10, hitStun: 0.26, knock: 2.5, lunge: 0.0, highOnly: false, hitY: 1.20, clip: 'Punch' },
  special: { total: 0.76, hitStart: 0.19, hitEnd: 0.48, range: 2.40, chip: 11, superCost: 50, hitStun: 0.54, knock: 5.8, popY: 4.1, lunge: 7.4, highOnly: false, hitY: 1.22, clip: 'Special' },
};

const ARENA = {
  minX: -5.65,
  maxX: 5.65,
  laneZ: 0.85,
  p1SpawnX: -2.15,
  p2SpawnX: 2.15,
};

const SURFACE_PHYSICS = {
  concrete: { accel: 40, decel: 26, traction: 1.00 },
  wood: { accel: 36, decel: 23, traction: 0.96 },
  grass: { accel: 34, decel: 28, traction: 0.92 },
  gravel: { accel: 29, decel: 32, traction: 0.85 },
};

const ROUND_SECONDS = 150;
const ROUNDS_TO_WIN = 3;
const BASE_MAX_HP = 240;

const FIXED_DT = 1 / 60;
const PHYS_GROUP_GROUND = 1;
const PHYS_GROUP_FIGHTER = 2;
const PHYS_GROUP_PROP = 4;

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
    this.isLowEndDevice = this._detectLowPowerDevice();
    this.qualityMode = 'auto'; // 'auto' | 'high' | 'eco'
    this.highQuality = !this.isLowEndDevice;
    this.adaptiveDprCap = this.isLowEndDevice ? 1.05 : 1.5;
    this.adaptiveShadows = true;
    this._perfWatchTimer = 0;

    this.dracoLoader = new DRACOLoader();
    this.dracoLoader.setDecoderPath('./vendor/draco/gltf/');
    this.loader = new GLTFLoader();
    this.loader.setDRACOLoader(this.dracoLoader);

    this.glbBuffers = {};
    this.modelCache = { 1: {}, 2: {} };

    this.fighters = [null, null];
    this.projectiles = [];
    this.particles = [];
    this.particleMesh = null;
    this._particleDummy = new THREE.Object3D();
    this._particleCol = new THREE.Color();
    this.rings = [];
    this.contactShadows = [];
    this.lods = [];
    this.windFoliage = [];
    this.distantTerrainGroup = null;
    this.dynProps = [];
    this.loadedEnvAssets = [];
    this.stageProps = { coneL: null, coneR: null, angleL: 0, velL: 0, angleR: 0, velR: 0 };

    this.round = 1;
    this.p1Wins = 0;
    this.p2Wins = 0;
    this.roundTimer = ROUND_SECONDS;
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
    this._timerBroadcastSec = ROUND_SECONDS;
    this._aiDecisionTimer = 0;
    this._aiIntent = { moveX: 0, crouch: false, blocking: false };

    // Critically-damped spring camera state & pre-allocated scratch targets
    this.camPos = new THREE.Vector3(0, 1.85, 7.6);
    this.camLook = new THREE.Vector3(0, 1.35, -0.5);
    this.camVel = new THREE.Vector3();
    this.lookVel = new THREE.Vector3();
    this._camTargetPos = new THREE.Vector3();
    this._camTargetLook = new THREE.Vector3();
    this._hudCache = {};
    this._compiledPairs = new Set();

    // Fixed-timestep physics accumulator & performance telemetry
    this.physAccumulator = 0;
    this.physicsStepsTotal = 0;
    this._fpsSamples = [];
    this.avgFps = 60;
    this._simTime = 0;

    this._initPhysicsWorld();
    this._initRendererAndScene();
    this._bindResize();
    this._bindNetworkEvents();
    this._clock = new THREE.Clock();
  }

  // -------------------------------------------------------------------------
  // Layer 2: Fixed 60 Hz Cannon-es Physics World & Surface ContactMaterials
  // -------------------------------------------------------------------------
  _initPhysicsWorld() {
    this.world = new CANNON.World({
      gravity: new CANNON.Vec3(0, -19.2, 0),
    });
    this.world.broadphase = new CANNON.SAPBroadphase(this.world);
    this.world.allowSleep = true;
    this.world.solver.iterations = 10;

    this.physMats = {
      fighter: new CANNON.Material('fighter'),
      prop: new CANNON.Material('prop'),
      concrete: new CANNON.Material('concrete'),
      wood: new CANNON.Material('wood'),
      grass: new CANNON.Material('grass'),
      gravel: new CANNON.Material('gravel'),
      wall: new CANNON.Material('wall'),
    };

    const addContact = (a, b, friction, restitution) => {
      this.world.addContactMaterial(new CANNON.ContactMaterial(a, b, {
        friction,
        restitution,
        contactEquationStiffness: 1e7,
        contactEquationRelaxation: 3.5,
      }));
    };

    addContact(this.physMats.fighter, this.physMats.concrete, 0.36, 0.04);
    addContact(this.physMats.fighter, this.physMats.wood, 0.30, 0.07);
    addContact(this.physMats.fighter, this.physMats.grass, 0.48, 0.02);
    addContact(this.physMats.fighter, this.physMats.gravel, 0.56, 0.01);
    addContact(this.physMats.fighter, this.physMats.wall, 0.08, 0.25);
    addContact(this.physMats.fighter, this.physMats.prop, 0.26, 0.52);

    addContact(this.physMats.prop, this.physMats.concrete, 0.48, 0.34);
    addContact(this.physMats.prop, this.physMats.wood, 0.44, 0.36);
    addContact(this.physMats.prop, this.physMats.grass, 0.70, 0.16);
    addContact(this.physMats.prop, this.physMats.gravel, 0.78, 0.12);
    addContact(this.physMats.prop, this.physMats.wall, 0.32, 0.45);
    addContact(this.physMats.prop, this.physMats.prop, 0.45, 0.40);

    // Surface-specific static ground colliders matching Blender stage slabs (Top surface at y = 0)
    const addGroundZone = (xCenter, halfW, mat) => {
      const b = new CANNON.Body({
        mass: 0,
        material: mat,
        collisionFilterGroup: PHYS_GROUP_GROUND,
        collisionFilterMask: PHYS_GROUP_FIGHTER | PHYS_GROUP_PROP,
      });
      b.addShape(new CANNON.Box(new CANNON.Vec3(halfW, 0.5, 6.0)));
      b.position.set(xCenter, -0.5, 0.0);
      this.world.addBody(b);
    };

    // |x| <= 3.6 -> concrete; 3.6..4.7 -> wood; 4.7..5.45 -> grass; |x| > 5.45 -> gravel
    addGroundZone(0.0, 3.6, this.physMats.concrete);
    addGroundZone(-4.15, 0.55, this.physMats.wood);
    addGroundZone(4.15, 0.55, this.physMats.wood);
    addGroundZone(-5.075, 0.375, this.physMats.grass);
    addGroundZone(5.075, 0.375, this.physMats.grass);
    addGroundZone(-8.75, 3.3, this.physMats.gravel);
    addGroundZone(8.75, 3.3, this.physMats.gravel);

    // Invisible boundary walls & rear gate barrier so rigid-body props bounce cleanly
    for (const [x, rotY] of [[-6.9, 0], [6.9, 0]]) {
      const w = new CANNON.Body({
        mass: 0,
        material: this.physMats.wall,
        collisionFilterGroup: PHYS_GROUP_GROUND,
        collisionFilterMask: PHYS_GROUP_FIGHTER | PHYS_GROUP_PROP,
      });
      w.addShape(new CANNON.Box(new CANNON.Vec3(0.4, 3.5, 6.0)));
      w.position.set(x, 3.0, 0.0);
      w.quaternion.setFromEuler(0, rotY, 0);
      this.world.addBody(w);
    }

    const rearWall = new CANNON.Body({
      mass: 0,
      material: this.physMats.wall,
      collisionFilterGroup: PHYS_GROUP_GROUND,
      collisionFilterMask: PHYS_GROUP_PROP,
    });
    rearWall.addShape(new CANNON.Box(new CANNON.Vec3(11.0, 2.0, 0.4)));
    rearWall.position.set(0, 1.5, -1.75);
    this.world.addBody(rearWall);
  }

  _createFighterBody(slot, charId) {
    const cfg = HEROES[charId] || HEROES.naruto;
    const x = slot === 1 ? ARENA.p1SpawnX : ARENA.p2SpawnX;
    const body = new CANNON.Body({
      mass: cfg.mass || 75,
      material: this.physMats.fighter,
      linearDamping: 0.04,
      fixedRotation: true,
      allowSleep: false,
      collisionFilterGroup: PHYS_GROUP_FIGHTER,
      collisionFilterMask: PHYS_GROUP_GROUND | PHYS_GROUP_PROP,
    });
    // Lock Z movement to 2.5D combat lane while keeping full X/Y real physics integration
    body.linearFactor.set(1, 1, 0);
    body.angularFactor.set(0, 0, 0);

    // Compound capsule collider: foot sphere + torso cylinder + head sphere (bottom touches y = 0)
    body.addShape(new CANNON.Sphere(0.28), new CANNON.Vec3(0, 0.28, 0));
    body.addShape(new CANNON.Cylinder(0.28, 0.28, 0.86, 8), new CANNON.Vec3(0, 0.86, 0));
    body.addShape(new CANNON.Sphere(0.23), new CANNON.Vec3(0, 1.46, 0));
    body.position.set(x, 0, ARENA.laneZ);
    this.world.addBody(body);
    return body;
  }

  _registerDynamicProp(mesh, kind, mass, halfExtents) {
    // Reparent prop into scene root so Cannon physics drives world transform directly
    mesh.updateWorldMatrix(true, false);
    const wPos = new THREE.Vector3();
    const wQuat = new THREE.Quaternion();
    const wScale = new THREE.Vector3();
    mesh.matrixWorld.decompose(wPos, wQuat, wScale);
    this.scene.attach(mesh);
    mesh.position.copy(wPos);
    mesh.quaternion.copy(wQuat);

    const body = new CANNON.Body({
      mass,
      material: this.physMats.prop,
      linearDamping: 0.14,
      angularDamping: 0.26,
      sleepSpeedLimit: 0.15,
      sleepTimeLimit: 0.6,
      collisionFilterGroup: PHYS_GROUP_PROP,
      collisionFilterMask: PHYS_GROUP_GROUND | PHYS_GROUP_FIGHTER | PHYS_GROUP_PROP,
    });

    if (kind === 'cone') {
      // Cone mesh origin sits at y = 0 base -> offset center of mass up by 0.22m
      body.addShape(new CANNON.Box(new CANNON.Vec3(0.21, 0.03, 0.21)), new CANNON.Vec3(0, 0.03, 0));
      body.addShape(new CANNON.Cylinder(0.05, 0.17, 0.56, 8), new CANNON.Vec3(0, 0.34, 0));
    } else {
      body.addShape(new CANNON.Box(new CANNON.Vec3(halfExtents.x, halfExtents.y, halfExtents.z)));
    }

    body.position.set(wPos.x, wPos.y, wPos.z);
    body.quaternion.set(wQuat.x, wQuat.y, wQuat.z, wQuat.w);

    body.addEventListener('collide', (evt) => {
      const impact = Math.abs(evt.contact?.getImpactVelocityAlongNormal?.() || 0);
      if (impact > 1.75) {
        sound.playPropHit(impact, { x: body.position.x, y: body.position.y, z: body.position.z }, kind);
      }
    });

    this.world.addBody(body);
    this.dynProps.push({
      mesh,
      body,
      kind,
      spawnPos: wPos.clone(),
      spawnQuat: wQuat.clone(),
      prevPos: wPos.clone(),
      currPos: wPos.clone(),
      prevQuat: wQuat.clone(),
      currQuat: wQuat.clone(),
    });
  }

  _resetDynamicProps() {
    for (const p of this.dynProps) {
      p.body.position.set(p.spawnPos.x, p.spawnPos.y, p.spawnPos.z);
      p.body.quaternion.set(p.spawnQuat.x, p.spawnQuat.y, p.spawnQuat.z, p.spawnQuat.w);
      p.body.velocity.set(0, 0, 0);
      p.body.angularVelocity.set(0, 0, 0);
      p.body.wakeUp();
      p.prevPos.copy(p.spawnPos);
      p.currPos.copy(p.spawnPos);
      p.prevQuat.copy(p.spawnQuat);
      p.currQuat.copy(p.spawnQuat);
      p.mesh.position.copy(p.spawnPos);
      p.mesh.quaternion.copy(p.spawnQuat);
    }
  }

  _detectLowPowerDevice() {
    if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
    const uaMob = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
    const coarse = window.matchMedia?.('(pointer: coarse)')?.matches;
    const cores = navigator.hardwareConcurrency || 8;
    const mem = navigator.deviceMemory || 8;
    return Boolean(uaMob || coarse || cores <= 4 || mem <= 4);
  }

  // -------------------------------------------------------------------------
  // Layer 1: Renderer, Atmospheric Sky, Procedural HDR IBL, Env Kit & LODs
  // -------------------------------------------------------------------------
  _buildProceduralHdrEnvironment() {
    // Build a 64x32 equirectangular HDR FloatType sky + solar lobe + ground bounce map for realistic IBL
    const w = 64;
    const h = 32;
    const data = new Float32Array(w * h * 4);
    const sunDir = new THREE.Vector3(-0.46, 0.72, 0.52).normalize();
    const dir = new THREE.Vector3();

    for (let y = 0; y < h; y++) {
      const v = y / (h - 1);
      const theta = (1 - v) * Math.PI; // 0 = zenith, pi = nadir
      const sinT = Math.sin(theta);
      const cosT = Math.cos(theta);
      for (let x = 0; x < w; x++) {
        const phi = (x / w) * Math.PI * 2;
        dir.set(sinT * Math.cos(phi), cosT, sinT * Math.sin(phi));

        let r; let g; let b;
        if (dir.y >= 0) {
          const t = Math.pow(dir.y, 0.58);
          r = THREE.MathUtils.lerp(0.95, 0.24, t);
          g = THREE.MathUtils.lerp(0.98, 0.54, t);
          b = THREE.MathUtils.lerp(1.05, 0.94, t);
          const sunDot = Math.max(0, dir.dot(sunDir));
          const mie = Math.pow(sunDot, 18) * 1.4 + Math.pow(sunDot, 120) * 6.5;
          r += mie * 1.15;
          g += mie * 0.98;
          b += mie * 0.76;
        } else {
          const gFade = Math.min(1, -dir.y * 2.5);
          r = THREE.MathUtils.lerp(0.45, 0.19, gFade);
          g = THREE.MathUtils.lerp(0.44, 0.17, gFade);
          b = THREE.MathUtils.lerp(0.46, 0.16, gFade);
        }

        const idx = (y * w + x) * 4;
        data[idx] = r;
        data[idx + 1] = g;
        data[idx + 2] = b;
        data[idx + 3] = 1.0;
      }
    }

    const eqTex = new THREE.DataTexture(data, w, h, THREE.RGBAFormat, THREE.FloatType);
    eqTex.mapping = THREE.EquirectangularReflectionMapping;
    eqTex.magFilter = THREE.LinearFilter;
    eqTex.minFilter = THREE.LinearFilter;
    eqTex.needsUpdate = true;

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    pmrem.compileEquirectangularShader();
    const envRT = pmrem.fromEquirectangular(eqTex);
    this.scene.environment = envRT.texture;
    eqTex.dispose();
    pmrem.dispose();
  }

  _initRendererAndScene() {
    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: !this.isLowEndDevice, powerPreference: 'high-performance' });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this._applyQuality();

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x9bc8e4);
    this.scene.fog = new THREE.FogExp2(0xcde2f0, 0.0085);

    const { width, height } = this._getViewportSize();
    this.camera = new THREE.PerspectiveCamera(48, width / height, 0.1, 320);

    // Physical Rayleigh + Mie atmospheric sky shader
    const sunDir = new THREE.Vector3(-0.46, 0.72, 0.52).normalize();
    const skyGeo = new THREE.SphereGeometry(220, 32, 20);
    this.skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        topColor: { value: new THREE.Color(0x2563a8) },
        horizonColor: { value: new THREE.Color(0xdcf0fc) },
        sunColor: { value: new THREE.Color(0xfff1d0) },
        sunDir: { value: sunDir.clone() },
      },
      vertexShader: `
        varying vec3 vWorldDir;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldDir = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 topColor;
        uniform vec3 horizonColor;
        uniform vec3 sunColor;
        uniform vec3 sunDir;
        varying vec3 vWorldDir;
        void main() {
          vec3 d = normalize(vWorldDir);
          float h = clamp(d.y * 1.45, 0.0, 1.0);
          vec3 sky = mix(horizonColor, topColor, pow(h, 0.62));
          float mu = max(0.0, dot(d, normalize(sunDir)));
          float halo = pow(mu, 10.0) * 0.24 + pow(mu, 140.0) * 0.85;
          gl_FragColor = vec4(sky + sunColor * halo, 1.0);
        }
      `,
    });
    const skyMesh = new THREE.Mesh(skyGeo, this.skyMat);
    skyMesh.frustumCulled = false;
    this.scene.add(skyMesh);

    this.hemiLight = new THREE.HemisphereLight(0xe5f4ff, 0x5c4f44, 0.88);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff4e0, 2.35);
    this.sunLight.position.set(-9, 15, 10);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.camera.near = 1;
    this.sunLight.shadow.camera.far = 42;
    const d = 9.5;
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

    this._buildProceduralHdrEnvironment();
    this._initParticlePool();
  }

  _initParticlePool() {
    const geo = new THREE.SphereGeometry(0.055, 6, 5);
    const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9 });
    this.particleMesh = new THREE.InstancedMesh(geo, mat, 96);
    this.particleMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.particleMesh.frustumCulled = false;
    this.particleMesh.count = 0;
    this.scene.add(this.particleMesh);
  }

  _getViewportSize() {
    const stage = typeof document !== 'undefined' ? document.getElementById('app-stage') : null;
    if (stage?.classList.contains('landscape-rotated')) {
      return { width: Math.max(1, window.innerHeight), height: Math.max(1, window.innerWidth) };
    }
    return { width: Math.max(1, window.innerWidth), height: Math.max(1, window.innerHeight) };
  }

  refreshViewport() {
    const { width, height } = this._getViewportSize();
    if (this.camera) {
      this.camera.aspect = width / height;
      this.camera.updateProjectionMatrix();
    }
    this._applyQuality();
  }

  _applyQuality() {
    const { width, height } = this._getViewportSize();
    let maxPr = this.adaptiveDprCap;
    let shadowsOn = this.adaptiveShadows;
    if (this.qualityMode === 'high') {
      maxPr = 1.75;
      shadowsOn = true;
    } else if (this.qualityMode === 'eco') {
      maxPr = 0.95;
      shadowsOn = false;
    }
    this.highQuality = this.qualityMode !== 'eco';
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxPr));
    this.renderer.setSize(width, height, false);
    this.renderer.shadowMap.enabled = shadowsOn;
    if (this.ui.btnQuality) {
      const label = this.qualityMode === 'auto' ? 'Auto Smooth' : this.qualityMode === 'high' ? 'High' : 'Mobile Eco';
      this.ui.btnQuality.textContent = `Graphics: ${label}`;
    }
  }

  toggleQuality() {
    if (this.qualityMode === 'auto') this.qualityMode = 'high';
    else if (this.qualityMode === 'high') this.qualityMode = 'eco';
    else this.qualityMode = 'auto';
    if (this.qualityMode === 'auto') {
      this.adaptiveDprCap = this.isLowEndDevice ? 1.05 : 1.5;
      this.adaptiveShadows = true;
    }
    this._applyQuality();
  }

  setShadowStyle(style) {
    this.shadowStyle = style === 'shadow' ? 'shadow' : '3d';
    const isShadow = this.shadowStyle === 'shadow';

    if (isShadow) {
      this.skyMat.uniforms.topColor.value.setHex(0x160a24);
      this.skyMat.uniforms.horizonColor.value.setHex(0xf97316);
      this.skyMat.uniforms.sunColor.value.setHex(0xff9e44);
      this.scene.fog.color.setHex(0x2a1428);
      this.scene.fog.density = 0.011;
      this.sunLight.intensity = 1.15;
      this.hemiLight.intensity = 0.45;
      this.rimLight.color.setHex(0xfb923c);
      this.rimLight.intensity = 1.85;
    } else {
      this.skyMat.uniforms.topColor.value.setHex(0x2563a8);
      this.skyMat.uniforms.horizonColor.value.setHex(0xdcf0fc);
      this.skyMat.uniforms.sunColor.value.setHex(0xfff1d0);
      this.scene.fog.color.setHex(0xcde2f0);
      this.scene.fog.density = 0.0085;
      this.sunLight.intensity = 2.35;
      this.hemiLight.intensity = 0.88;
      this.rimLight.color.setHex(0xc2e2ff);
      this.rimLight.intensity = 0.55;
    }

    sound.setAmbienceActive(this.gameState !== 'loading', isShadow);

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
      this.refreshViewport();
    });
  }

  _wireEnvironmentKit({ courtyard, foliage, terrain, props }) {
    // 1. Courtyard hero stage: shadows limited cleanly to gate archway & foreground (static raycast AO handles outer backdrop)
    const groundKeywords = ['Street_Asphalt', 'Driveway_Checker', 'Courtyard_Floor', 'Zone_WoodDeck', 'Zone_GrassVerge', 'Zone_GravelShoulder', 'Road_Curb'];
    const nearShadowCasters = ['Gate', 'Canopy', 'Booth', 'Valance'];
    courtyard.scene.traverse((obj) => {
      obj.frustumCulled = true;
      obj.updateMatrix();
      obj.matrixAutoUpdate = false;
      if (obj.isMesh) {
        const isGround = groundKeywords.some((k) => obj.name.includes(k));
        const isNearProp = nearShadowCasters.some((k) => obj.name.includes(k));
        obj.castShadow = !isGround && isNearProp;
        obj.receiveShadow = true;
      }
    });
    this.scene.add(courtyard.scene);

    // 2. Foliage Kit: pair *_LOD0 and *_LOD1 into THREE.LOD (switch at 22m) & register WindFoliage_*
    const lod0Nodes = [];
    const lod1Map = new Map();
    foliage.scene.traverse((obj) => {
      obj.frustumCulled = true;
      if (obj.isMesh) {
        obj.castShadow = false;
        obj.receiveShadow = true;
      }
      if (obj.name.endsWith('_LOD0')) lod0Nodes.push(obj);
      else if (obj.name.endsWith('_LOD1')) lod1Map.set(obj.name.slice(0, -5), obj);
      if (obj.name.startsWith('WindFoliage_') && !obj.name.endsWith('_Fronds')) {
        this.windFoliage.push({
          node: obj,
          baseRotX: obj.rotation.x,
          baseRotZ: obj.rotation.z,
          phase: (this.windFoliage.length + 1) * 1.17,
          amp: obj.name.includes('GrassTufts') ? 0.045 : 0.018,
        });
      }
    });

    this.scene.add(foliage.scene);

    for (const lod0 of lod0Nodes) {
      const baseName = lod0.name.slice(0, -5);
      const lod1 = lod1Map.get(baseName);
      if (!lod1) continue;
      const lod = new THREE.LOD();
      lod.name = `${baseName}_LODGroup`;
      lod.position.copy(lod0.position);
      lod0.position.set(0, 0, 0);
      lod1.position.set(0, 0, 0);
      lod.addLevel(lod0, 0);
      lod.addLevel(lod1, 22);
      this.scene.add(lod);
      this.lods.push(lod);
    }

    // 3. Distant Parallax Foothills & Horizon Terrain
    this.distantTerrainGroup = terrain.scene;
    terrain.scene.traverse((obj) => {
      obj.frustumCulled = true;
      if (obj.isMesh) {
        obj.castShadow = false;
        obj.receiveShadow = true;
      }
    });
    this.scene.add(terrain.scene);

    // 4. Interactive Physics Props (Cones + Wooden Crates) & Static Benches/Lamps
    const dynamicTargets = [];
    props.scene.traverse((obj) => {
      obj.frustumCulled = true;
      if (obj.isMesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
      }
      if (obj.name === 'ArenaCone_L' || obj.name === 'ArenaCone_R') {
        dynamicTargets.push({ obj, kind: 'cone', mass: 4.5, halfExtents: { x: 0.21, y: 0.30, z: 0.21 } });
      } else if (obj.name === 'WoodCrate_L' || obj.name === 'WoodCrate_R') {
        dynamicTargets.push({ obj, kind: 'wood', mass: 16.0, halfExtents: { x: 0.28, y: 0.28, z: 0.28 } });
      }
    });
    this.scene.add(props.scene);
    for (const item of dynamicTargets) {
      this._registerDynamicProp(item.obj, item.kind, item.mass, item.halfExtents);
    }
  }

  async loadAssets() {
    const setProg = (pct, msg) => {
      if (this.ui.loadingBar) this.ui.loadingBar.style.width = `${pct}%`;
      if (this.ui.loadingText) this.ui.loadingText.textContent = msg;
      if (this.ui.btnEnterLobby && pct < 100) {
        this.ui.btnEnterLobby.textContent = `Loading 3D Arena… ${pct}%`;
      }
    };

    setProg(14, 'Loading Draco-compressed DATM Courtyard, Foliage & Terrain…');
    const envFiles = [
      './assets/env/env_courtyard_stage.glb',
      './assets/env/env_foliage_kit.glb',
      './assets/env/env_distant_terrain.glb',
      './assets/env/env_props_kit.glb',
    ];
    const [courtyard, foliage, terrain, props] = await Promise.all(
      envFiles.map((f) => this.loader.loadAsync(f))
    );
    this.loadedEnvAssets = [...envFiles];
    this._wireEnvironmentKit({ courtyard, foliage, terrain, props });
    this._addArenaFloorMarkers();

    setProg(38, 'Loading Naruto Uzumaki rigged fighter…');
    this.glbBuffers.naruto = await (await fetch(HEROES.naruto.file)).arrayBuffer();
    await this._ensureSlotModel(1, 'naruto');

    setProg(58, 'Loading Itachi Uchiha rigged fighter…');
    this.glbBuffers.itachi = await (await fetch(HEROES.itachi.file)).arrayBuffer();
    await this._ensureSlotModel(2, 'itachi');

    setProg(76, 'Loading Zyrethia (Onyx Ghostblade) rigged fighter…');
    this.glbBuffers.zyrethia = await (await fetch(HEROES.zyrethia.file)).arrayBuffer();

    setProg(90, 'Loading Victor Von Doom rigged fighter…');
    this.glbBuffers.doom = await (await fetch(HEROES.doom.file)).arrayBuffer();

    sound.loadManifest('./assets/sfx_manifest.json');
    await this.setupMatchFighters('naruto', 'itachi');
    this.gameState = 'menu';
    sound.setAmbienceActive(true, this.shadowStyle === 'shadow');
    setProg(100, '3D Fighters & DATM Gate Ready — Enjoy Intro Video or Enter Arena!');
    this._snapCameraImmediate();
    try {
      this.renderer.compile(this.scene, this.camera);
    } catch {
      // Ignore pre-compile fallback
    }
    this._animate();
    if (typeof this.ui.onReady === 'function') {
      this.ui.onReady();
    } else {
      this.ui.loadingScreen.classList.add('hidden');
      this.ui.menuScreen.classList.remove('hidden');
    }
  }

  _makeContactShadowTexture() {
    const sz = 128;
    const cvs = document.createElement('canvas');
    cvs.width = sz;
    cvs.height = sz;
    const ctx = cvs.getContext('2d');
    const grad = ctx.createRadialGradient(sz / 2, sz / 2, 4, sz / 2, sz / 2, sz / 2);
    grad.addColorStop(0.0, 'rgba(8, 10, 14, 0.72)');
    grad.addColorStop(0.45, 'rgba(8, 10, 14, 0.36)');
    grad.addColorStop(0.82, 'rgba(8, 10, 14, 0.08)');
    grad.addColorStop(1.0, 'rgba(8, 10, 14, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, sz, sz);
    const tex = new THREE.CanvasTexture(cvs);
    tex.needsUpdate = true;
    return tex;
  }

  _addArenaFloorMarkers() {
    const shadowTex = this._makeContactShadowTexture();
    const shadowGeo = new THREE.PlaneGeometry(1.18, 0.88);
    shadowGeo.rotateX(-Math.PI / 2);
    this.contactShadows = [
      new THREE.Mesh(shadowGeo, new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, opacity: 0.88 })),
      new THREE.Mesh(shadowGeo, new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, opacity: 0.88 })),
    ];
    this.contactShadows.forEach((s) => this.scene.add(s));

    const ringGeo = new THREE.RingGeometry(0.42, 0.48, 32);
    ringGeo.rotateX(-Math.PI / 2);
    this.rings = [
      new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.58, depthWrite: false, side: THREE.DoubleSide })),
      new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0xe11d48, transparent: true, opacity: 0.58, depthWrite: false, side: THREE.DoubleSide })),
    ];
    this.rings.forEach((r) => this.scene.add(r));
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
        obj.frustumCulled = true;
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
        // Prime continuous blend-tree layers without cutting mid-cycle
        if (key === 'FightIdle' || key === 'Walk' || key === 'Run' || key === 'Crouch' || key === 'Block') {
          act.play();
          act.setEffectiveWeight(key === 'FightIdle' ? 1.0 : 0.0);
        }
      }
      actions[key] = act;
    }

    const physRig = new CharacterPhysicsRig(root, charId);
    const entry = { root, mixer, actions, physRig };
    this.modelCache[slot][charId] = entry;
    return entry;
  }

  _makeFighterObj(slot, charId, model) {
    // Remove previous physics body if re-initializing slot
    const prev = this.fighters[slot - 1];
    if (prev?.body) this.world.removeBody(prev.body);

    const body = this._createFighterBody(slot, charId);
    const spawnX = slot === 1 ? ARENA.p1SpawnX : ARENA.p2SpawnX;
    return {
      slot,
      charId,
      cfg: HEROES[charId],
      model,
      body,
      pos: new THREE.Vector3(spawnX, 0, ARENA.laneZ),
      prevPos: new THREE.Vector3(spawnX, 0, ARENA.laneZ),
      renderPos: new THREE.Vector3(spawnX, 0, ARENA.laneZ),
      vel: new THREE.Vector3(),
      yaw: slot === 1 ? Math.PI * 0.44 : -Math.PI * 0.44,
      hp: BASE_MAX_HP,
      maxHp: BASE_MAX_HP,
      superMeter: 25,
      onGround: true,
      coyoteTimer: 0.11,
      inputBuffer: null,
      turnTimer: 0,
      lastMoveSign: 0,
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
      locomotionWeights: { idle: 1, walk: 0, run: 0, crouch: 0, block: 0 },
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

    this._resetDynamicProps();
    for (const p of this.projectiles) {
      this.scene.remove(p.mesh);
    }
    this.projectiles = [];

    for (const f of this.fighters) {
      f.model.physRig?.reset();
      const sx = f.slot === 1 ? ARENA.p1SpawnX : ARENA.p2SpawnX;
      f.pos.set(sx, 0, ARENA.laneZ);
      f.prevPos.copy(f.pos);
      f.renderPos.copy(f.pos);
      f.vel.set(0, 0, 0);
      f.body.position.set(sx, 0, ARENA.laneZ);
      f.body.velocity.set(0, 0, 0);
      f.yaw = f.slot === 1 ? Math.PI * 0.44 : -Math.PI * 0.44;
      f.hp = f.maxHp;
      f.crouch = false;
      f.blocking = false;
      f.coyoteTimer = 0.11;
      f.inputBuffer = null;
      f.turnTimer = 0;
      f.lastMoveSign = 0;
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
      f.locomotionWeights = { idle: 1, walk: 0, run: 0, crouch: 0, block: 0 };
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
    this._hudCache = {};
    const pairKey = `${p1Char}:${p2Char}`;
    if (!this._compiledPairs.has(pairKey)) {
      this._compiledPairs.add(pairKey);
      try {
        this.renderer.compile(this.scene, this.camera);
      } catch {
        // ignore shader compile warm-up
      }
    }
    sound.unlock();
    sound.setAmbienceActive(true, this.shadowStyle === 'shadow');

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
    this.roundTimer = ROUND_SECONDS;
    this._timerBroadcastSec = ROUND_SECONDS;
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

  _updateAnimationBlendTree(fighter, dt) {
    const acts = fighter.model.actions;
    const oneShots = ['Jump', 'JumpKick', 'Dash', 'LowKick', 'Punch', 'Uppercut', 'Kick', 'Special', 'Hit', 'KO', 'Victory'];
    if (fighter.state !== 'idle' || !fighter.onGround) {
      return;
    }

    // Smoothly fade out any clamped one-shot action before returning to continuous blend tree
    const fadeRate = Math.min(1, dt * 18);
    for (const k of oneShots) {
      const a = acts[k];
      if (!a) continue;
      const w = a.getEffectiveWeight();
      if (a.isRunning() || w > 0.01) {
        const nextW = THREE.MathUtils.lerp(w, 0, fadeRate);
        a.setEffectiveWeight(nextW);
        if (nextW < 0.02) a.stop();
      }
    }

    // Continuous normalized blend tree between FightIdle, Walk, Run, Crouch, Block
    const speedRatio = THREE.MathUtils.clamp(Math.abs(fighter.vel.x) / fighter.cfg.moveSpeed, 0, 1.35);
    const targets = {
      idle: 0,
      walk: 0,
      run: 0,
      crouch: 0,
      block: 0,
    };

    if (fighter.blocking) {
      targets.block = 1.0;
    } else if (fighter.crouch) {
      targets.crouch = 1.0;
    } else if (speedRatio < 0.09) {
      targets.idle = 1.0;
    } else if (speedRatio <= 0.72) {
      const t = THREE.MathUtils.smoothstep(speedRatio, 0.09, 0.72);
      targets.idle = 1.0 - t;
      targets.walk = t;
    } else {
      const t = THREE.MathUtils.smoothstep(speedRatio, 0.72, 1.08);
      targets.walk = 1.0 - t;
      targets.run = t;
    }

    const rate = Math.min(1, dt * 14);
    const mapClip = {
      idle: acts.FightIdle || acts.Idle,
      walk: acts.Walk,
      run: acts.Run || acts.Walk,
      crouch: acts.Crouch || acts.FightIdle,
      block: acts.Block || acts.FightIdle,
    };

    for (const key of Object.keys(targets)) {
      fighter.locomotionWeights[key] = THREE.MathUtils.lerp(fighter.locomotionWeights[key] ?? 0, targets[key], rate);
      const act = mapClip[key];
      if (!act) continue;
      if (!act.isRunning() && fighter.locomotionWeights[key] > 0.01) act.play();
      act.setEffectiveWeight(fighter.locomotionWeights[key]);
      if (key === 'walk' || key === 'run') {
        act.setEffectiveTimeScale(0.95 + speedRatio * 0.42);
      }
    }
  }

  _playClip(fighter, name, fade = 0.10) {
    const acts = fighter.model.actions;
    const next = acts[name] || acts.FightIdle || acts.Idle;
    if (!next) return;
    const isOneShot = ['Jump', 'JumpKick', 'Dash', 'LowKick', 'Punch', 'Uppercut', 'Kick', 'Special', 'Hit', 'KO'].includes(name);
    if (fighter.curClip === name && !isOneShot) return;

    // Fade down background locomotion blend-tree weights smoothly during one-shot/victory actions
    for (const k of ['FightIdle', 'Idle', 'Walk', 'Run', 'Crouch', 'Block']) {
      const bg = acts[k];
      if (bg && bg !== next) {
        bg.setEffectiveWeight(name === 'FightIdle' && k === 'FightIdle' ? 1.0 : 0.0);
      }
    }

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
    sound.setAmbienceActive(true, this.shadowStyle === 'shadow');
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
        maxHp: Number(msg.mhp || BASE_MAX_HP),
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
        const pos = { x: rf.pos.x, y: rf.pos.y + 1.0, z: ARENA.laneZ };
        if (msg.atkKind === 'special') sound.playSpecialCast(rf.charId, pos, rf.slot);
        else if (msg.atkKind === 'dash') sound.playDash(rf.charId, pos, rf.slot);
        else if (msg.atkKind === 'jump') sound.playJump(rf.charId, pos, rf.slot, surfaceAtX(rf.pos.x));
        else if (msg.atkKind) {
          const heavy = msg.atkKind === 'kick' || msg.atkKind === 'jumpkick' || msg.atkKind === 'uppercut';
          sound.playWhoosh(rf.charId, pos, heavy, rf.slot);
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
        me.body.velocity.x = me.vel.x;
        const mx = (me.pos.x + attacker.pos.x) * 0.5;
        this._spawnSparks(new THREE.Vector3(mx, 1.25, ARENA.laneZ), 0xfef08a, 24);
        sound.playClash({ x: mx, y: 1.25, z: ARENA.laneZ });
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

    this.net.on('fireball_spawn', (msg) => {
      if (this.mode !== 'wifi' || this.gameState !== 'fighting') return;
      const att = this.fighters[(msg.fromSlot || 2) - 1];
      if (!att) return;
      this._spawnProjectile3D(att, Number(msg.x), Number(msg.y), Number(msg.vx), true);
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
          attacker.body.velocity.x = attacker.vel.x;
        }
        const mx = (victim.pos.x + (attacker?.pos.x || 0)) * 0.5;
        this._spawnSparks(new THREE.Vector3(mx, 1.25, ARENA.laneZ), 0xfef08a, 24);
        sound.playClash({ x: mx, y: 1.25, z: ARENA.laneZ });
        this.showBanner('CLASH!', 0.7);
        return;
      }

      victim.hp = msg.newHp;
      victim.superMeter = msg.newSuper;
      if (attacker) {
        attacker.superMeter = Math.min(100, msg.attackerSuper ?? attacker.superMeter);
        attacker.comboCount = msg.blocked ? 0 : attacker.comboCount + 1;
        attacker.comboResetTimer = 1.4;
        if (!msg.blocked && attacker.comboCount >= 2) sound.playCombo(attacker.comboCount, { x: attacker.pos.x, y: 1.4, z: ARENA.laneZ });
      }

      const specY = MOVES[msg.attackType]?.hitY || 1.22;
      const impact = new THREE.Vector3(victim.pos.x, victim.pos.y + (victim.crouch ? 0.65 : specY), ARENA.laneZ);
      const colHex = msg.blocked ? 0x38bdf8 : msg.attackType === 'special' ? attacker?.cfg.auraColor || 0xf59e0b : 0xfde047;
      this._spawnSparks(impact, colHex, msg.blocked ? 10 : 22);

      if (msg.blocked) sound.playBlock(victim.charId, impact, victim.slot);
      else if (msg.attackType === 'special') sound.playSpecialHit(victim.charId, impact, victim.slot);
      else if (msg.attackType === 'uppercut') sound.playUppercutHit(victim.charId, impact, victim.slot);
      else if (msg.attackType === 'kick' || msg.attackType === 'lowkick' || msg.attackType === 'jumpkick') {
        sound.playKickHit(victim.charId, impact, victim.slot);
      } else sound.playPunchHit(victim.charId, impact, victim.slot);

      if (msg.wallSlam) {
        this.showToast('WALL SLAM! +5', 1.1);
        sound.playWallSlam(victim.charId, impact, victim.slot);
        this._nudgeCornerProps(victim.pos.x, Math.sign(victim.pos.x) * 8.0);
      }

      this.hitstop = msg.attackType === 'special' ? 0.085 : 0.045;
      this.shakeAmt = msg.attackType === 'special' ? 0.25 : 0.10;

      if (msg.ko) {
        victim.state = 'ko';
        this.koSlowTimer = 0.90;
        this._playClip(victim, 'KO', 0.06);
        sound.playKO(victim.charId, impact, victim.slot);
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

  _nudgeCornerProps(xPos, impulseX) {
    for (const p of this.dynProps) {
      if (Math.sign(p.body.position.x) === Math.sign(xPos) && Math.abs(p.body.position.x - xPos) < 2.2) {
        p.body.wakeUp();
        p.body.applyImpulse(new CANNON.Vec3(impulseX * 0.9, 6.5, (Math.random() - 0.5) * 3.0), new CANNON.Vec3(0, 0.25, 0));
      }
    }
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
    fighter.body.velocity.x = fighter.vel.x;
    fighter.squashY = 0.92;
    fighter.leanZ = -dirX * 0.14;
    fighter.attackSeq = ++this.attackSeq;
    sound.playDash(fighter.charId, { x: fighter.pos.x, y: 1.0, z: ARENA.laneZ }, fighter.slot);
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

    const pos = { x: fighter.pos.x, y: fighter.pos.y + 1.1, z: ARENA.laneZ };
    if (kind === 'special') {
      fighter.superMeter -= spec.superCost;
      fighter.squashY = 1.07;
      sound.playSpecialCast(fighter.charId, pos, fighter.slot);
      this._spawnSparks(new THREE.Vector3(fighter.pos.x, 1.1, ARENA.laneZ), fighter.cfg.auraColor, 20);
      this._spawnDust(new THREE.Vector3(fighter.pos.x, 0.06, ARENA.laneZ), -(fighter.yaw >= 0 ? 1 : -1), 10);
    } else {
      const heavy = kind === 'kick' || kind === 'jumpkick' || kind === 'uppercut';
      sound.playWhoosh(fighter.charId, pos, heavy, fighter.slot);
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
    victim.vel.y = Math.max(victim.vel.y, 2.5);
    victim.body.velocity.set(victim.vel.x, victim.vel.y, 0);
    victim.onGround = false;
    this._nudgeCornerProps(victim.pos.x, knockSign * 14.0);
    sound.playWallSlam(victim.charId, { x: victim.pos.x, y: 1.0, z: ARENA.laneZ }, victim.slot);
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

    // Momentum-conserving physics impulse scaled by mass ratio
    const atkMass = attacker?.cfg.mass || 75;
    const vicMass = victim.cfg.mass || 75;
    const massRatio = THREE.MathUtils.clamp(atkMass / vicMass, 0.78, 1.25);
    const knockSign = attacker ? Math.sign(victim.pos.x - attacker.pos.x) || 1 : 1;
    const kScale = isBlocked ? 0.45 : 1.0;

    victim.vel.x = knockSign * knock * kScale * massRatio;
    victim.body.velocity.x = victim.vel.x;
    if (attacker && !isBlocked) {
      // Conservation of momentum recoil on attacker
      attacker.vel.x -= knockSign * knock * 0.14;
      attacker.body.velocity.x = attacker.vel.x;
    }

    victim.leanZ = -knockSign * (isBlocked ? 0.08 : 0.24);
    victim.squashY = isBlocked ? 0.94 : 0.89;

    if (!isBlocked && popY > 0) {
      victim.vel.y = Math.max(victim.vel.y, popY * massRatio);
      victim.body.velocity.y = victim.vel.y;
      victim.onGround = false;
    }

    let wallSlam = false;
    if (!isBlocked && (victim.pos.x <= ARENA.minX + 0.16 || victim.pos.x >= ARENA.maxX - 0.16)) {
      wallSlam = this._triggerWallSlam(victim, knockSign);
    }

    const specY = MOVES[kind]?.hitY || 1.2;
    const baseImpact = new THREE.Vector3(victim.pos.x, victim.pos.y + (victim.crouch ? 0.65 : specY), ARENA.laneZ);
    const boneImpact = attacker?.model.physRig?.getStrikeWorldPos(kind, baseImpact);
    const impact = boneImpact ? baseImpact.clone().lerp(boneImpact, 0.55) : baseImpact;
    const impactColor = isBlocked ? 0x38bdf8 : kind === 'special' ? attacker?.cfg.auraColor || 0xf59e0b : 0xfde047;
    this._spawnSparks(impact, impactColor, isBlocked ? 10 : 22);
    victim.model.physRig?.onImpulseImpact(
      knockSign,
      isBlocked ? 0.42 : Math.min(1.6, knock / 2.8),
      kind !== 'lowkick',
      isBlocked ? 0 : popY || 0
    );

    if (victim.hp <= 0) {
      victim.state = 'ko';
      victim.hitStun = 99;
      victim.vel.y = Math.max(victim.vel.y, 2.8);
      victim.body.velocity.y = victim.vel.y;
      victim.onGround = false;
      this.koSlowTimer = 0.90;
      this._playClip(victim, 'KO', 0.06);
      sound.playKO(victim.charId, impact, victim.slot);
      this.hitstop = 0.11;
      this.shakeAmt = 0.30;
    } else if (isBlocked) {
      sound.playBlock(victim.charId, impact, victim.slot);
      this.hitstop = 0.03;
      this.shakeAmt = 0.04;
    } else {
      victim.state = 'hit';
      victim.stateTime = 0;
      victim.hitStun = hitStun;
      this._playClip(victim, 'Hit', 0.05);
      if (kind === 'special') sound.playSpecialHit(victim.charId, impact, victim.slot);
      else if (kind === 'uppercut') sound.playUppercutHit(victim.charId, impact, victim.slot);
      else if (kind === 'kick' || kind === 'lowkick' || kind === 'jumpkick') {
        sound.playKickHit(victim.charId, impact, victim.slot);
      } else sound.playPunchHit(victim.charId, impact, victim.slot);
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
      attacker.body.velocity.x = attacker.vel.x;
      defender.body.velocity.x = defender.vel.x;
      attacker.superMeter = Math.min(100, attacker.superMeter + 8);
      defender.superMeter = Math.min(100, defender.superMeter + 8);
      const mx = (attacker.pos.x + defender.pos.x) * 0.5;
      this._spawnSparks(new THREE.Vector3(mx, 1.25, ARENA.laneZ), 0xfef08a, 24);
      sound.playClash({ x: mx, y: 1.25, z: ARENA.laneZ });
      this.showBanner('CLASH!', 0.7);
      return;
    }

    const res = this._applyDamageLocal(defender, attacker, attacker.attackType, dmg, spec.chip, spec.knock, spec.popY || 0, spec.hitStun);
    attacker.superMeter = Math.min(100, attacker.superMeter + (spec.superGain || 8));
    if (!res.blocked) {
      attacker.comboCount += 1;
      attacker.comboResetTimer = 1.4;
      if (attacker.comboCount >= 2) sound.playCombo(attacker.comboCount, { x: attacker.pos.x, y: 1.4, z: ARENA.laneZ });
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
    sound.playVictory(winner?.charId || 'naruto', { x: winner?.pos.x || 0, y: 1.3, z: ARENA.laneZ }, winner?.slot);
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

    if (dist > 3.1 && Math.random() < 0.35) {
      out.dashDir = dir;
    } else if (dist > 2.35 && Math.random() < diffCfg.aggro * 0.32) {
      out.fireball = true;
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
  // Fixed 60 Hz Physics Step (Coyote Time, Input Buffer, Surface Traction, Cannon Sync)
  // -------------------------------------------------------------------------
  _stepFighterPhysics(fighter, foe, inp, dt) {
    if (fighter.comboResetTimer > 0) {
      fighter.comboResetTimer -= dt;
      if (fighter.comboResetTimer <= 0) fighter.comboCount = 0;
    }
    if (fighter.turnTimer > 0) fighter.turnTimer = Math.max(0, fighter.turnTimer - dt);

    // Track buffered discrete inputs so combos & jumps chain smoothly across recovery
    if (inp.special) fighter.inputBuffer = { action: 'special', crouch: inp.crouch, timer: 0.14 };
    else if (inp.fireball) fighter.inputBuffer = { action: 'fireball', crouch: false, timer: 0.14 };
    else if (inp.kick) fighter.inputBuffer = { action: 'kick', crouch: inp.crouch, timer: 0.14 };
    else if (inp.punch) fighter.inputBuffer = { action: 'punch', crouch: inp.crouch, timer: 0.14 };
    else if (inp.jump) fighter.inputBuffer = { action: 'jump', crouch: false, timer: 0.12 };
    else if (inp.dashDir) fighter.inputBuffer = { action: 'dash', dir: inp.dashDir, timer: 0.12 };
    else if (fighter.inputBuffer) {
      fighter.inputBuffer.timer -= dt;
      if (fighter.inputBuffer.timer <= 0) fighter.inputBuffer = null;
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
    const surface = surfaceAtX(fighter.pos.x);
    const surfCfg = SURFACE_PHYSICS[surface] || SURFACE_PHYSICS.concrete;
    const holdingAway = canControl && inp.moveX * facingSign < -0.35 && foe && Math.abs(foe.pos.x - fighter.pos.x) < 2.9 && Boolean(foe.attackType);

    fighter.crouch = canControl && Boolean(inp.crouch) && fighter.onGround && !inp.blocking;
    fighter.blocking = canControl && fighter.onGround && (Boolean(inp.blocking) || holdingAway);

    // Coyote grace window while grounded
    if (fighter.onGround) fighter.coyoteTimer = 0.11;
    else fighter.coyoteTimer = Math.max(0, fighter.coyoteTimer - dt);

    // Execute buffered or fresh actions when controllable
    if (canControl) {
      const buf = fighter.inputBuffer;
      const wantJump = inp.jump || (buf?.action === 'jump');
      const wantKick = inp.kick || (buf?.action === 'kick');
      const wantPunch = inp.punch || (buf?.action === 'punch');
      const wantFireball = inp.fireball || (buf?.action === 'fireball');
      const wantSpecial = inp.special || (buf?.action === 'special');
      const dashDir = inp.dashDir || (buf?.action === 'dash' ? buf.dir : 0);
      const useCrouch = inp.crouch || Boolean(buf?.crouch);

      if (wantJump && fighter.coyoteTimer > 0 && !fighter.blocking) {
        fighter.coyoteTimer = 0;
        fighter.inputBuffer = null;
        fighter.vel.y = 7.15;
        fighter.vel.x = inp.moveX * fighter.cfg.moveSpeed * 1.15 + fighter.vel.x * 0.25;
        fighter.body.velocity.set(fighter.vel.x, fighter.vel.y, 0);
        fighter.onGround = false;
        fighter.crouch = false;
        fighter.squashY = 1.09;
        fighter.model.physRig?.onJumpLaunch();
        this._playClip(fighter, 'Jump', 0.06);
        sound.playJump(fighter.charId, { x: fighter.pos.x, y: 0.2, z: ARENA.laneZ }, fighter.slot, surface);
        this._spawnDust(new THREE.Vector3(fighter.pos.x, 0.05, ARENA.laneZ), 0, 6);
        if (this.mode === 'wifi' && fighter.slot === this.mySlot) {
          this._sendMyNetState(true, 'jump');
        }
      } else if (!fighter.onGround && wantKick) {
        if (this._startAttack(fighter, 'jumpkick')) fighter.inputBuffer = null;
      } else if (fighter.onGround && !fighter.blocking) {
        if (wantSpecial) {
          if (this._startAttack(fighter, 'special')) fighter.inputBuffer = null;
        } else if (wantFireball) {
          if (this._startAttack(fighter, 'fireball')) fighter.inputBuffer = null;
        } else if (wantKick) {
          if (this._startAttack(fighter, useCrouch ? 'lowkick' : 'kick')) fighter.inputBuffer = null;
        } else if (wantPunch) {
          const nearFoe = foe && Math.abs(foe.pos.x - fighter.pos.x) < 0.96 && foe.onGround && foe.blocking && inp.moveX * facingSign > 0.35;
          if (nearFoe) {
            fighter.inputBuffer = null;
            this._executeCloseThrow3D(fighter, foe);
          } else if (this._startAttack(fighter, useCrouch ? 'uppercut' : 'punch')) {
            fighter.inputBuffer = null;
          }
        } else if (dashDir) {
          fighter.inputBuffer = null;
          this._startDash(fighter, dashDir);
        }
      }
    }

    // Horizontal surface-aware acceleration / deceleration curves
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
          const targetLunge = facingSign * spec.lunge * surfCfg.traction;
          fighter.vel.x += (targetLunge - fighter.vel.x) * Math.min(1, dt * 22);
        } else {
          fighter.vel.x *= Math.exp(-dt * 12);
        }
      }
      if (fighter.state === 'fireball' && !fighter.attackDidHit && fighter.stateTime >= spec.hitStart) {
        fighter.attackDidHit = true;
        const spawnP = fighter.model.physRig?.getStrikeWorldPos('punch', new THREE.Vector3(fighter.pos.x + facingSign * 0.65, 1.25, ARENA.laneZ));
        this._spawnProjectile3D(fighter, spawnP.x, Math.max(0.85, spawnP.y), facingSign * 7.2, false);
      } else if (foe && spec.range > 0) {
        this._checkAttackHit(fighter, foe);
      }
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
        const moveInput = (fighter.blocking || fighter.crouch || Math.abs(inp.moveX) < 0.08) ? 0 : inp.moveX;
        const moveSign = Math.sign(moveInput);
        if (moveSign !== 0 && fighter.lastMoveSign !== 0 && moveSign !== fighter.lastMoveSign && Math.abs(fighter.vel.x) > 1.6) {
          fighter.turnTimer = 0.14;
          sound.playClothRustle(fighter.charId, { x: fighter.pos.x, y: 1.0, z: ARENA.laneZ }, 0.65, fighter.slot);
        }
        if (moveSign !== 0) fighter.lastMoveSign = moveSign;

        const targetVx = moveInput * fighter.cfg.moveSpeed * surfCfg.traction;
        const isReversing = targetVx * fighter.vel.x < -1.1;
        const rate = isReversing ? surfCfg.accel * 1.45 : Math.abs(targetVx) > 0.1 ? surfCfg.accel : surfCfg.decel;
        if (isReversing) {
          this._spawnDust(new THREE.Vector3(fighter.pos.x, 0.05, ARENA.laneZ), -Math.sign(targetVx), 2);
        }
        fighter.vel.x += (targetVx - fighter.vel.x) * Math.min(1, dt * rate);
      } else {
        fighter.vel.x += (inp.moveX * fighter.cfg.moveSpeed * 0.9 - fighter.vel.x) * Math.min(1, dt * 4.5);
      }
    }

    // Drive Cannon-es body velocity & keep Z aligned to 2.5D combat plane
    const preVy = fighter.body.velocity.y;
    fighter.body.velocity.x = fighter.vel.x;
    fighter.body.position.z = ARENA.laneZ;
    // Asymmetric apex hang feel during jump rise near peak
    if (!fighter.onGround && Math.abs(fighter.body.velocity.y) < 1.35) {
      fighter.body.applyForce(new CANNON.Vec3(0, fighter.body.mass * 5.8, 0), fighter.body.position);
    }

    // Step result will be read after world.step(FIXED_DT) -> store preVy & handle ground check cleanly
    fighter._preStepVy = preVy;
  }

  _postStepFighterSync(fighter, dt) {
    // Sync Three.js position from Cannon-es physics body
    const bx = THREE.MathUtils.clamp(fighter.body.position.x, ARENA.minX, ARENA.maxX);
    let by = fighter.body.position.y;
    if (bx !== fighter.body.position.x) {
      fighter.body.position.x = bx;
    }

    const preVy = fighter._preStepVy ?? fighter.vel.y;
    fighter.vel.set(fighter.body.velocity.x, fighter.body.velocity.y, 0);

    // Mid-flight live wall ricochet on hard knockback
    if ((fighter.state === 'hit' || fighter.state === 'ko') && !fighter.wallBounced && Math.abs(fighter.vel.x) > 2.2) {
      if (bx <= ARENA.minX + 0.08 || bx >= ARENA.maxX - 0.08) {
        this._triggerWallSlam(fighter, Math.sign(bx));
      }
    }

    const surface = surfaceAtX(bx);

    // Ground contact & juggle bounce check from Cannon-es vertical position/velocity
    if (by <= 0.035 && fighter.body.velocity.y <= 0.15) {
      by = 0;
      fighter.body.position.y = 0;
      if (!fighter.onGround && preVy < -2.0) {
        if ((fighter.state === 'hit' || fighter.state === 'ko') && fighter.bounceLeft > 0 && -preVy > 3.7) {
          fighter.bounceLeft = 0;
          by = 0.03;
          fighter.body.position.y = by;
          fighter.body.velocity.y = Math.min(3.4, -preVy * 0.35);
          fighter.body.velocity.x *= 0.72;
          fighter.vel.set(fighter.body.velocity.x, fighter.body.velocity.y, 0);
          fighter.onGround = false;
          fighter.squashY = 0.85;
          fighter.model.physRig?.onLanding(-preVy);
          sound.playLand({ x: bx, y: 0.1, z: ARENA.laneZ }, -preVy, surface, fighter.charId, fighter.slot);
          this._spawnDust(new THREE.Vector3(bx, 0.06, ARENA.laneZ), 0, 9);
        } else {
          fighter.body.velocity.y = 0;
          fighter.vel.y = 0;
          fighter.onGround = true;
          fighter.bounceLeft = 1;
          fighter.squashY = Math.max(0.84, 1.0 - (-preVy * 0.017));
          fighter.model.physRig?.onLanding(-preVy);
          this.shakeAmt = Math.max(this.shakeAmt, Math.min(0.065, -preVy * 0.007));
          sound.playLand({ x: bx, y: 0.05, z: ARENA.laneZ }, -preVy, surface, fighter.charId, fighter.slot);
          this._spawnDust(new THREE.Vector3(bx, 0.05, ARENA.laneZ), 0, 5);
        }
      } else {
        fighter.body.velocity.y = 0;
        fighter.vel.y = 0;
        fighter.onGround = true;
        fighter.bounceLeft = 1;
      }
      if (fighter.onGround && fighter.state === 'jumpkick') {
        fighter.state = 'idle';
        fighter.attackType = null;
      }
    } else if (by > 0.06) {
      fighter.onGround = false;
    }

    fighter.pos.set(bx, by, ARENA.laneZ);

    // Push nearby loose cones/crates smoothly if fighter walks/dashes into them
    for (const p of this.dynProps) {
      const dx = p.body.position.x - bx;
      const dz = p.body.position.z - ARENA.laneZ;
      if (Math.abs(dx) < 0.62 && Math.abs(dz) < 0.62 && by < 0.6 && Math.abs(fighter.vel.x) > 0.8) {
        p.body.wakeUp();
        p.body.applyImpulse(new CANNON.Vec3(fighter.vel.x * 1.4, 0.8, 0), new CANNON.Vec3(0, 0.25, 0));
      }
    }

    // Damped spring squash & stretch + dynamic tilt
    const sqForce = (1.0 - fighter.squashY) * 210 - fighter.squashVel * 16;
    fighter.squashVel += sqForce * dt;
    fighter.squashY = THREE.MathUtils.clamp(fighter.squashY + fighter.squashVel * dt, 0.82, 1.15);
    const invXZ = 1.0 / Math.sqrt(fighter.squashY);

    let targetLean = 0;
    if (fighter.state === 'dash') targetLean = -Math.sign(fighter.vel.x) * 0.14;
    else if (fighter.state === 'hit') targetLean = Math.sign(fighter.vel.x) * 0.18;
    else if (fighter.turnTimer > 0) targetLean = Math.sign(fighter.vel.x) * 0.10;
    else if (fighter.state === 'idle' && Math.abs(fighter.vel.x) > 1.2) targetLean = -Math.sign(fighter.vel.x) * 0.055;
    fighter.leanZ += (targetLean - fighter.leanZ) * Math.min(1, dt * 14);

    if (fighter.state === 'idle') {
      if (!fighter.onGround) {
        this._playClip(fighter, 'Jump', 0.07);
      } else {
        fighter.curClip = null;
        this._updateAnimationBlendTree(fighter, dt);
        if (!fighter.blocking && !fighter.crouch && Math.abs(fighter.vel.x) > 0.42) {
          const fast = Math.abs(fighter.vel.x) > 3.1;
          sound.playFootstep(fighter.charId, { x: bx, y: 0.05, z: ARENA.laneZ }, fast, fighter.slot, surface);
        }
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
      rf.body.position.set(rf.pos.x, rf.pos.y, ARENA.laneZ);
      let dYaw = t.yaw - rf.yaw;
      while (dYaw > Math.PI) dYaw -= Math.PI * 2;
      while (dYaw < -Math.PI) dYaw += Math.PI * 2;
      rf.yaw += dYaw * blend;
      rf.hp = t.hp;
      rf.maxHp = t.maxHp || BASE_MAX_HP;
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
      f1.body.position.x = f1.pos.x;
      f2.body.position.x = f2.pos.x;
    }
  }

  _executeCloseThrow3D(att, foe) {
    this.attackSeq += 1;
    const facing = att.yaw >= 0 ? 1 : -1;
    att.state = 'punch';
    att.stateTime = 0.08;
    att.attackType = 'punch';
    att.attackDidHit = true;
    this._playClip(att, 'Punch', 0.05);
    this.showToast('THROW!', 0.9);
    const dmg = Math.round(att.cfg.punchDmg * 1.45);
    if (this.mode === 'wifi' && att.slot === this.mySlot) {
      this.net.send({
        type: 'hit_attempt',
        targetSlot: foe.slot,
        seq: this.attackSeq,
        attackType: 'uppercut',
        dmg,
        chip: dmg,
        knock: 4.8,
        popY: 4.6,
        hitStun: 0.45,
      });
    } else {
      foe.blocking = false;
      this._applyDamageLocal(foe, att, 'uppercut', dmg, dmg, 4.8, 4.6, 0.45);
      if (foe.hp <= 0) this._triggerRoundKO(att.slot);
    }
  }

  _spawnProjectile3D(fighter, x, y, vx, fromRemote = false) {
    const grp = new THREE.Group();
    const core = new THREE.Mesh(
      new THREE.SphereGeometry(0.18, 14, 12),
      new THREE.MeshBasicMaterial({ color: 0xffffff })
    );
    const aura = new THREE.Mesh(
      new THREE.SphereGeometry(0.32, 14, 12),
      new THREE.MeshBasicMaterial({
        color: fighter.cfg.auraColor || 0x38bdf8,
        transparent: true,
        opacity: 0.62,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    grp.add(core, aura);
    grp.position.set(x, y, ARENA.laneZ);
    this.scene.add(grp);

    const pan = { x, y, z: ARENA.laneZ };
    sound.playFireball(fighter.charId, pan, fighter.slot);
    this.projectiles.push({
      slot: fighter.slot,
      charId: fighter.charId,
      mesh: grp,
      aura,
      x,
      y,
      vx,
      life: 1.5,
      fromRemote,
      auraColor: fighter.cfg.auraColor || 0x38bdf8,
    });

    if (!fromRemote && this.mode === 'wifi' && fighter.slot === this.mySlot) {
      this.net.send({ type: 'fireball_spawn', x, y, vx });
    }
  }

  _stepProjectiles3D(dt) {
    const [f1, f2] = this.fighters;
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.life -= dt;
      p.x += p.vx * dt;
      p.mesh.position.set(p.x, p.y, ARENA.laneZ);
      p.aura.scale.setScalar(1.0 + Math.sin(this._simTime * 28 + i) * 0.16);

      if (Math.random() < 0.65) {
        this._spawnSparks(p.mesh.position, p.auraColor, 1);
      }

      if (p.life <= 0 || p.x < ARENA.minX - 0.8 || p.x > ARENA.maxX + 0.8) {
        this.scene.remove(p.mesh);
        this.projectiles.splice(i, 1);
        continue;
      }

      // Projectile-vs-Projectile Clash
      let clashed = false;
      for (let j = i - 1; j >= 0; j--) {
        const o = this.projectiles[j];
        if (o.slot === p.slot) continue;
        if (Math.abs(o.x - p.x) < 0.55 && Math.abs(o.y - p.y) < 0.55) {
          const mid = new THREE.Vector3((o.x + p.x) * 0.5, (o.y + p.y) * 0.5, ARENA.laneZ);
          this._spawnSparks(mid, 0xfef08a, 24);
          sound.playClash({ x: mid.x, y: mid.y, z: ARENA.laneZ });
          this.showBanner('CLASH!', 0.7);
          this.scene.remove(p.mesh);
          this.scene.remove(o.mesh);
          this.projectiles.splice(i, 1);
          this.projectiles.splice(j, 1);
          i = Math.min(i, this.projectiles.length);
          clashed = true;
          break;
        }
      }
      if (clashed) continue;

      // Hit Fighter
      const target = p.slot === 1 ? f2 : f1;
      const att = p.slot === 1 ? f1 : f2;
      if (!target || !att || this.roundPhase !== 'fight') continue;
      const targetH = target.crouch ? 0.75 : 1.55;
      if (Math.abs(p.x - target.pos.x) < 0.52 && p.y >= target.pos.y - 0.1 && p.y <= target.pos.y + targetH) {
        this.scene.remove(p.mesh);
        this.projectiles.splice(i, 1);
        if (this.mode === 'wifi' && !p.fromRemote && att.slot === this.mySlot) {
          this.attackSeq += 1;
          this.net.send({
            type: 'hit_attempt',
            targetSlot: target.slot,
            seq: this.attackSeq,
            attackType: 'fireball',
            dmg: att.cfg.punchDmg + 4,
            chip: 3,
            knock: 2.5,
            popY: 0,
            hitStun: 0.26,
          });
        } else if (this.mode === 'solo') {
          this._applyDamageLocal(target, att, 'fireball', att.cfg.punchDmg + 4, 3, 2.5, 0, 0.26);
          if (target.hp <= 0) this._triggerRoundKO(att.slot);
        }
      }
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
      mhp: me.maxHp,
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
    for (let i = 0; i < count; i++) {
      if (this.particles.length >= 96) this.particles.shift();
      const ang = Math.random() * Math.PI * 2;
      const spd = 2.0 + Math.random() * 4.8;
      this.particles.push({
        x: pos.x,
        y: pos.y,
        z: pos.z,
        vx: Math.cos(ang) * spd,
        vy: 1.4 + Math.random() * 4.0,
        vz: (Math.random() - 0.5) * 2.2,
        life: 0.24 + Math.random() * 0.28,
        grav: 10.5,
        colorHex,
      });
    }
  }

  _spawnDust(pos, dirX = 0, count = 5) {
    for (let i = 0; i < count; i++) {
      if (this.particles.length >= 96) this.particles.shift();
      this.particles.push({
        x: pos.x,
        y: pos.y,
        z: pos.z,
        vx: dirX * (0.8 + Math.random() * 2.0) + (Math.random() - 0.5) * 1.4,
        vy: 0.4 + Math.random() * 1.2,
        vz: (Math.random() - 0.5) * 0.8,
        life: 0.22 + Math.random() * 0.18,
        grav: 2.0,
        colorHex: 0xd6d3d1,
      });
    }
  }

  _updateEnvironmentAnimation(dt) {
    this._simTime += dt;
    const t = this._simTime;

    // Gentle wind gusts on trees & verge tufts + LOD visibility distance updates
    for (const w of this.windFoliage) {
      const gust = Math.sin(t * 1.45 + w.phase) * 0.65 + Math.sin(t * 3.1 + w.phase * 1.7) * 0.35;
      w.node.rotation.z = w.baseRotZ + gust * w.amp;
      w.node.rotation.x = w.baseRotX + Math.cos(t * 1.15 + w.phase) * (w.amp * 0.45);
    }

    for (const lod of this.lods) {
      lod.update(this.camera);
    }

    // Subtle atmospheric horizon parallax tracking camera horizontal pan
    if (this.distantTerrainGroup) {
      this.distantTerrainGroup.position.x = -this.camPos.x * 0.14;
    }
  }

  _applyRenderInterpolation(alpha) {
    const a = THREE.MathUtils.clamp(alpha, 0, 1);
    for (const f of this.fighters) {
      if (!f) continue;
      f.renderPos.lerpVectors(f.prevPos, f.pos, a);
      f.model.root.position.copy(f.renderPos);
    }
    for (const p of this.dynProps) {
      p.mesh.position.lerpVectors(p.prevPos, p.currPos, a);
      p.mesh.quaternion.slerpQuaternions(p.prevQuat, p.currQuat, a);
    }
  }

  _updateParticles(dt) {
    if (!this.particleMesh) return;
    let active = 0;
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      p.vy -= p.grav * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;

      this._particleDummy.position.set(p.x, p.y, p.z);
      this._particleDummy.scale.setScalar(Math.max(0.12, p.life * 2.8));
      this._particleDummy.updateMatrix();
      this.particleMesh.setMatrixAt(active, this._particleDummy.matrix);
      this.particleMesh.setColorAt(active, this._particleCol.setHex(p.colorHex));
      active += 1;
    }
    this.particleMesh.count = active;
    if (active > 0) {
      this.particleMesh.instanceMatrix.needsUpdate = true;
      if (this.particleMesh.instanceColor) this.particleMesh.instanceColor.needsUpdate = true;
    }
  }

  _updateFloorMarkers() {
    const [f1, f2] = this.fighters;
    if (!f1 || !f2) return;
    [f1, f2].forEach((f, idx) => {
      const rp = f.renderPos || f.pos;
      const hFade = THREE.MathUtils.clamp(1.0 - rp.y * 0.42, 0.25, 1.0);
      if (this.rings[idx]) {
        this.rings[idx].position.set(rp.x, 0.022, rp.z);
        this.rings[idx].scale.setScalar(THREE.MathUtils.lerp(0.85, 1.0, hFade));
        this.rings[idx].material.opacity = 0.56 * hFade;
      }
      if (this.contactShadows[idx]) {
        this.contactShadows[idx].position.set(rp.x, 0.019, rp.z);
        this.contactShadows[idx].scale.setScalar(THREE.MathUtils.lerp(1.22, 0.96, hFade));
        this.contactShadows[idx].material.opacity = 0.85 * hFade;
      }
    });
  }

  _getDesiredCamera() {
    const [f1, f2] = this.fighters;
    if (!f1 || !f2) return { pos: this._camTargetPos.copy(this.camPos), look: this._camTargetLook.copy(this.camLook) };

    const p1 = f1.renderPos || f1.pos;
    const p2 = f2.renderPos || f2.pos;
    const midX = (p1.x + p2.x) * 0.5;
    const dist = Math.abs(p2.x - p1.x);
    const maxY = Math.max(p1.y, p2.y);
    const vp = this._getViewportSize();
    const aspect = Math.max(0.5, vp.width / vp.height);
    const portraitPad = aspect < 1.0 ? (1.0 - aspect) * 4.4 : 0;

    if (this.gameState === 'menu') {
      this._camTargetPos.set(0.0, 1.85, 7.6 + portraitPad * 0.8);
      this._camTargetLook.set(0.0, 1.55, -1.2);
      return { pos: this._camTargetPos, look: this._camTargetLook };
    }

    let zoomZ = THREE.MathUtils.clamp(5.10 + dist * 0.65 + portraitPad, 5.3, 10.4);
    let targetX = midX * 0.90;
    let targetY = 1.65 + dist * 0.06 + maxY * 0.35;

    if (this.koSlowTimer > 0) {
      const loser = f1.hp <= 0 ? f1 : f2.hp <= 0 ? f2 : null;
      if (loser) {
        const lp = loser.renderPos || loser.pos;
        targetX = THREE.MathUtils.lerp(targetX, lp.x, 0.55);
        zoomZ -= 1.35;
        targetY = 1.35 + lp.y * 0.4;
      }
    }

    this._camTargetPos.set(targetX, targetY, ARENA.laneZ + zoomZ);
    this._camTargetLook.set(targetX, 1.25 + maxY * 0.25, -1.2);
    return { pos: this._camTargetPos, look: this._camTargetLook };
  }

  _snapCameraImmediate() {
    const { pos, look } = this._getDesiredCamera();
    this.camPos.copy(pos);
    this.camLook.copy(look);
    this.camVel.set(0, 0, 0);
    this.lookVel.set(0, 0, 0);
    this.camera.position.copy(pos);
    this.camera.lookAt(look);
    sound.updateListener(pos, look);
  }

  _stepCriticallyDampedSpring(cur, vel, target, omega, dt) {
    const f = 1 + 2 * omega * dt;
    const oo = omega * omega;
    const hoo = dt * oo;
    const hhoo = dt * hoo;
    const detInv = 1 / (f + hhoo);
    for (const axis of ['x', 'y', 'z']) {
      const detX = f * cur[axis] + dt * vel[axis] + hhoo * target[axis];
      const detV = vel[axis] + hoo * (target[axis] - cur[axis]);
      cur[axis] = detX * detInv;
      vel[axis] = detV * detInv;
    }
  }

  _updateCamera(dt) {
    const { pos, look } = this._getDesiredCamera();
    this._stepCriticallyDampedSpring(this.camPos, this.camVel, pos, 9.2, dt);
    this._stepCriticallyDampedSpring(this.camLook, this.lookVel, look, 10.5, dt);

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
    sound.updateListener(this.camPos, this.camLook);
  }

  _updateHud() {
    const [f1, f2] = this.fighters;
    if (!f1 || !f2) return;

    const c = this._hudCache;
    const setW = (el, k, val) => {
      if (el && c[k] !== val) {
        c[k] = val;
        el.style.width = val;
      }
    };
    const setTxt = (el, k, val) => {
      if (el && c[k] !== val) {
        c[k] = val;
        el.textContent = val;
      }
    };

    const p1Pct = `${Math.max(0, Math.min(100, (f1.hp / Math.max(1, f1.maxHp)) * 100)).toFixed(1)}%`;
    const p2Pct = `${Math.max(0, Math.min(100, (f2.hp / Math.max(1, f2.maxHp)) * 100)).toFixed(1)}%`;
    setW(this.ui.p1HpFill, 'p1Hp', p1Pct);
    setW(this.ui.p1HpTrail, 'p1Tr', p1Pct);
    setW(this.ui.p2HpFill, 'p2Hp', p2Pct);
    setW(this.ui.p2HpTrail, 'p2Tr', p2Pct);

    const s1 = Math.round(f1.superMeter);
    const s2 = Math.round(f2.superMeter);
    setW(this.ui.p1Super, 'p1Sw', `${s1}%`);
    setW(this.ui.p2Super, 'p2Sw', `${s2}%`);
    setTxt(this.ui.p1SuperTag, 'p1St', `SHADOW ${s1}%`);
    setTxt(this.ui.p2SuperTag, 'p2St', `SHADOW ${s2}%`);

    if (this.ui.touchSpecial) {
      const me = this.fighters[this.mySlot - 1] || f1;
      const ready = me.superMeter >= 50;
      if (c.spReady !== ready) {
        c.spReady = ready;
        this.ui.touchSpecial.classList.toggle('ready', ready);
      }
    }

    const renderDots = (wins, reverse = false) => {
      const arr = [];
      for (let i = 1; i <= ROUNDS_TO_WIN; i++) arr.push(wins >= i ? '●' : '○');
      if (reverse) arr.reverse();
      return arr.join(' ');
    };
    setTxt(this.ui.p1Dots, 'd1', renderDots(this.p1Wins, false));
    setTxt(this.ui.p2Dots, 'd2', renderDots(this.p2Wins, true));
    setTxt(this.ui.hudRoundLabel, 'rl', `ROUND ${this.round}`);
    const totalSec = Math.max(0, Math.ceil(this.roundTimer));
    const m = Math.floor(totalSec / 60);
    const s = String(totalSec % 60).padStart(2, '0');
    setTxt(this.ui.hudTimer, 'tm', `${m}:${s}`);

    if (this.ui.comboP1) {
      const show1 = f1.comboCount >= 2;
      if (c.c1Vis !== show1) {
        c.c1Vis = show1;
        this.ui.comboP1.classList.toggle('hidden', !show1);
      }
      if (show1) setTxt(this.ui.comboP1, 'c1Txt', `${f1.comboCount} HIT COMBO!`);
    }
    if (this.ui.comboP2) {
      const show2 = f2.comboCount >= 2;
      if (c.c2Vis !== show2) {
        c.c2Vis = show2;
        this.ui.comboP2.classList.toggle('hidden', !show2);
      }
      if (show2) setTxt(this.ui.comboP2, 'c2Txt', `${f2.comboCount} HIT COMBO!`);
    }

    if (this.ui.hudNetPill && this.mode === 'wifi') {
      const tag = this.net.roomCode ? `ROOM ${this.net.roomCode}` : 'ONLINE';
      setTxt(this.ui.hudNetPill, 'np', `${tag} · ${this.net.pingMs || '--'}ms`);
    }
  }

  _updateAdaptivePerformance(rawDt) {
    if (this.qualityMode !== 'auto' || document.hidden || rawDt <= 0.001) return;
    if (this.ui.loadingScreen && !this.ui.loadingScreen.classList.contains('hidden')) return;
    this._perfWatchTimer += rawDt;
    if (this._perfWatchTimer < 1.8) return;
    this._perfWatchTimer = 0;

    // Step DPR smoothly down when frame pacing dips below 44 FPS, recover cleanly above 57 FPS
    const isSwiftShader = /SwiftShader|llvmpipe/i.test(String(this.renderer.getContext()?.getParameter?.(this.renderer.getContext().RENDERER) || ''));
    if (isSwiftShader) return;

    if (this.avgFps < 44) {
      if (this.adaptiveDprCap > 0.88) {
        this.adaptiveDprCap = Math.max(0.85, Number((this.adaptiveDprCap - 0.18).toFixed(2)));
        this._applyQuality();
      } else if (this.adaptiveShadows) {
        this.adaptiveShadows = false;
        this._applyQuality();
      }
    } else if (this.avgFps > 57 && this.adaptiveDprCap < (this.isLowEndDevice ? 1.15 : 1.5)) {
      this.adaptiveDprCap = Math.min(this.isLowEndDevice ? 1.15 : 1.5, Number((this.adaptiveDprCap + 0.12).toFixed(2)));
      this._applyQuality();
    }
  }

  _animate() {
    requestAnimationFrame(() => this._animate());
    const rawDt = Math.min(this._clock.getDelta(), 0.05);

    if (rawDt > 0.001) {
      this._fpsSamples.push(1 / rawDt);
      if (this._fpsSamples.length > 45) this._fpsSamples.shift();
      this.avgFps = this._fpsSamples.reduce((a, b) => a + b, 0) / this._fpsSamples.length;
    }

    // Pause background 3D scene rendering while interactive full-screen loading video plays
    if (this.ui.loadingScreen && !this.ui.loadingScreen.classList.contains('hidden')) {
      return;
    }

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
      f1.model.physRig?.beginFrame();
      f2.model.physRig?.beginFrame();
      f1.model.mixer.update(rawDt);
      f2.model.mixer.update(rawDt);
      f1.model.physRig?.update(f1, f2, Math.max(0.001, rawDt), this._simTime);
      f2.model.physRig?.update(f2, f1, Math.max(0.001, rawDt), this._simTime);
      this._updateFloorMarkers();
      this._updateEnvironmentAnimation(rawDt);
      this._updateCamera(rawDt);
      this.renderer.render(this.scene, this.camera);
      return;
    }

    if (this.gameState === 'fighting' && f1 && f2) {
      let timeScale = 1.0;
      if (this.hitstop > 0) {
        this.hitstop -= rawDt;
        timeScale = 0.07;
      } else if (this.koSlowTimer > 0) {
        this.koSlowTimer -= rawDt;
        timeScale = 0.25;
      }
      const scaledDt = rawDt * timeScale;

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
              timer: ROUND_SECONDS,
            });
          }
        }
      } else if (this.roundPhase === 'fight') {
        if (this.mode !== 'wifi' || this.mySlot === 1) {
          this.roundTimer -= scaledDt;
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
          if (this.p1Wins >= ROUNDS_TO_WIN || this.p2Wins >= ROUNDS_TO_WIN) {
            const wSlot = this.p1Wins >= ROUNDS_TO_WIN ? 1 : 2;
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
                timer: ROUND_SECONDS,
                phase: 'fighting',
              });
            }
            this._beginRound(nextR);
          }
        }
      }

      // Fixed 60 Hz physics accumulator decoupled from rendering FPS + sub-frame interpolation
      this.physAccumulator = Math.min(this.physAccumulator + scaledDt, FIXED_DT * 4);
      while (this.physAccumulator >= FIXED_DT) {
        this.physAccumulator -= FIXED_DT;
        f1.prevPos.copy(f1.pos);
        f2.prevPos.copy(f2.pos);
        for (const p of this.dynProps) {
          p.prevPos.copy(p.currPos);
          p.prevQuat.copy(p.currQuat);
        }
        if (this.mode === 'solo') {
          const p1In = this.input.getInput();
          const aiIn = this._getAiInput(FIXED_DT, f2, f1);
          this._stepFighterPhysics(f1, f2, p1In, FIXED_DT);
          this._stepFighterPhysics(f2, f1, aiIn, FIXED_DT);
          this.world.step(FIXED_DT);
          this._postStepFighterSync(f1, FIXED_DT);
          this._postStepFighterSync(f2, FIXED_DT);
          this._resolveBodySeparation();
        } else {
          const me = this.fighters[this.mySlot - 1];
          const remote = this.fighters[this.mySlot === 1 ? 1 : 0];
          const myIn = this.input.getInput();
          this._stepFighterPhysics(me, remote, myIn, FIXED_DT);
          this.world.step(FIXED_DT);
          this._postStepFighterSync(me, FIXED_DT);
          this._updateRemoteFighter(remote, FIXED_DT);
          this._resolveBodySeparation();
        }
        for (const p of this.dynProps) {
          p.currPos.set(p.body.position.x, p.body.position.y, p.body.position.z);
          p.currQuat.set(p.body.quaternion.x, p.body.quaternion.y, p.body.quaternion.z, p.body.quaternion.w);
        }
        this._stepProjectiles3D(FIXED_DT);
        this.physicsStepsTotal += 1;
      }

      if (this.mode === 'wifi') {
        this._netSendAcc += rawDt;
        if (this._netSendAcc >= 0.04) {
          this._netSendAcc = 0;
          this._sendMyNetState(false);
        }
      }

      f1.model.physRig?.beginFrame();
      f2.model.physRig?.beginFrame();
      f1.model.mixer.update(scaledDt);
      f2.model.mixer.update(scaledDt);
      f1.model.physRig?.update(f1, f2, Math.max(0.001, scaledDt), this._simTime);
      f2.model.physRig?.update(f2, f1, Math.max(0.001, scaledDt), this._simTime);
      this._applyRenderInterpolation(this.physAccumulator / FIXED_DT);
      this._updateFloorMarkers();
      this._updateEnvironmentAnimation(rawDt);
      this._updateParticles(rawDt);
      this._updateCamera(rawDt);
      this._updateHud();
      this._updateAdaptivePerformance(rawDt);
    } else if (f1 && f2) {
      f1.model.physRig?.beginFrame();
      f2.model.physRig?.beginFrame();
      f1.model.mixer.update(0);
      f2.model.mixer.update(0);
      f1.model.physRig?.update(f1, f2, 0.001, this._simTime);
      f2.model.physRig?.update(f2, f1, 0.001, this._simTime);
      this._updateFloorMarkers();
      this._updateEnvironmentAnimation(rawDt);
      this._updateParticles(rawDt);
    }

    this.renderer.render(this.scene, this.camera);
  }
}
