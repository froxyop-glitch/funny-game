/**
 * 2D Contra Run-and-Gun Engine — Fixed 60 Hz Physics + Sub-Frame Render Interpolation
 * Supports:
 *  1) Side-Scrolling Contra Campaign (Solo or 2P Online Co-op via Room ID) -> Mecha-DATM Boss
 *  2) 1v1 Contra Gunfight Arena (Solo vs AI or 1v1 Online via Room ID) -> First to 3 Round Wins (2:30 / 240 HP)
 */

import { FightInputController } from './controls.js';
import { sound } from './sound.js';
import {
  HERO_PALETTES,
  WEAPON_META,
  drawContraBackdrop,
  drawWorldStructures,
  drawHeroSprite,
  drawEnemySprite,
  drawPickupSprite,
  drawBossSprite,
  drawBulletsAndEffects,
} from './sprites.js';

const HEROES = {
  naruto: { id: 'naruto', name: 'Naruto', speed: 245, jumpVel: -595, hpBonus: 0, rateMult: 1.04, extraLives: 0, color: '#38bdf8' },
  itachi: { id: 'itachi', name: 'Itachi', speed: 235, jumpVel: -585, hpBonus: 0, rateMult: 1.08, extraLives: 0, color: '#e11d48' },
  zyrethia: { id: 'zyrethia', name: 'Zyrethia', speed: 252, jumpVel: -600, hpBonus: 0, rateMult: 1.16, extraLives: 0, color: '#a855f7' },
  doom: { id: 'doom', name: 'Dr. Doom', speed: 218, jumpVel: -565, hpBonus: 25, rateMult: 0.96, extraLives: 1, color: '#22c55e' },
};

const WEAPONS = {
  N: { dmg: 22, speed: 690, cooldown: 0.16, spread: 0, count: 1, pierce: false, color: '#fde047' },
  S: { dmg: 18, speed: 640, cooldown: 0.23, spread: 0.145, count: 5, pierce: false, color: '#fb7185' },
  L: { dmg: 38, speed: 980, cooldown: 0.26, spread: 0, count: 1, pierce: true, color: '#38bdf8' },
  M: { dmg: 25, speed: 780, cooldown: 0.095, spread: 0.03, count: 1, pierce: false, color: '#fb923c' },
  F: { dmg: 32, speed: 520, cooldown: 0.24, spread: 0, count: 1, pierce: false, spiral: true, color: '#f97316' },
};

const VIRTUAL_H = 540;
const GROUND_Y = 472;
const GRAVITY = 1520;
const FIXED_DT = 1 / 60;

const ROUND_SECONDS = 150;
const ROUNDS_TO_WIN = 3;
const BASE_MAX_HP = 240;

const CAPSULE_ROTATION = ['S', 'L', 'M', 'F', 'R', 'B'];

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function surfaceAtWorldX(x) {
  const m = Math.abs(x % 900);
  if (m < 360) return 'concrete';
  if (m < 540) return 'wood';
  if (m < 760) return 'grass';
  return 'gravel';
}

export class ContraGame {
  constructor(canvas, ui, net) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.ui = ui;
    this.net = net;
    this.input = new FightInputController(ui);

    this.gameState = 'loading'; // loading | menu | fighting | paused | ended
    this.gameMode = 'campaign'; // 'campaign' | 'duel'
    this.mode = 'solo'; // 'solo' | 'wifi'
    this.aiDifficulty = 'medium';
    this.shadowStyle = '3d'; // '3d' (2D Arcade HD) | 'shadow' (Retro 8-Bit CRT)
    this.mySlot = 1;

    this.isLowEndDevice = this._detectLowPowerDevice();
    this.qualityMode = 'auto';
    this.adaptiveDprCap = this.isLowEndDevice ? 1.15 : 1.75;
    this.dpr = 1;
    this.vw = 960;
    this.vh = VIRTUAL_H;

    this.fighters = [null, null];
    this.enemies = [];
    this.pickups = [];
    this.bullets = Array.from({ length: 180 }, () => ({ active: false }));
    this.particles = Array.from({ length: 160 }, () => ({ active: false }));
    this.explosions = Array.from({ length: 40 }, () => ({ active: false }));
    this.structures = { landmarks: [], platforms: [], props: [] };
    this.boss = null;

    this.camX = 0;
    this.targetCamX = 0;
    this.worldWidth = 6250;
    this.bossLocked = false;
    this.score = 0;
    this.capsuleIdx = 0;
    this.nextEntityId = 1;

    this.round = 1;
    this.p1Wins = 0;
    this.p2Wins = 0;
    this.roundTimer = ROUND_SECONDS;
    this.roundPhase = 'intro';
    this.phaseTimer = 0;
    this.shakeAmt = 0;
    this.bannerTimer = 0;
    this.toastTimer = 0;
    this.hitSeq = 0;
    this.seenHitSeqs = new Set();

    this.physAccumulator = 0;
    this.physicsStepsTotal = 0;
    this._fpsSamples = [];
    this.avgFps = 60;
    this._simTime = 0;
    this._hudCache = {};
    this._netSendAcc = 0;
    this._coopSyncAcc = 0;
    this._duelDroneTimer = 5.5;
    this._aiDecisionTimer = 0;
    this._aiIntent = { moveX: 0, jump: false, prone: false, shoot: true, aimX: -1, aimY: 0 };

    // Build initial Campaign preview background for lobby
    this._buildCampaignWorld();
    this._refreshViewportSize();
    this._bindEvents();
    this._lastTs = performance.now();
  }

  _detectLowPowerDevice() {
    if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
    const uaMob = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
    const coarse = window.matchMedia?.('(pointer: coarse)')?.matches;
    const cores = navigator.hardwareConcurrency || 8;
    const mem = navigator.deviceMemory || 8;
    return Boolean(uaMob || coarse || cores <= 4 || mem <= 4);
  }

  _getViewportSize() {
    const stage = typeof document !== 'undefined' ? document.getElementById('app-stage') : null;
    if (stage?.classList.contains('landscape-rotated')) {
      return { width: Math.max(1, window.innerHeight), height: Math.max(1, window.innerWidth) };
    }
    return { width: Math.max(1, window.innerWidth), height: Math.max(1, window.innerHeight) };
  }

  _refreshViewportSize() {
    const { width, height } = this._getViewportSize();
    const maxDpr = this.qualityMode === 'high' ? 2.0 : this.qualityMode === 'eco' ? 1.0 : this.adaptiveDprCap;
    this.dpr = Math.min(window.devicePixelRatio || 1, maxDpr);

    const aspect = width / Math.max(1, height);
    this.vh = VIRTUAL_H;
    this.vw = clamp(Math.round(VIRTUAL_H * aspect), 760, 1280);

    this.canvas.width = Math.max(1, Math.round(width * this.dpr));
    this.canvas.height = Math.max(1, Math.round(height * this.dpr));
    this._applyQualityButtonText();
  }

  refreshViewport() {
    this._refreshViewportSize();
  }

  _applyQualityButtonText() {
    if (this.ui.btnQuality) {
      const label = this.qualityMode === 'auto' ? 'Auto Smooth' : this.qualityMode === 'high' ? 'High' : 'Mobile Eco';
      this.ui.btnQuality.textContent = `Graphics: ${label}`;
    }
  }

  toggleQuality() {
    if (this.qualityMode === 'auto') this.qualityMode = 'high';
    else if (this.qualityMode === 'high') this.qualityMode = 'eco';
    else this.qualityMode = 'auto';
    this._refreshViewportSize();
  }

  setShadowStyle(style) {
    this.shadowStyle = style === 'shadow' ? 'shadow' : '3d';
    sound.setAmbienceActive(this.gameState !== 'loading', this.shadowStyle === 'shadow');
  }

  toggleShadowStyle() {
    this.setShadowStyle(this.shadowStyle === '3d' ? 'shadow' : '3d');
    return this.shadowStyle;
  }

  _bindEvents() {
    window.addEventListener('resize', () => this._refreshViewportSize());

    this.net.on('state', (msg) => {
      if (this.mode !== 'wifi' || this.gameState !== 'fighting') return;
      const peer = this.fighters[msg.fromSlot - 1];
      if (!peer) return;
      peer.remoteTargetX = Number(msg.x ?? peer.x);
      peer.remoteTargetY = Number(msg.y ?? peer.y);
      peer.vx = Number(msg.vx ?? 0);
      peer.vy = Number(msg.vy ?? 0);
      peer.facing = msg.facing >= 0 ? 1 : -1;
      peer.aimX = Number(msg.aimX ?? peer.facing);
      peer.aimY = Number(msg.aimY ?? 0);
      peer.prone = Boolean(msg.prone);
      peer.spinJump = Boolean(msg.spinJump);
      peer.onGround = Boolean(msg.onGround);
      peer.weapon = msg.weapon || peer.weapon;
      peer.rapidFire = Boolean(msg.rapidFire);
      peer.shielded = Boolean(msg.shielded);
      peer.alive = msg.alive !== false;
      peer.lives = Number(msg.lives ?? peer.lives);
      peer.hp = Number(msg.hp ?? peer.hp);
      peer.superMeter = Number(msg.superMeter ?? peer.superMeter);
    });

    this.net.on('shoot_event', (msg) => {
      if (this.mode !== 'wifi' || this.gameState !== 'fighting') return;
      const f = this.fighters[(msg.fromSlot || 2) - 1];
      if (!f) return;
      this._spawnWeaponVolley(f, msg.weapon || f.weapon, msg.aimX, msg.aimY, msg.x, msg.y, true);
    });

    this.net.on('special_event', (msg) => {
      if (this.mode !== 'wifi' || this.gameState !== 'fighting') return;
      const f = this.fighters[(msg.fromSlot || 2) - 1];
      if (f) this._triggerOverdrive(f, true);
    });

    this.net.on('hit_attempt', (msg) => {
      if (this.mode !== 'wifi' || this.gameState !== 'fighting' || this.gameMode !== 'duel') return;
      const me = this.fighters[this.mySlot - 1];
      const att = this.fighters[(msg.fromSlot || 1) - 1];
      if (!me || !att || this.roundPhase !== 'fight' || !me.alive) return;
      if (me.invuln > 0 || me.shielded) return;
      if (this.seenHitSeqs.has(msg.seq)) return;
      this.seenHitSeqs.add(msg.seq);

      const dmg = clamp(Number(msg.dmg || 20), 6, 95);
      me.hp = Math.max(0, me.hp - dmg);
      me.invuln = 0.25;
      me.superMeter = Math.min(100, me.superMeter + 12);
      this.shakeAmt = Math.min(14, this.shakeAmt + 6);
      this._spawnExplosion(me.x, me.y - 24, 24, true);
      sound.playPunchHit(me.charId, 0, `p${me.slot}`);

      this.net.send({
        type: 'damage_ack',
        seq: msg.seq,
        victimHp: me.hp,
        victimSuper: me.superMeter,
      });

      if (this.mySlot === 1 && me.hp <= 0) {
        this._resolveDuelRound(att.slot, 'ELIMINATED!');
      }
    });

    this.net.on('damage_ack', (msg) => {
      if (this.mode !== 'wifi' || this.gameState !== 'fighting' || this.gameMode !== 'duel') return;
      const otherSlot = this.mySlot === 1 ? 2 : 1;
      const peer = this.fighters[otherSlot - 1];
      if (!peer) return;
      peer.hp = Math.max(0, Number(msg.victimHp ?? peer.hp));
      peer.superMeter = Number(msg.victimSuper ?? peer.superMeter);
      if (this.mySlot === 1 && peer.hp <= 0 && this.roundPhase === 'fight') {
        this._resolveDuelRound(this.mySlot, 'ELIMINATED!');
      }
    });

    this.net.on('enemy_hit', (msg) => {
      if (this.mySlot !== 1) return;
      this._damageCampaignTarget(msg.targetKind, msg.targetId, Number(msg.dmg || 22), Number(msg.podIdx ?? -1), msg.x, msg.y, 2);
    });

    this.net.on('pickup_spawn', (msg) => {
      if (this.mySlot === 1) return;
      this._spawnPickup(msg.x, msg.y, msg.badge, msg.id);
    });

    this.net.on('pickup_take', (msg) => {
      const idx = this.pickups.findIndex((p) => p.id === msg.id);
      if (idx >= 0) this.pickups.splice(idx, 1);
    });

    this.net.on('coop_sync', (msg) => {
      if (this.mySlot === 1 || this.gameMode !== 'campaign' || this.gameState !== 'fighting') return;
      this.score = Number(msg.score ?? this.score);
      this.bossLocked = Boolean(msg.bossLocked);
      if (Array.isArray(msg.bridges)) {
        let bi = 0;
        for (const p of this.structures.platforms) {
          if (p.kind !== 'bridge') continue;
          if (msg.bridges[bi] && !p.destroyed) {
            p.destroyed = true;
            this._spawnExplosion(p.x + p.w * 0.5, p.y + 8, 36);
          }
          bi++;
        }
      }
      if (msg.boss && this.boss) {
        this.boss.hp = msg.boss.hp;
        this.boss.alive = msg.boss.alive;
        this.boss.shieldOpen = msg.boss.shieldOpen;
        if (Array.isArray(msg.boss.pods)) {
          msg.boss.pods.forEach((ph, i) => {
            if (this.boss.pods[i]) this.boss.pods[i].hp = ph;
          });
        }
      }
      if (Array.isArray(msg.enemies)) {
        const remoteMap = new Map(msg.enemies.map((e) => [e.id, e]));
        // Remove destroyed
        this.enemies = this.enemies.filter((e) => remoteMap.has(e.id));
        const localMap = new Map(this.enemies.map((e) => [e.id, e]));
        for (const re of msg.enemies) {
          let le = localMap.get(re.id);
          if (!le) {
            le = {
              id: re.id,
              kind: re.kind,
              x: re.x,
              y: re.y,
              renderX: re.x,
              renderY: re.y,
              vx: re.vx || 0,
              vy: re.vy || 0,
              hp: re.hp,
              facing: re.facing || -1,
              aimAngle: re.aimAngle || 0,
              dropBadge: re.dropBadge || null,
              flashTimer: 0,
              onGround: true,
              fireCooldown: 1,
            };
            this.enemies.push(le);
          } else {
            le.x += (re.x - le.x) * 0.45;
            le.y += (re.y - le.y) * 0.45;
            le.hp = re.hp;
            le.facing = re.facing ?? le.facing;
            le.aimAngle = re.aimAngle ?? le.aimAngle;
          }
        }
      }
    });

    this.net.on('round_sync', (msg) => {
      if (this.mySlot === 1 || this.mode !== 'wifi') return;
      if (typeof msg.round === 'number') this.round = msg.round;
      if (typeof msg.p1Wins === 'number') this.p1Wins = msg.p1Wins;
      if (typeof msg.p2Wins === 'number') this.p2Wins = msg.p2Wins;
      if (typeof msg.roundTimer === 'number') this.roundTimer = msg.roundTimer;
      if (msg.phase === 'round_begin') {
        this._beginDuelRound(this.round);
      } else if (msg.phase === 'fight') {
        this.roundPhase = 'fight';
        this.showBanner('FIGHT!', 0.7);
        sound.playFightGo();
      } else if (msg.phase === 'round_over') {
        this.roundPhase = 'round_over';
        this.showBanner(msg.banner || 'ELIMINATED!', 1.8);
      } else if (msg.phase === 'match_over') {
        this._finishMatch(msg.winnerSlot, msg.summary);
      }
    });

    this.net.on('peer_left', () => {
      if (this.mode === 'wifi' && (this.gameState === 'fighting' || this.gameState === 'paused')) {
        this.showToast('Teammate / Opponent disconnected.', 2.6);
        this.backToMenu();
      }
    });
  }

  // -------------------------------------------------------------------------
  // Loading (Fast 2D Assets — Instant Ready for Interactive Video Intro)
  // -------------------------------------------------------------------------
  async loadAssets() {
    const setProg = (pct, msg) => {
      if (this.ui.loadingBar) this.ui.loadingBar.style.width = `${pct}%`;
      if (this.ui.loadingText) this.ui.loadingText.textContent = msg;
      if (this.ui.btnEnterLobby && pct < 100) {
        this.ui.btnEnterLobby.textContent = `Arming Contra Arsenal… ${pct}%`;
      }
    };

    setProg(35, 'Loading Contra 2D Hero Sprites & DATM Warzone…');
    sound.loadManifest('./assets/sfx_manifest.json');
    await new Promise((r) => setTimeout(r, 90));

    setProg(75, 'Initializing 60 Hz Physics & Weapon Pools…');
    this.setupMatchFighters('naruto', 'itachi', false);
    this.gameState = 'menu';
    sound.setAmbienceActive(true, this.shadowStyle === 'shadow');
    setProg(100, '2D Contra Arena Ready — Watch Intro or Enter Warzone!');

    this._animate(performance.now());
    if (typeof this.ui.onReady === 'function') {
      this.ui.onReady();
    } else {
      this.ui.loadingScreen.classList.add('hidden');
      this.ui.menuScreen.classList.remove('hidden');
    }
  }

  // -------------------------------------------------------------------------
  // Level Builders (Campaign Side-Scroller vs 1v1 Duel Arena)
  // -------------------------------------------------------------------------
  _buildCampaignWorld() {
    this.worldWidth = 6250;
    const plats = [];
    const props = [];
    const landmarks = [
      { kind: 'datm_gate', x: 1940, y: GROUND_Y, w: 320 },
      { kind: 'fortress_wall', x: 5680, y: GROUND_Y, w: 560 },
    ];

    // Sector 1: Jungle Perimeter Road (with water pit gap before bridge)
    plats.push({ x: -80, y: GROUND_Y, w: 1080, h: 90, kind: 'grass' });
    plats.push({ x: 240, y: 365, w: 220, h: 14, kind: 'oneway' });
    plats.push({ x: 520, y: 275, w: 190, h: 14, kind: 'oneway' });
    plats.push({ x: 760, y: 360, w: 210, h: 14, kind: 'oneway' });

    // Sector 1b: Exploding River Bridge (x = 1000..1450) — planks detonate sequentially
    for (let i = 0; i < 6; i++) {
      plats.push({ x: 1000 + i * 75, y: GROUND_Y, w: 73, h: 18, kind: 'bridge', fuse: 0, destroyed: false });
    }

    // Sector 2: DATM Checkered Courtyard & Gatehouse (x = 1450..3150)
    plats.push({ x: 1450, y: GROUND_Y, w: 360, h: 90, kind: 'wood' });
    plats.push({ x: 1810, y: GROUND_Y, w: 620, h: 90, kind: 'checker' });
    plats.push({ x: 2430, y: GROUND_Y, w: 340, h: 90, kind: 'wood' });
    plats.push({ x: 2770, y: GROUND_Y, w: 380, h: 90, kind: 'grass' });

    plats.push({ x: 1580, y: 365, w: 210, h: 14, kind: 'oneway' });
    plats.push({ x: 1965, y: 335, w: 270, h: 14, kind: 'oneway' });
    plats.push({ x: 2340, y: 365, w: 200, h: 14, kind: 'oneway' });
    plats.push({ x: 2660, y: 275, w: 210, h: 14, kind: 'oneway' });

    props.push({ id: 1, kind: 'cone', x: 1785, y: GROUND_Y, broken: false });
    props.push({ id: 2, kind: 'crate', x: 2185, y: GROUND_Y, hp: 35, broken: false });
    props.push({ id: 3, kind: 'cone', x: 2445, y: GROUND_Y, broken: false });

    // Sector 3: Gap Chasm Catwalks -> Fortress Runway (x = 3150..5150)
    plats.push({ x: 3230, y: 395, w: 180, h: 14, kind: 'oneway' });
    plats.push({ x: 3470, y: 325, w: 210, h: 14, kind: 'oneway' });
    plats.push({ x: 3730, y: 405, w: 220, h: 14, kind: 'oneway' });
    plats.push({ x: 3990, y: GROUND_Y, w: 1180, h: 90, kind: 'checker' });
    plats.push({ x: 4160, y: 360, w: 240, h: 14, kind: 'oneway' });
    plats.push({ x: 4470, y: 275, w: 220, h: 14, kind: 'oneway' });
    plats.push({ x: 4770, y: 360, w: 230, h: 14, kind: 'oneway' });
    props.push({ id: 4, kind: 'crate', x: 4320, y: GROUND_Y, hp: 35, broken: false });

    // Sector 4: Cyber Core Boss Arena (x = 5170..6300)
    plats.push({ x: 5170, y: GROUND_Y, w: 1130, h: 90, kind: 'checker' });
    plats.push({ x: 5280, y: 372, w: 190, h: 14, kind: 'oneway' });
    plats.push({ x: 5520, y: 295, w: 180, h: 14, kind: 'oneway' });
    plats.push({ x: 5470, y: 395, w: 160, h: 14, kind: 'oneway' });

    this.structures = { landmarks, platforms: plats, props };
    this._spawnCampaignEntities();
  }

  _spawnCampaignEntities() {
    this.enemies = [];
    this.pickups = [];
    this.nextEntityId = 1;

    const addE = (kind, x, y, hp, dropBadge = null) => {
      this.enemies.push({
        id: this.nextEntityId++,
        kind,
        x,
        y,
        renderX: x,
        renderY: y,
        vx: kind === 'runner' ? -125 : 0,
        vy: 0,
        hp,
        facing: -1,
        aimAngle: Math.PI,
        aimLocalAngle: 0,
        dropBadge,
        flashTimer: 0,
        onGround: true,
        fireCooldown: 0.7 + (this.nextEntityId % 5) * 0.25,
        spawned: true,
      });
    };

    // Wave placements along scrolling stage
    addE('runner', 540, GROUND_Y, 22);
    addE('sniper', 615, 275, 26);
    addE('drone', 680, 145, 20, 'S');
    addE('runner', 890, GROUND_Y, 22);

    // Gate & Bridge defenders
    addE('turret', 1580, 365, 55);
    addE('runner', 1710, GROUND_Y, 24);
    addE('sniper', 2100, 335, 28);
    addE('drone', 1980, 130, 22, 'M');
    addE('heavy', 2280, GROUND_Y, 72, 'B');
    addE('turret', 2520, GROUND_Y, 60);
    addE('sniper', 2760, 275, 30);
    addE('drone', 2900, 140, 22, 'L');

    // Chasm & Fortress Runway
    addE('runner', 3310, 395, 24);
    addE('sniper', 3560, 325, 30);
    addE('drone', 3760, 135, 24, 'F');
    addE('heavy', 4180, GROUND_Y, 80);
    addE('turret', 4320, 360, 65);
    addE('sniper', 4580, 275, 32);
    addE('runner', 4740, GROUND_Y, 26);
    addE('drone', 4880, 140, 24, 'S');
    addE('heavy', 5030, GROUND_Y, 85, 'R');

    // Boss: MECHA-DATM CORE at Sector 4
    this.boss = {
      x: 5830,
      y: GROUND_Y,
      hp: 960,
      maxHp: 960,
      alive: true,
      flashTimer: 0,
      shieldOpen: true,
      phaseTimer: 0,
      coreFireCooldown: 1.6,
      pods: [
        { ox: -48, oy: -182, hp: 190, maxHp: 190, flash: 0, angle: Math.PI, cd: 1.1 },
        { ox: 48, oy: -182, hp: 190, maxHp: 190, flash: 0, angle: Math.PI, cd: 1.7 },
      ],
    };
    this.bossLocked = false;
  }

  _buildDuelWorld() {
    this.worldWidth = 1280;
    this.boss = null;
    this.bossLocked = false;
    this.enemies = [];
    this.pickups = [];

    const landmarks = [
      { kind: 'datm_gate', x: 480, y: GROUND_Y, w: 320 },
    ];
    const plats = [
      { x: 0, y: GROUND_Y, w: 230, h: 90, kind: 'grass' },
      { x: 230, y: GROUND_Y, w: 150, h: 90, kind: 'wood' },
      { x: 380, y: GROUND_Y, w: 520, h: 90, kind: 'checker' },
      { x: 900, y: GROUND_Y, w: 150, h: 90, kind: 'wood' },
      { x: 1050, y: GROUND_Y, w: 230, h: 90, kind: 'grass' },

      // Tiered Contra Duel Catwalks (drop-through one-way!)
      { x: 210, y: 376, w: 230, h: 14, kind: 'oneway' },
      { x: 840, y: 376, w: 230, h: 14, kind: 'oneway' },
      { x: 500, y: 292, w: 280, h: 14, kind: 'oneway' },
    ];
    const props = [
      { id: 1, kind: 'cone', x: 195, y: GROUND_Y, broken: false },
      { id: 2, kind: 'crate', x: 640, y: GROUND_Y, hp: 35, broken: false },
      { id: 3, kind: 'cone', x: 1085, y: GROUND_Y, broken: false },
    ];
    this.structures = { landmarks, platforms: plats, props };
  }

  _makeFighter(slot, charId, isCoop = false) {
    const cfg = HEROES[charId] || HEROES.naruto;
    const spawnX = isCoop ? (slot === 1 ? 140 : 210) : (slot === 1 ? 260 : 1020);
    const maxHp = isCoop ? 3 : BASE_MAX_HP + cfg.hpBonus;
    return {
      slot,
      charId,
      cfg,
      x: spawnX,
      y: GROUND_Y,
      prevX: spawnX,
      prevY: GROUND_Y,
      renderX: spawnX,
      renderY: GROUND_Y,
      remoteTargetX: spawnX,
      remoteTargetY: GROUND_Y,
      vx: 0,
      vy: 0,
      facing: isCoop ? 1 : (slot === 1 ? 1 : -1),
      aimX: isCoop ? 1 : (slot === 1 ? 1 : -1),
      aimY: 0,
      onGround: true,
      coyoteTimer: 0.1,
      dropThroughTimer: 0,
      prone: false,
      spinJump: false,
      weapon: 'N',
      rapidFire: false,
      shielded: false,
      shieldTimer: 0,
      fireCooldown: 0,
      muzzleFlash: 0,
      overdriveTimer: 0,
      invuln: 0,
      respawnTimer: 0,
      alive: true,
      lives: 5 + cfg.extraLives,
      hp: maxHp,
      maxHp,
      superMeter: 30,
      animPhase: 0,
      dustAcc: 0,
      kills: 0,
    };
  }

  setupMatchFighters(p1CharId, p2CharId, hasP2 = true) {
    const isCoop = this.gameMode === 'campaign';
    this.fighters[0] = this._makeFighter(1, p1CharId, isCoop);
    this.fighters[1] = hasP2 ? this._makeFighter(2, p2CharId || 'itachi', isCoop) : null;
  }

  async startMatch({ mode = 'solo', gameMode = 'campaign', p1Char = 'naruto', p2Char = 'itachi', mySlot = 1, aiDifficulty = 'medium' }) {
    this.mode = (mode === 'wifi' || mode === 'online') ? 'wifi' : 'solo';
    this.gameMode = gameMode === 'duel' ? 'duel' : 'campaign';
    this.aiDifficulty = aiDifficulty;
    this.mySlot = mySlot;

    this.round = 1;
    this.p1Wins = 0;
    this.p2Wins = 0;
    this.score = 0;
    this.capsuleIdx = 0;
    this.shakeAmt = 0;
    this._hudCache = {};
    this.seenHitSeqs.clear();
    this.input.clearEdges();
    this._clearPooledObjects();

    const hasP2 = this.gameMode === 'duel' || this.mode === 'wifi';
    if (this.gameMode === 'campaign') {
      this._buildCampaignWorld();
    } else {
      this._buildDuelWorld();
    }
    this.setupMatchFighters(p1Char, p2Char, hasP2);

    this.camX = 0;
    this.targetCamX = 0;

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

    if (this.gameMode === 'campaign') {
      this.roundPhase = 'fight';
      this.roundTimer = ROUND_SECONDS;
      this.showBanner('DATM WARZONE · GO!', 0.95);
      sound.playRoundStart();
      sound.playFightGo();
    } else {
      this._beginDuelRound(1);
    }

    this._syncHudNames();
    this._updateHud();
  }

  _clearPooledObjects() {
    for (const b of this.bullets) b.active = false;
    for (const p of this.particles) p.active = false;
    for (const e of this.explosions) e.active = false;
  }

  _beginDuelRound(r) {
    this.round = r;
    this.roundTimer = ROUND_SECONDS;
    this.roundPhase = 'intro';
    this.phaseTimer = 1.25;
    this._duelDroneTimer = 4.0;
    this.seenHitSeqs.clear();
    this._clearPooledObjects();
    this._buildDuelWorld();

    for (const f of this.fighters) {
      if (!f) continue;
      const sx = f.slot === 1 ? 260 : 1020;
      f.x = sx;
      f.y = GROUND_Y;
      f.prevX = sx;
      f.prevY = GROUND_Y;
      f.renderX = sx;
      f.renderY = GROUND_Y;
      f.vx = 0;
      f.vy = 0;
      f.facing = f.slot === 1 ? 1 : -1;
      f.aimX = f.facing;
      f.aimY = 0;
      f.hp = f.maxHp;
      f.alive = true;
      f.invuln = 0;
      f.weapon = 'N';
      f.rapidFire = false;
      f.shielded = false;
      f.prone = false;
      f.spinJump = false;
    }

    this.showBanner(`ROUND ${r}`, 1.1);
    sound.playRoundStart();
  }

  _syncHudNames() {
    const [f1, f2] = this.fighters;
    if (this.ui.p1Name && f1) {
      const myTag = this.mode === 'wifi' && this.mySlot === 1 ? ' (YOU)' : '';
      this.ui.p1Name.textContent = `P1 · ${f1.cfg.name.toUpperCase()}${myTag}`;
    }
    if (this.ui.p2Name) {
      if (this.gameMode === 'campaign' && !f2) {
        this.ui.p2Name.textContent = 'DATM MISSION · ZONE';
      } else if (f2) {
        const tag = this.gameMode === 'duel' && this.mode === 'solo'
          ? ' (AI)'
          : (this.mode === 'wifi' && this.mySlot === 2 ? ' (YOU)' : '');
        this.ui.p2Name.textContent = `P2 · ${f2.cfg.name.toUpperCase()}${tag}`;
      }
    }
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
    this.input.clearEdges();
    this._lastTs = performance.now();
  }

  backToMenu() {
    if (this.mode === 'wifi') this.net.leaveRoom();
    this.gameState = 'menu';
    this.ui.hud.classList.add('hidden');
    this.ui.pauseScreen.classList.add('hidden');
    this.ui.endScreen.classList.add('hidden');
    this.ui.menuScreen.classList.remove('hidden');
    this.input.clearEdges();
    sound.stopClips(0.08);
    sound.setAmbienceActive(true, this.shadowStyle === 'shadow');
  }

  showBanner(text, sec = 1.1) {
    if (!this.ui.centerBanner) return;
    this.ui.centerBanner.textContent = text;
    this.ui.centerBanner.classList.remove('hidden');
    this.bannerTimer = sec;
  }

  showToast(text, sec = 2.0) {
    if (!this.ui.toastMsg) return;
    this.ui.toastMsg.textContent = text;
    this.ui.toastMsg.classList.remove('hidden');
    this.toastTimer = sec;
  }

  // -------------------------------------------------------------------------
  // Pooled Particles, Explosions & Weapons
  // -------------------------------------------------------------------------
  _spawnParticles(x, y, color, count = 8, speed = 220) {
    let spawned = 0;
    for (let i = 0; i < this.particles.length && spawned < count; i++) {
      const p = this.particles[i];
      if (p.active) continue;
      p.active = true;
      p.x = x;
      p.y = y;
      const a = Math.random() * Math.PI * 2;
      const sp = speed * (0.4 + Math.random() * 0.8);
      p.vx = Math.cos(a) * sp;
      p.vy = Math.sin(a) * sp - 40;
      p.maxLife = 0.28 + Math.random() * 0.24;
      p.life = p.maxLife;
      p.size = 3 + Math.random() * 4;
      p.color = color;
      spawned++;
    }
  }

  _spawnExplosion(x, y, radius = 34, silent = false) {
    for (let i = 0; i < this.explosions.length; i++) {
      const ex = this.explosions[i];
      if (ex.active) continue;
      ex.active = true;
      ex.x = x;
      ex.y = y;
      ex.radius = radius;
      ex.maxLife = 0.36;
      ex.life = ex.maxLife;
      break;
    }
    this._spawnParticles(x, y, '#fbbf24', 10, 260);
    if (!silent) {
      const pan = clamp(((x - this.camX) / this.vw - 0.5) * 2, -1, 1);
      sound.playExplosion(radius / 32, pan, 'exp');
    }
  }

  _allocBullet(props) {
    for (let i = 0; i < this.bullets.length; i++) {
      const b = this.bullets[i];
      if (!b.active) {
        Object.assign(b, props, { active: true, life: props.life || 1.6, age: 0 });
        return b;
      }
    }
    return null;
  }

  _spawnWeaponVolley(f, weaponCode, aimX, aimY, originX = f.x, originY = f.y, fromRemote = false) {
    const w = WEAPONS[weaponCode] || WEAPONS.N;
    const mag = Math.hypot(aimX, aimY) || 1;
    const nx = aimX / mag;
    const ny = aimY / mag;
    const baseAngle = Math.atan2(ny, nx);
    const muzzleDist = f.prone ? 36 : 26;
    const muzzleY = originY - (f.prone ? 11 : 32);
    const mx = originX + Math.cos(baseAngle) * muzzleDist;
    const my = muzzleY + Math.sin(baseAngle) * muzzleDist;

    f.muzzleFlash = 0.08;
    const pal = HERO_PALETTES[f.charId] || HERO_PALETTES.naruto;

    const pan = clamp(((mx - this.camX) / this.vw - 0.5) * 2, -1, 1);
    sound.playGunshot(weaponCode, pan, `p${f.slot}`);

    if (w.count > 1) {
      const mid = (w.count - 1) * 0.5;
      for (let i = 0; i < w.count; i++) {
        const ang = baseAngle + (i - mid) * w.spread;
        this._allocBullet({
          owner: `p${f.slot}`,
          slot: f.slot,
          weapon: weaponCode,
          x: mx,
          y: my,
          vx: Math.cos(ang) * w.speed,
          vy: Math.sin(ang) * w.speed,
          baseVy: Math.sin(ang) * w.speed,
          baseVx: Math.cos(ang) * w.speed,
          dmg: w.dmg,
          pierce: w.pierce,
          spiral: false,
          color: w.color,
          life: 1.1,
        });
      }
    } else {
      const spreadJitter = w.spread > 0 ? (Math.random() - 0.5) * w.spread : 0;
      const ang = baseAngle + spreadJitter;
      this._allocBullet({
        owner: `p${f.slot}`,
        slot: f.slot,
        weapon: weaponCode,
        x: mx,
        y: my,
        vx: Math.cos(ang) * w.speed,
        vy: Math.sin(ang) * w.speed,
        baseVx: Math.cos(ang) * w.speed,
        baseVy: Math.sin(ang) * w.speed,
        dmg: w.dmg,
        pierce: w.pierce,
        spiral: Boolean(w.spiral),
        color: w.color || pal.aura,
        life: 1.35,
      });
    }

    if (!fromRemote && this.mode === 'wifi' && f.slot === this.mySlot) {
      this.net.send({
        type: 'shoot_event',
        weapon: weaponCode,
        aimX: nx,
        aimY: ny,
        x: originX,
        y: originY,
      });
    }
  }

  _triggerOverdrive(f, fromRemote = false) {
    if (!fromRemote) {
      if (f.superMeter < 50 || !f.alive) return;
      f.superMeter -= 50;
      if (this.mode === 'wifi' && f.slot === this.mySlot) {
        this.net.send({ type: 'special_event' });
      }
    }
    f.overdriveTimer = 1.15;
    const pal = HERO_PALETTES[f.charId] || HERO_PALETTES.naruto;
    const my = f.y - 28;
    // Signature 7-orb Contra fan burst
    for (let i = -3; i <= 3; i++) {
      const ang = Math.atan2(f.aimY, f.aimX) + i * 0.14;
      this._allocBullet({
        owner: `p${f.slot}`,
        slot: f.slot,
        weapon: 'OVERDRIVE',
        x: f.x + Math.cos(ang) * 24,
        y: my + Math.sin(ang) * 24,
        vx: Math.cos(ang) * 620,
        vy: Math.sin(ang) * 620,
        dmg: 45,
        pierce: true,
        spiral: false,
        color: pal.aura,
        life: 1.4,
      });
    }
    this.shakeAmt = Math.min(14, this.shakeAmt + 7);
    const pan = clamp(((f.x - this.camX) / this.vw - 0.5) * 2, -1, 1);
    sound.playSpecialCast(f.charId, pan, `p${f.slot}`);
    this.showToast(`${f.cfg.name.toUpperCase()} SHADOW SURGE!`, 1.1);
  }

  _spawnPickup(x, y, badge = null, forceId = null) {
    const pick = badge || CAPSULE_ROTATION[this.capsuleIdx++ % CAPSULE_ROTATION.length];
    const id = forceId ?? this.nextEntityId++;
    this.pickups.push({
      id,
      badge: pick,
      x,
      y: Math.min(y, 180),
      vy: 68,
      onGround: false,
      life: 18,
    });
    return id;
  }

  // -------------------------------------------------------------------------
  // Fixed 60 Hz Physics Step (Players, Enemies, Bullets, Boss, AI)
  // -------------------------------------------------------------------------
  _stepFixed(dt) {
    this.physicsStepsTotal += 1;
    this._simTime += dt;

    if (this.bannerTimer > 0) {
      this.bannerTimer -= dt;
      if (this.bannerTimer <= 0) this.ui.centerBanner.classList.add('hidden');
    }
    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) this.ui.toastMsg.classList.add('hidden');
    }
    if (this.shakeAmt > 0) this.shakeAmt = Math.max(0, this.shakeAmt - dt * 28);

    // 1v1 Duel Round flow
    if (this.gameMode === 'duel') {
      if (this.roundPhase === 'intro') {
        this.phaseTimer -= dt;
        if (this.phaseTimer <= 0) {
          this.roundPhase = 'fight';
          this.showBanner('FIGHT!', 0.75);
          sound.playFightGo();
          if (this.mode === 'wifi' && this.mySlot === 1) {
            this.net.send({ type: 'round_sync', phase: 'fight', round: this.round });
          }
        }
        return;
      }
      if (this.roundPhase === 'round_over') {
        this.phaseTimer -= dt;
        if (this.phaseTimer <= 0) {
          if (this.p1Wins >= ROUNDS_TO_WIN || this.p2Wins >= ROUNDS_TO_WIN) {
            const winSlot = this.p1Wins > this.p2Wins ? 1 : 2;
            this._finishMatch(winSlot, `Score ${this.p1Wins} - ${this.p2Wins} · First to ${ROUNDS_TO_WIN}`);
          } else {
            this._beginDuelRound(this.round + 1);
            if (this.mode === 'wifi' && this.mySlot === 1) {
              this.net.send({ type: 'round_sync', phase: 'round_begin', round: this.round, p1Wins: this.p1Wins, p2Wins: this.p2Wins });
            }
          }
        }
        return;
      }

      if (this.roundPhase === 'fight') {
        const prevSec = Math.ceil(this.roundTimer);
        this.roundTimer = Math.max(0, this.roundTimer - dt);
        const nowSec = Math.ceil(this.roundTimer);
        if (nowSec !== prevSec && this.mode === 'wifi' && this.mySlot === 1) {
          this.net.send({ type: 'round_sync', roundTimer: this.roundTimer });
        }
        if (this.roundTimer <= 0 && (this.mode === 'solo' || this.mySlot === 1)) {
          const [f1, f2] = this.fighters;
          const winner = (f1.hp / f1.maxHp) >= (f2.hp / f2.maxHp) ? 1 : 2;
          this._resolveDuelRound(winner, 'TIME OVER!');
          return;
        }
      }
    }

    // Update Sequential Bridge Fuses (Campaign Sector 1b)
    if (this.gameMode === 'campaign') {
      for (const p of this.structures.platforms) {
        if (p.kind !== 'bridge' || p.destroyed) continue;
        if (p.fuse === 0) {
          const triggered = this.fighters.some((f) => f && f.alive && f.onGround && f.x >= p.x + 8 && f.x <= p.x + p.w + 18 && Math.abs(f.y - p.y) < 10);
          if (triggered) p.fuse = 0.001;
        } else {
          p.fuse += dt;
          if (p.fuse >= 0.52) {
            p.destroyed = true;
            this._spawnExplosion(p.x + p.w * 0.5, p.y + 8, 40);
          }
        }
      }
    }

    // Read Local / AI Inputs & Step Fighters
    const [f1, f2] = this.fighters;
    if (this.mode === 'solo') {
      const p1In = this.input.getInput();
      this._stepFighter(f1, p1In, dt);
      if (f2) {
        const p2In = this._computeDuelAiInput(f2, f1, dt);
        this._stepFighter(f2, p2In, dt);
      }
    } else {
      const localF = this.fighters[this.mySlot - 1];
      const remoteF = this.fighters[this.mySlot === 1 ? 1 : 0];
      if (localF) this._stepFighter(localF, this.input.getInput(), dt);
      if (remoteF) this._stepRemoteFighter(remoteF, dt);

      this._netSendAcc += dt;
      if (localF && this._netSendAcc >= 0.035) {
        this._netSendAcc = 0;
        this.net.send({
          type: 'state',
          x: localF.x,
          y: localF.y,
          vx: localF.vx,
          vy: localF.vy,
          facing: localF.facing,
          aimX: localF.aimX,
          aimY: localF.aimY,
          prone: localF.prone,
          spinJump: localF.spinJump,
          onGround: localF.onGround,
          weapon: localF.weapon,
          rapidFire: localF.rapidFire,
          shielded: localF.shielded,
          alive: localF.alive,
          lives: localF.lives,
          hp: localF.hp,
          superMeter: localF.superMeter,
        });
      }
    }

    // Camera Scroll Tracking (Contra forward push + Boss Arena lock)
    if (this.gameMode === 'campaign') {
      if (this.bossLocked) {
        this.targetCamX = Math.max(0, 5240 - (this.vw - 960) * 0.45);
      } else {
        let leadX = 0;
        for (const f of this.fighters) {
          if (f && f.alive) leadX = Math.max(leadX, f.x);
        }
        const desired = clamp(leadX - this.vw * 0.42, this.camX, this.worldWidth - this.vw);
        this.targetCamX = desired;
        if (leadX > 5220) {
          this.bossLocked = true;
          this.showBanner('WARNING: MECHA-DATM CORE!', 1.8);
          sound.playBossAlert();
        }
      }
      this.camX += (this.targetCamX - this.camX) * Math.min(1, dt * 8);
    } else {
      // Duel centered nicely around 1280 stage
      const midX = f1 && f2 ? (f1.x + f2.x) * 0.5 : 640;
      const maxScroll = Math.max(0, 1280 - this.vw);
      this.camX = clamp(midX - this.vw * 0.5, 0, maxScroll);
    }

    // Periodically fly weapon drones during 1v1 Duel
    if (this.gameMode === 'duel' && (this.mode === 'solo' || this.mySlot === 1)) {
      this._duelDroneTimer -= dt;
      if (this._duelDroneTimer <= 0) {
        this._duelDroneTimer = 9.0;
        if (this.enemies.length < 2) {
          const fromLeft = Math.random() < 0.5;
          const badge = CAPSULE_ROTATION[this.capsuleIdx++ % 4];
          this.enemies.push({
            id: this.nextEntityId++,
            kind: 'drone',
            x: fromLeft ? 40 : 1240,
            y: 120,
            renderX: fromLeft ? 40 : 1240,
            renderY: 120,
            vx: fromLeft ? 150 : -150,
            vy: 0,
            hp: 18,
            facing: fromLeft ? 1 : -1,
            aimAngle: 0,
            dropBadge: badge,
            flashTimer: 0,
            onGround: false,
            fireCooldown: 99,
          });
        }
      }
    }

    // Step Pickups, Enemies, Boss & Bullets
    this._stepPickups(dt);
    this._stepEnemiesAndBoss(dt);
    this._stepBulletsAndEffects(dt);

    // Co-op host authoritative state sync (~15 Hz)
    if (this.gameMode === 'campaign' && this.mode === 'wifi' && this.mySlot === 1) {
      this._coopSyncAcc += dt;
      if (this._coopSyncAcc >= 0.065) {
        this._coopSyncAcc = 0;
        this.net.send({
          type: 'coop_sync',
          score: this.score,
          bossLocked: this.bossLocked,
          bridges: this.structures.platforms.filter((p) => p.kind === 'bridge').map((p) => (p.destroyed ? 1 : 0)),
          boss: this.boss ? {
            hp: this.boss.hp,
            alive: this.boss.alive,
            shieldOpen: this.boss.shieldOpen,
            pods: this.boss.pods.map((p) => p.hp),
          } : null,
          enemies: this.enemies
            .filter((e) => e.x >= this.camX - 180 && e.x <= this.camX + this.vw + 260)
            .map((e) => ({
              id: e.id,
              kind: e.kind,
              x: Math.round(e.x),
              y: Math.round(e.y),
              hp: e.hp,
              facing: e.facing,
              aimAngle: Number((e.aimAngle || 0).toFixed(2)),
              dropBadge: e.dropBadge,
            })),
        });
      }
    }

    this._updateHud();
  }

  _stepFighter(f, inp, dt) {
    if (!f) return;
    f.prevX = f.x;
    f.prevY = f.y;

    if (!f.alive) {
      if (this.gameMode === 'campaign' && f.lives > 0) {
        f.respawnTimer -= dt;
        if (f.respawnTimer <= 0) {
          f.alive = true;
          f.hp = f.maxHp;
          f.invuln = 2.4;
          f.weapon = 'N';
          f.rapidFire = false;
          f.x = clamp(this.camX + 160, 40, this.worldWidth - 100);
          f.y = 140;
          f.vx = 0;
          f.vy = 0;
          f.spinJump = true;
        }
      }
      return;
    }

    if (f.invuln > 0) f.invuln = Math.max(0, f.invuln - dt);
    if (f.muzzleFlash > 0) f.muzzleFlash = Math.max(0, f.muzzleFlash - dt);
    if (f.overdriveTimer > 0) f.overdriveTimer = Math.max(0, f.overdriveTimer - dt);
    if (f.shieldTimer > 0) {
      f.shieldTimer -= dt;
      if (f.shieldTimer <= 0) f.shielded = false;
    }
    if (f.dropThroughTimer > 0) f.dropThroughTimer = Math.max(0, f.dropThroughTimer - dt);
    if (f.fireCooldown > 0) f.fireCooldown = Math.max(0, f.fireCooldown - dt);

    // Super passive recharge
    f.superMeter = Math.min(100, f.superMeter + dt * 3.5);

    const mx = inp.aimLock ? 0 : (Math.abs(inp.moveX) > 0.14 ? inp.moveX : 0);
    if (Math.abs(inp.moveX) > 0.25) f.facing = inp.moveX > 0 ? 1 : -1;

    // 8-Way Contra Aiming
    let ax = Math.abs(inp.moveX) > 0.25 ? Math.sign(inp.moveX) : f.facing;
    let ay = 0;
    if (inp.aimUp) {
      ay = -1;
      if (Math.abs(inp.moveX) < 0.25) ax = 0;
    } else if (inp.crouch && !f.onGround) {
      ay = 1;
      if (Math.abs(inp.moveX) < 0.25) ax = 0;
    }
    if (ax === 0 && ay === 0) ax = f.facing;
    const al = Math.hypot(ax, ay) || 1;
    f.aimX = ax / al;
    f.aimY = ay / al;

    // Prone when holding Down on ground without locking aim up
    f.prone = Boolean(inp.crouch && f.onGround && !inp.aimUp);

    // Horizontal Velocity
    const targetVx = f.prone ? 0 : mx * f.cfg.speed;
    f.vx += (targetVx - f.vx) * Math.min(1, dt * 16);

    // Dash burst
    if (inp.dashDir && f.onGround && !f.prone) {
      f.vx = inp.dashDir * f.cfg.speed * 1.9;
      this._spawnParticles(f.x, f.y - 4, '#cbd5e1', 5, 130);
    }

    // Jump & Drop-Through One-Way Platform
    if (f.onGround) f.coyoteTimer = 0.1;
    else f.coyoteTimer = Math.max(0, f.coyoteTimer - dt);

    if (inp.jump) {
      const standingOnOneway = this.structures.platforms.some((p) => !p.destroyed && p.kind === 'oneway' && Math.abs(f.y - p.y) < 6 && f.x >= p.x && f.x <= p.x + p.w);
      if (inp.crouch && f.onGround && standingOnOneway) {
        f.dropThroughTimer = 0.22;
        f.onGround = false;
        f.vy = 90;
        f.prone = false;
      } else if (f.coyoteTimer > 0) {
        f.vy = f.cfg.jumpVel;
        f.onGround = false;
        f.coyoteTimer = 0;
        f.prone = false;
        f.spinJump = true;
        sound.playJump(0, `p${f.slot}`);
      }
    }

    // Integrate Gravity & Move
    f.vy = Math.min(920, f.vy + GRAVITY * dt);
    const prevY = f.y;
    f.x += f.vx * dt;
    f.y += f.vy * dt;

    // Platform Collision Resolution
    let grounded = false;
    if (f.vy >= 0) {
      for (const p of this.structures.platforms) {
        if (p.destroyed) continue;
        if (p.kind === 'oneway' && f.dropThroughTimer > 0) continue;
        if (f.x + 12 >= p.x && f.x - 12 <= p.x + p.w) {
          if (prevY <= p.y + 8 && f.y >= p.y) {
            if (!f.onGround && f.vy > 220) {
              sound.playLand(0, f.vy / 120, surfaceAtWorldX(f.x), f.charId, `p${f.slot}`);
              this._spawnParticles(f.x, p.y, '#cbd5e1', 5, 110);
            }
            f.y = p.y;
            f.vy = 0;
            f.spinJump = false;
            grounded = true;
            break;
          }
        }
      }
    }
    f.onGround = grounded;

    // Clamp inside Arena or Camera Bounds
    const minX = this.gameMode === 'campaign' ? this.camX + 20 : 28;
    const maxX = this.gameMode === 'campaign'
      ? Math.min(this.worldWidth - 28, this.bossLocked ? this.camX + this.vw - 24 : this.camX + this.vw - 18)
      : 1252;
    f.x = clamp(f.x, minX, maxX);

    // Chasm Fall-Out check
    if (f.y > VIRTUAL_H + 55) {
      if (this.gameMode === 'campaign') {
        this._hurtCampaignFighter(f, 99, true);
      } else {
        f.y = GROUND_Y;
        f.vy = 0;
      }
    }

    // Footsteps & Anim phase
    if (f.onGround && Math.abs(f.vx) > 35) {
      f.animPhase += dt * (Math.abs(f.vx) / 210);
      f.dustAcc += dt;
      if (f.dustAcc > 0.22) {
        f.dustAcc = 0;
        sound.playFootstep(f.charId, 0, true, `p${f.slot}`, surfaceAtWorldX(f.x));
      }
    }

    // Shooting & Shadow Overdrive
    if ((inp.fireHeld || inp.fireEdge) && f.fireCooldown <= 0) {
      const w = WEAPONS[f.weapon] || WEAPONS.N;
      const rapidMult = (f.rapidFire ? 0.72 : 1.0) / f.cfg.rateMult;
      f.fireCooldown = w.cooldown * rapidMult;
      this._spawnWeaponVolley(f, f.weapon, f.aimX, f.aimY, f.x, f.y, false);
    }

    if (inp.special) {
      this._triggerOverdrive(f, false);
    }
  }

  _stepRemoteFighter(f, dt) {
    f.prevX = f.x;
    f.prevY = f.y;
    f.x += (f.remoteTargetX - f.x) * Math.min(1, dt * 18);
    f.y += (f.remoteTargetY - f.y) * Math.min(1, dt * 18);
    if (f.onGround && Math.abs(f.vx) > 35) {
      f.animPhase += dt * (Math.abs(f.vx) / 210);
    }
    if (f.muzzleFlash > 0) f.muzzleFlash = Math.max(0, f.muzzleFlash - dt);
    if (f.overdriveTimer > 0) f.overdriveTimer = Math.max(0, f.overdriveTimer - dt);
    if (f.invuln > 0) f.invuln = Math.max(0, f.invuln - dt);
  }

  _computeDuelAiInput(ai, target, dt) {
    if (!ai || !target || !ai.alive || this.roundPhase !== 'fight') {
      return { moveX: 0, aimUp: false, crouch: false, jump: false, fireHeld: false, special: false };
    }
    this._aiDecisionTimer -= dt;
    const dx = target.x - ai.x;
    const dy = (target.y - 24) - (ai.y - 24);
    const dist = Math.hypot(dx, dy) || 1;
    const pace = this.aiDifficulty === 'hard' ? 1.0 : this.aiDifficulty === 'easy' ? 0.58 : 0.82;

    if (this._aiDecisionTimer <= 0) {
      this._aiDecisionTimer = this.aiDifficulty === 'hard' ? 0.14 : 0.24;
      let moveX = 0;
      let jump = false;
      let crouch = false;

      // Chase nearby weapon pickup!
      const cap = this.pickups[0];
      if (cap && Math.abs(cap.x - ai.x) < 280) {
        moveX = cap.x > ai.x ? 1 : -1;
        if (cap.y < ai.y - 40 && Math.random() < 0.45) jump = true;
      } else {
        const idealDist = ai.weapon === 'S' ? 210 : 340;
        if (Math.abs(dx) > idealDist + 55) moveX = dx > 0 ? 1 : -1;
        else if (Math.abs(dx) < idealDist - 70) moveX = dx > 0 ? -1 : 1;
        else if (Math.random() < 0.35) moveX = Math.random() < 0.5 ? -0.7 : 0.7;

        // Jump over incoming bullets or up onto catwalks
        const threat = this.bullets.some((b) => b.active && b.owner === 'p1' && Math.abs(b.x - ai.x) < 120 && Math.abs(b.y - (ai.y - 24)) < 28);
        if (threat) {
          if (Math.random() < 0.52) jump = true;
          else crouch = true;
        } else if (dy < -75 && Math.random() < 0.4) {
          jump = true;
        }
      }

      // Snap 8-direction aim vector cleanly toward player
      const nx = dx / dist;
      const ny = dy / dist;
      this._aiIntent = {
        moveX: moveX * pace,
        jump,
        crouch,
        aimUp: ny < -0.35,
        shoot: Math.random() < (this.aiDifficulty === 'easy' ? 0.55 : 0.88),
        special: ai.superMeter >= 55 && Math.abs(dx) < 420 && Math.random() < (this.aiDifficulty === 'hard' ? 0.32 : 0.14),
      };
    }

    return {
      moveX: this._aiIntent.moveX,
      aimUp: this._aiIntent.aimUp,
      crouch: this._aiIntent.crouch,
      aimLock: false,
      jump: this._aiIntent.jump && Math.random() < 0.45,
      fireHeld: this._aiIntent.shoot,
      fireEdge: false,
      special: this._aiIntent.special,
    };
  }

  _stepPickups(dt) {
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const p = this.pickups[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.pickups.splice(i, 1);
        continue;
      }

      if (!p.onGround) {
        const prevY = p.y;
        p.vy = Math.min(340, p.vy + 290 * dt);
        p.y += p.vy * dt;
        for (const pl of this.structures.platforms) {
          if (pl.destroyed) continue;
          if (p.x >= pl.x && p.x <= pl.x + pl.w && prevY <= pl.y + 8 && p.y >= pl.y) {
            p.y = pl.y;
            p.vy = 0;
            p.onGround = true;
            break;
          }
        }
      }

      // Check hero collection
      for (const f of this.fighters) {
        if (!f || !f.alive) continue;
        if (Math.abs(f.x - p.x) < 28 && Math.abs((f.y - 20) - (p.y - 16)) < 32) {
          this._applyPickup(f, p);
          this.pickups.splice(i, 1);
          break;
        }
      }
    }
  }

  _applyPickup(f, p) {
    const b = p.badge;
    if (b === 'R') {
      f.rapidFire = true;
      this.showToast(`${f.cfg.name}: RAPID FIRE!`, 1.4);
    } else if (b === 'B') {
      f.shielded = true;
      f.shieldTimer = 9.0;
      this.showToast(`${f.cfg.name}: BARRIER SHIELD!`, 1.4);
    } else if (WEAPONS[b]) {
      f.weapon = b;
      this.showToast(`${f.cfg.name}: ${(WEAPON_META[b] || WEAPON_META.N).name}!`, 1.5);
    }
    this.score += 500;
    const pan = clamp(((p.x - this.camX) / this.vw - 0.5) * 2, -1, 1);
    sound.playPickup(b, pan);
    if (this.mode === 'wifi') {
      this.net.send({ type: 'pickup_take', id: p.id });
    }
  }

  _stepEnemiesAndBoss(dt) {
    const living = this.fighters.filter((f) => f && f.alive);
    const isAuth = this.mode === 'solo' || this.mySlot === 1;

    // Campaign wave reinforcement near camera edge
    if (isAuth && this.gameMode === 'campaign' && !this.bossLocked && this.camX > 180) {
      if (this.physicsStepsTotal % 165 === 0 && this.enemies.length < 11) {
        const sx = clamp(this.camX + this.vw + 35, 320, 5080);
        this.enemies.push({
          id: this.nextEntityId++,
          kind: 'runner',
          x: sx,
          y: GROUND_Y,
          renderX: sx,
          renderY: GROUND_Y,
          vx: -130,
          vy: 0,
          hp: 22,
          facing: -1,
          aimAngle: Math.PI,
          flashTimer: 0,
          onGround: true,
          fireCooldown: 1.2,
        });
      }
    }

    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      if (e.flashTimer > 0) e.flashTimer = Math.max(0, e.flashTimer - dt);

      // Find nearest living hero
      let target = living[0] || this.fighters[0];
      let bestD = Infinity;
      for (const f of living) {
        const d = Math.hypot(f.x - e.x, f.y - e.y);
        if (d < bestD) {
          bestD = d;
          target = f;
        }
      }

      const activeOnScreen = e.x >= this.camX - 160 && e.x <= this.camX + this.vw + 220;

      if (e.kind === 'drone') {
        e.x += (e.vx || 130) * dt;
        e.y += Math.sin(this._simTime * 5 + e.id) * 45 * dt;
        if (this.gameMode === 'duel' && (e.x < -60 || e.x > 1340)) {
          this.enemies.splice(i, 1);
          continue;
        }
      } else if (activeOnScreen && isAuth) {
        const dx = target ? target.x - e.x : -100;
        const dy = target ? (target.y - 22) - (e.y - 24) : 0;
        e.facing = dx >= 0 ? 1 : -1;
        e.aimAngle = Math.atan2(dy, dx);
        e.aimLocalAngle = Math.atan2(dy, Math.abs(dx));

        if (e.kind === 'runner') {
          e.vx = dx > 40 ? 115 : dx < -40 ? -115 : 0;
          e.vy = Math.min(820, (e.vy || 0) + GRAVITY * dt);
          const prevY = e.y;
          e.x += e.vx * dt;
          e.y += e.vy * dt;
          e.onGround = false;
          for (const pl of this.structures.platforms) {
            if (pl.destroyed) continue;
            if (e.x >= pl.x && e.x <= pl.x + pl.w && prevY <= pl.y + 8 && e.y >= pl.y) {
              e.y = pl.y;
              e.vy = 0;
              e.onGround = true;
              break;
            }
          }
          if (e.y > VIRTUAL_H + 50) {
            this.enemies.splice(i, 1);
            continue;
          }
        }

        // Enemy fire
        e.fireCooldown -= dt;
        if (e.fireCooldown <= 0 && target && Math.abs(dx) < this.vw * 0.65) {
          e.fireCooldown = e.kind === 'turret' ? 1.55 : e.kind === 'heavy' ? 1.35 : 2.1;
          const sp = e.kind === 'turret' ? 280 : 250;
          this._allocBullet({
            owner: 'enemy',
            weapon: 'ENEMY',
            x: e.x + Math.cos(e.aimAngle) * 18,
            y: e.y - (e.kind === 'turret' ? 18 : 28) + Math.sin(e.aimAngle) * 18,
            vx: Math.cos(e.aimAngle) * sp,
            vy: Math.sin(e.aimAngle) * sp,
            dmg: 1,
            color: '#ef4444',
            life: 2.8,
          });
        }

        // Body collision hurt hero in Campaign
        if (this.gameMode === 'campaign' && target && target.invuln <= 0 && !target.shielded) {
          if (Math.abs(target.x - e.x) < 22 && Math.abs((target.y - 20) - (e.y - 20)) < 30) {
            this._hurtCampaignFighter(target, 1, false);
          }
        }
      }

      if (this.gameMode === 'campaign' && e.x < this.camX - 240) {
        this.enemies.splice(i, 1);
      }
    }

    // Step Mecha-DATM Boss (Sector 4)
    if (this.boss && this.boss.alive && this.bossLocked) {
      const b = this.boss;
      if (b.flashTimer > 0) b.flashTimer = Math.max(0, b.flashTimer - dt);
      b.phaseTimer += dt;
      // Core opens and closes armor shield in a clear rhythm
      b.shieldOpen = (b.phaseTimer % 6.2) < 4.0;

      if (isAuth) {
        const target = living[0] || this.fighters[0];
        for (const pod of b.pods) {
          if (pod.flash > 0) pod.flash = Math.max(0, pod.flash - dt);
          if (pod.hp <= 0) continue;
          const px = b.x + pod.ox;
          const py = b.y + pod.oy;
          pod.angle = target ? Math.atan2((target.y - 24) - py, target.x - px) : Math.PI;
          pod.cd -= dt;
          if (pod.cd <= 0 && target) {
            pod.cd = 1.65;
            this._allocBullet({
              owner: 'enemy',
              weapon: 'ENEMY',
              x: px + Math.cos(pod.angle) * 24,
              y: py + Math.sin(pod.angle) * 24,
              vx: Math.cos(pod.angle) * 290,
              vy: Math.sin(pod.angle) * 290,
              dmg: 1,
              life: 3.2,
            });
          }
        }

        // Core Spread Barrage
        b.coreFireCooldown -= dt;
        if (b.coreFireCooldown <= 0 && b.shieldOpen) {
          b.coreFireCooldown = b.hp < b.maxHp * 0.45 ? 1.55 : 2.15;
          const cx = b.x;
          const cy = b.y - 108;
          for (let k = -2; k <= 2; k++) {
            const ang = Math.PI + k * 0.22;
            this._allocBullet({
              owner: 'enemy',
              weapon: 'ENEMY',
              x: cx - 22,
              y: cy,
              vx: Math.cos(ang) * 270,
              vy: Math.sin(ang) * 270,
              dmg: 1,
              life: 3.2,
            });
          }
        }
      }
    }
  }

  _stepBulletsAndEffects(dt) {
    const isAuth = this.mode === 'solo' || this.mySlot === 1;

    for (let i = 0; i < this.bullets.length; i++) {
      const b = this.bullets[i];
      if (!b.active) continue;
      b.age += dt;
      b.life -= dt;
      if (b.life <= 0 || b.x < this.camX - 120 || b.x > this.camX + this.vw + 140 || b.y < -60 || b.y > VIRTUAL_H + 60) {
        b.active = false;
        continue;
      }

      if (b.spiral) {
        const wave = Math.sin(b.age * 28) * 145;
        const px = -b.baseVy / 520;
        const py = b.baseVx / 520;
        b.x += (b.vx + px * wave) * dt;
        b.y += (b.vy + py * wave) * dt;
      } else {
        b.x += b.vx * dt;
        b.y += b.vy * dt;
      }

      // Enemy bullets hitting players
      if (b.owner === 'enemy') {
        for (const f of this.fighters) {
          if (!f || !f.alive || f.invuln > 0) continue;
          const topY = f.prone ? f.y - 20 : f.y - 50;
          if (Math.abs(b.x - f.x) < 16 && b.y >= topY && b.y <= f.y) {
            b.active = false;
            if (!f.shielded) {
              if (this.gameMode === 'campaign') this._hurtCampaignFighter(f, 1, false);
              else this._hurtDuelFighter(f, 18);
            } else {
              sound.playHitArmor(0, `p${f.slot}`);
              this._spawnParticles(b.x, b.y, '#c084fc', 6, 160);
            }
            break;
          }
        }
        continue;
      }

      // Player bullet hitting Props
      for (const pr of this.structures.props) {
        if (pr.broken) continue;
        if (Math.abs(b.x - pr.x) < 20 && b.y >= pr.y - 34 && b.y <= pr.y) {
          pr.broken = true;
          this._spawnExplosion(pr.x, pr.y - 16, 28);
          this.score += 150;
          if (isAuth && pr.kind === 'crate') {
            const id = this._spawnPickup(pr.x, pr.y - 34);
            if (this.mode === 'wifi') {
              const spawned = this.pickups.find((pk) => pk.id === id);
              this.net.send({ type: 'pickup_spawn', id, x: pr.x, y: pr.y - 34, badge: spawned?.badge || 'S' });
            }
          }
          if (!b.pierce) {
            b.active = false;
            break;
          }
        }
      }
      if (!b.active) continue;

      // Player bullet hitting Enemies
      let hitSomething = false;
      for (let ei = this.enemies.length - 1; ei >= 0; ei--) {
        const e = this.enemies[ei];
        const hitW = e.kind === 'turret' ? 24 : 20;
        const top = e.kind === 'turret' ? e.y - 38 : e.kind === 'drone' ? e.y - 28 : e.y - 48;
        if (Math.abs(b.x - e.x) <= hitW && b.y >= top && b.y <= e.y + 4) {
          hitSomething = true;
          if (isAuth || this.mySlot === 1) {
            this._damageCampaignTarget('enemy', e.id, b.dmg, -1, b.x, b.y, b.slot);
          } else {
            this.net.send({ type: 'enemy_hit', targetKind: 'enemy', targetId: e.id, dmg: b.dmg, x: b.x, y: b.y });
            e.flashTimer = 0.08;
            this._spawnParticles(b.x, b.y, '#fef08a', 5, 160);
          }
          if (!b.pierce) {
            b.active = false;
            break;
          }
        }
      }
      if (hitSomething && !b.active) continue;

      // Player bullet hitting Mecha-DATM Boss
      if (this.boss && this.boss.alive && this.bossLocked) {
        const boss = this.boss;
        for (let pi = 0; pi < boss.pods.length; pi++) {
          const pod = boss.pods[pi];
          if (pod.hp <= 0) continue;
          const px = boss.x + pod.ox;
          const py = boss.y + pod.oy;
          if (Math.abs(b.x - px) < 22 && Math.abs(b.y - py) < 18) {
            if (isAuth) this._damageCampaignTarget('pod', 0, b.dmg, pi, b.x, b.y, b.slot);
            else this.net.send({ type: 'enemy_hit', targetKind: 'pod', targetId: 0, podIdx: pi, dmg: b.dmg, x: b.x, y: b.y });
            if (!b.pierce) b.active = false;
            break;
          }
        }
        if (b.active && Math.abs(b.x - boss.x) < 34 && Math.abs(b.y - (boss.y - 108)) < 34) {
          if (boss.shieldOpen) {
            if (isAuth) this._damageCampaignTarget('boss', 0, b.dmg, -1, b.x, b.y, b.slot);
            else this.net.send({ type: 'enemy_hit', targetKind: 'boss', targetId: 0, dmg: b.dmg, x: b.x, y: b.y });
          } else {
            sound.playHitArmor(0.7, 'boss');
            this._spawnParticles(b.x, b.y, '#94a3b8', 5, 160);
          }
          if (!b.pierce) b.active = false;
        }
      }
      if (!b.active) continue;

      // 1v1 Duel PvP Hit Detection (attacker client predicts visually, victim confirms health or AI takes direct hit)
      if (this.gameMode === 'duel' && this.roundPhase === 'fight') {
        const victimSlot = b.slot === 1 ? 2 : 1;
        const v = this.fighters[victimSlot - 1];
        if (v && v.alive) {
          const topY = v.prone ? v.y - 20 : v.y - 50;
          if (Math.abs(b.x - v.x) < 16 && b.y >= topY && b.y <= v.y) {
            b.active = false;
            if (this.mode === 'solo') {
              this._hurtDuelFighter(v, b.dmg, b.slot);
            } else if (b.slot === this.mySlot) {
              this.hitSeq += 1;
              this.net.send({ type: 'hit_attempt', seq: this.hitSeq, dmg: b.dmg });
              this._spawnParticles(b.x, b.y, '#fde047', 6, 180);
            }
          }
        }
      }
    }

    // Update particles & explosions
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        continue;
      }
      p.vy += 420 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }

    for (let i = 0; i < this.explosions.length; i++) {
      const ex = this.explosions[i];
      if (!ex.active) continue;
      ex.life -= dt;
      if (ex.life <= 0) ex.active = false;
    }
  }

  _damageCampaignTarget(kind, id, dmg, podIdx, bx, by, attackerSlot = 1) {
    const att = this.fighters[attackerSlot - 1];
    if (att) att.superMeter = Math.min(100, att.superMeter + 4);

    if (kind === 'enemy') {
      const idx = this.enemies.findIndex((e) => e.id === id);
      if (idx < 0) return;
      const e = this.enemies[idx];
      e.hp -= dmg;
      e.flashTimer = 0.08;
      this._spawnParticles(bx, by, '#fde047', 5, 160);
      if (e.hp <= 0) {
        const expSize = e.kind === 'heavy' || e.kind === 'turret' ? 42 : 30;
        this._spawnExplosion(e.x, e.y - 20, expSize);
        this.score += e.kind === 'heavy' ? 450 : e.kind === 'turret' ? 350 : 200;
        if (att) att.kills += 1;
        if (e.dropBadge) {
          const pid = this._spawnPickup(e.x, Math.min(e.y, 175), e.dropBadge);
          if (this.mode === 'wifi') {
            this.net.send({ type: 'pickup_spawn', id: pid, x: e.x, y: Math.min(e.y, 175), badge: e.dropBadge });
          }
        }
        this.enemies.splice(idx, 1);
      } else {
        sound.playHitArmor(clamp(((e.x - this.camX) / this.vw - 0.5) * 2, -1, 1), 'enemy');
      }
      return;
    }

    if (kind === 'pod' && this.boss && this.boss.pods[podIdx]) {
      const pod = this.boss.pods[podIdx];
      pod.hp = Math.max(0, pod.hp - dmg);
      pod.flash = 0.08;
      this._spawnParticles(bx, by, '#fde047', 6, 180);
      if (pod.hp === 0) {
        this._spawnExplosion(this.boss.x + pod.ox, this.boss.y + pod.oy, 48);
        this.score += 1000;
      }
      return;
    }

    if (kind === 'boss' && this.boss && this.boss.alive) {
      this.boss.hp = Math.max(0, this.boss.hp - dmg);
      this.boss.flashTimer = 0.08;
      this._spawnParticles(bx, by, '#38bdf8', 7, 210);
      if (this.boss.hp <= 0) {
        this.boss.alive = false;
        this.score += 5000;
        this.shakeAmt = 18;
        for (let k = 0; k < 7; k++) {
          this._spawnExplosion(
            this.boss.x + (Math.random() - 0.5) * 110,
            this.boss.y - 40 - Math.random() * 190,
            55
          );
        }
        this.showBanner('MECHA-DATM DESTROYED!', 2.2);
        sound.playKO('doom', 0.5, 'boss');
        setTimeout(() => {
          if (this.gameState === 'fighting') {
            this._finishMatch(1, `MISSION CLEAR · SCORE ${this.score.toLocaleString()}`);
          }
        }, 1800);
      }
    }
  }

  _hurtCampaignFighter(f, dmg = 1, instantFall = false) {
    if (!f || !f.alive || (f.invuln > 0 && !instantFall)) return;
    f.hp = instantFall ? 0 : Math.max(0, f.hp - dmg);
    f.invuln = 1.4;
    this.shakeAmt = Math.min(14, this.shakeAmt + 6);
    sound.playPunchHit(f.charId, 0, `p${f.slot}`);
    if (f.hp <= 0) {
      f.lives -= 1;
      f.alive = false;
      f.respawnTimer = 1.5;
      this._spawnExplosion(f.x, Math.min(f.y - 20, GROUND_Y - 16), 36);
      sound.playKO(f.charId, 0, `p${f.slot}`);
      // Check if all campaign heroes lost every life
      const anyoneAliveOrReserves = this.fighters.some((p) => p && (p.alive || p.lives > 0));
      if (!anyoneAliveOrReserves) {
        setTimeout(() => {
          if (this.gameState === 'fighting') {
            this._finishMatch(0, `GAME OVER · SCORE ${this.score.toLocaleString()}`);
          }
        }, 1400);
      }
    }
  }

  _hurtDuelFighter(v, dmg, attackerSlot = 1) {
    if (!v || !v.alive || v.invuln > 0 || v.shielded || this.roundPhase !== 'fight') return;
    v.hp = Math.max(0, v.hp - dmg);
    v.invuln = 0.22;
    v.superMeter = Math.min(100, v.superMeter + 12);
    const att = this.fighters[attackerSlot - 1];
    if (att) att.superMeter = Math.min(100, att.superMeter + 10);

    this.shakeAmt = Math.min(12, this.shakeAmt + 4);
    this._spawnParticles(v.x, v.y - 24, '#fb7185', 8, 200);
    sound.playPunchHit(v.charId, clamp(((v.x - this.camX) / this.vw - 0.5) * 2, -1, 1), `p${v.slot}`);

    if (v.hp <= 0) {
      this._spawnExplosion(v.x, v.y - 24, 42);
      this._resolveDuelRound(attackerSlot, 'ELIMINATED!');
    }
  }

  _resolveDuelRound(winnerSlot, reason = 'ELIMINATED!') {
    if (this.roundPhase !== 'fight') return;
    this.roundPhase = 'round_over';
    this.phaseTimer = 2.0;
    if (winnerSlot === 1) this.p1Wins += 1;
    else this.p2Wins += 1;

    const loser = this.fighters[winnerSlot === 1 ? 1 : 0];
    if (loser) {
      loser.alive = false;
      sound.playKO(loser.charId, 0, `p${loser.slot}`);
    }
    this.showBanner(reason, 1.8);
    if (this.mode === 'wifi' && this.mySlot === 1) {
      this.net.send({
        type: 'round_sync',
        phase: 'round_over',
        banner: reason,
        p1Wins: this.p1Wins,
        p2Wins: this.p2Wins,
      });
    }
    this._updateHud();
  }

  _finishMatch(winnerSlot, summaryText) {
    this.gameState = 'ended';
    this.ui.hud.classList.add('hidden');
    this.ui.endScreen.classList.remove('hidden');

    if (this.gameMode === 'campaign') {
      const won = winnerSlot > 0;
      if (this.ui.endBadge) this.ui.endBadge.textContent = won ? 'MISSION COMPLETE' : 'MISSION FAILED';
      if (this.ui.endTitle) this.ui.endTitle.textContent = won ? 'DATM SECTOR SECURED!' : 'OUT OF LIVES';
      if (won) sound.playVictory(this.fighters[0]?.charId || 'naruto', 0, 'p1');
    } else {
      const winner = this.fighters[(winnerSlot || 1) - 1] || this.fighters[0];
      if (this.ui.endBadge) this.ui.endBadge.textContent = '1V1 GUNFIGHT COMPLETE';
      if (this.ui.endTitle) this.ui.endTitle.textContent = `${winner.cfg.name.toUpperCase()} WINS!`;
      sound.playVictory(winner.charId, 0, `p${winner.slot}`);
    }
    if (this.ui.endSummary) this.ui.endSummary.textContent = summaryText || '';
    if (this.ui.btnPlayAgain) {
      this.ui.btnPlayAgain.disabled = false;
      this.ui.btnPlayAgain.textContent = 'Play Again';
    }
    if (this.mode === 'wifi' && this.mySlot === 1 && this.gameMode === 'duel') {
      this.net.send({
        type: 'round_sync',
        phase: 'match_over',
        winnerSlot,
        summary: summaryText,
        p1Wins: this.p1Wins,
        p2Wins: this.p2Wins,
      });
    }
  }

  // -------------------------------------------------------------------------
  // HUD Rendering (Cached DOM writes — zero layout thrashing)
  // -------------------------------------------------------------------------
  _updateHud() {
    const [f1, f2] = this.fighters;
    if (!f1) return;

    const setTxt = (key, el, txt) => {
      if (el && this._hudCache[key] !== txt) {
        this._hudCache[key] = txt;
        el.textContent = txt;
      }
    };
    const setW = (key, el, pct) => {
      const w = `${clamp(pct, 0, 100).toFixed(1)}%`;
      if (el && this._hudCache[key] !== w) {
        this._hudCache[key] = w;
        el.style.width = w;
      }
    };

    if (this.gameMode === 'campaign') {
      setW('p1hp', this.ui.p1HpFill, (f1.hp / f1.maxHp) * 100);
      setW('p1tr', this.ui.p1HpTrail, (f1.hp / f1.maxHp) * 100);
      setTxt('p1dots', this.ui.p1Dots, `${'★'.repeat(Math.max(0, Math.min(6, f1.lives)))} (${f1.lives})`);
      setW('p1sup', this.ui.p1Super, f1.superMeter);
      setTxt('p1stag', this.ui.p1SuperTag, `[${f1.weapon}] ${Math.floor(f1.superMeter)}%`);

      const bossPct = this.boss ? (this.boss.hp / this.boss.maxHp) * 100 : 100;
      if (f2) {
        setW('p2hp', this.ui.p2HpFill, (f2.hp / f2.maxHp) * 100);
        setW('p2tr', this.ui.p2HpTrail, (f2.hp / f2.maxHp) * 100);
        setTxt('p2dots', this.ui.p2Dots, `★×${f2.lives}`);
        setW('p2sup', this.ui.p2Super, f2.superMeter);
        setTxt('p2stag', this.ui.p2SuperTag, `[${f2.weapon}] ${Math.floor(f2.superMeter)}%`);
      } else {
        setW('p2hp', this.ui.p2HpFill, bossPct);
        setW('p2tr', this.ui.p2HpTrail, bossPct);
        setTxt('p2dots', this.ui.p2Dots, this.bossLocked ? 'BOSS!' : 'WAVE');
        const distPct = Math.min(100, Math.round((f1.x / 5830) * 100));
        setW('p2sup', this.ui.p2Super, distPct);
        setTxt('p2stag', this.ui.p2SuperTag, `DIST ${distPct}%`);
      }
      setTxt('rlabel', this.ui.hudRoundLabel, this.bossLocked ? 'BOSS SECTOR' : 'CONTRA CAMPAIGN');
      setTxt('rtimer', this.ui.hudTimer, String(this.score).padStart(5, '0'));
    } else {
      setW('p1hp', this.ui.p1HpFill, (f1.hp / f1.maxHp) * 100);
      setW('p1tr', this.ui.p1HpTrail, (f1.hp / f1.maxHp) * 100);
      setW('p1sup', this.ui.p1Super, f1.superMeter);
      setTxt('p1stag', this.ui.p1SuperTag, `[${f1.weapon}] ${Math.floor(f1.superMeter)}%`);
      setTxt('p1dots', this.ui.p1Dots, Array.from({ length: ROUNDS_TO_WIN }, (_, i) => (i < this.p1Wins ? '●' : '○')).join(' '));

      if (f2) {
        setW('p2hp', this.ui.p2HpFill, (f2.hp / f2.maxHp) * 100);
        setW('p2tr', this.ui.p2HpTrail, (f2.hp / f2.maxHp) * 100);
        setW('p2sup', this.ui.p2Super, f2.superMeter);
        setTxt('p2stag', this.ui.p2SuperTag, `[${f2.weapon}] ${Math.floor(f2.superMeter)}%`);
        setTxt('p2dots', this.ui.p2Dots, Array.from({ length: ROUNDS_TO_WIN }, (_, i) => (i < this.p2Wins ? '●' : '○')).join(' '));
      }

      const secsLeft = Math.max(0, Math.ceil(this.roundTimer));
      const m = Math.floor(secsLeft / 60);
      const s = String(secsLeft % 60).padStart(2, '0');
      setTxt('rlabel', this.ui.hudRoundLabel, `ROUND ${this.round}`);
      setTxt('rtimer', this.ui.hudTimer, `${m}:${s}`);
    }

    const myF = this.fighters[this.mySlot - 1] || f1;
    if (this.ui.touchSpecial && myF) {
      this.ui.touchSpecial.classList.toggle('ready', myF.superMeter >= 50);
    }
    if (this.mode === 'wifi' && this.ui.hudNetPill && this.net.roomCode) {
      const nText = `ROOM ${this.net.roomCode} · ${this.net.pingMs || '--'}ms`;
      setTxt('netpill', this.ui.hudNetPill, nText);
    }
  }

  // -------------------------------------------------------------------------
  // Render Frame + Sub-Frame Physics Interpolation (60–144+ Hz Smooth)
  // -------------------------------------------------------------------------
  _applyRenderInterpolation(alpha) {
    for (const f of this.fighters) {
      if (!f) continue;
      f.renderX = f.prevX + (f.x - f.prevX) * alpha;
      f.renderY = f.prevY + (f.y - f.prevY) * alpha;
    }
    for (const e of this.enemies) {
      e.renderX = e.x;
      e.renderY = e.y;
    }
  }

  _renderFrame() {
    const ctx = this.ctx;
    const cw = this.canvas.width;
    const ch = this.canvas.height;
    const sx = cw / this.vw;
    const sy = ch / this.vh;
    const retro = this.shadowStyle === 'shadow';

    ctx.save();
    ctx.setTransform(sx, 0, 0, sy, 0, 0);

    // Subtle screen shake
    const shX = this.shakeAmt > 0.2 ? (Math.random() - 0.5) * this.shakeAmt : 0;
    const shY = this.shakeAmt > 0.2 ? (Math.random() - 0.5) * this.shakeAmt : 0;
    ctx.translate(shX, shY);

    drawContraBackdrop(ctx, this.camX, this.vw, this.vh, this._simTime, retro);
    drawWorldStructures(ctx, this.structures, this.camX, this.vw, this.vh, this._simTime, retro);

    if (this.boss) {
      drawBossSprite(ctx, this.boss, this.camX, this._simTime);
    }
    for (const e of this.enemies) {
      drawEnemySprite(ctx, e, this.camX, this._simTime);
    }
    for (const p of this.pickups) {
      drawPickupSprite(ctx, p, this.camX, this._simTime);
    }

    for (const f of this.fighters) {
      if (!f || !f.alive) continue;
      const tag = this.mode === 'wifi'
        ? (f.slot === this.mySlot ? 'YOU' : `P${f.slot}`)
        : (this.gameMode === 'duel' ? (f.slot === 1 ? 'P1' : 'AI') : 'P1');
      drawHeroSprite(ctx, f, this.camX, this._simTime, tag);
    }

    drawBulletsAndEffects(ctx, this.bullets, this.particles, this.explosions, this.camX, this._simTime);

    // Classic Retro 8-Bit CRT scanline overlay in Retro style
    if (retro) {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
      for (let y = 0; y < this.vh; y += 4) {
        ctx.fillRect(0, y, this.vw, 1.5);
      }
    }

    ctx.restore();
  }

  _animate(now) {
    requestAnimationFrame((t) => this._animate(t));
    const rawDt = Math.min(0.08, Math.max(0.001, (now - this._lastTs) / 1000));
    this._lastTs = now;

    if (this._fpsSamples.push(1 / rawDt) > 25) this._fpsSamples.shift();
    this.avgFps = this._fpsSamples.reduce((a, b) => a + b, 0) / this._fpsSamples.length;

    if (this.ui.loadingScreen && !this.ui.loadingScreen.classList.contains('hidden')) {
      return;
    }

    if (this.input.consumePauseEdge()) {
      if (this.gameState === 'fighting') this.pause();
      else if (this.gameState === 'paused') this.resume();
    }

    if (this.gameState === 'fighting') {
      this.physAccumulator = Math.min(this.physAccumulator + rawDt, FIXED_DT * 4);
      while (this.physAccumulator >= FIXED_DT) {
        this._stepFixed(FIXED_DT);
        this.physAccumulator -= FIXED_DT;
      }
      this._applyRenderInterpolation(this.physAccumulator / FIXED_DT);
    } else if (this.gameState === 'menu') {
      this._simTime += rawDt;
      // Gently pan across the DATM Warzone behind the lobby modal
      this.camX = 1650 + Math.sin(this._simTime * 0.22) * 320;
    }

    this._renderFrame();
  }
}

export const ShadowDuelGame = ContraGame;
