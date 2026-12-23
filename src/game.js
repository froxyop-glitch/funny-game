/**
 * DATM Street Fighter 2D Engine — Fixed 60 Hz Physics, Hitboxes, Hadoukens,
 * High/Low Blocking, Super Freeze Combos, Hit-Stop, Knockdowns & P2P Sync.
 */

import { FightInputController } from './controls.js';
import { sound } from './sound.js';
import {
  HERO_PALETTES,
  GROUND_Y,
  drawStreetFighterStage,
  drawStreetFighterCharacter,
  drawFireballsAndSparks,
} from './sprites.js';

const HEROES = {
  naruto: {
    id: 'naruto',
    name: 'Naruto',
    speed: 255,
    dashSpeed: 540,
    jumpVel: -640,
    punchDmg: 15,
    uppercutDmg: 28,
    kickDmg: 22,
    lowKickDmg: 19,
    jumpKickDmg: 24,
    fireballDmg: 20,
    superDmg: 24,
    throwDmg: 24,
  },
  itachi: {
    id: 'itachi',
    name: 'Itachi',
    speed: 242,
    dashSpeed: 515,
    jumpVel: -630,
    punchDmg: 16,
    uppercutDmg: 29,
    kickDmg: 23,
    lowKickDmg: 21,
    jumpKickDmg: 24,
    fireballDmg: 22,
    superDmg: 25,
    throwDmg: 25,
  },
  zyrethia: {
    id: 'zyrethia',
    name: 'Zyrethia',
    speed: 266,
    dashSpeed: 565,
    jumpVel: -655,
    punchDmg: 15,
    uppercutDmg: 27,
    kickDmg: 23,
    lowKickDmg: 20,
    jumpKickDmg: 24,
    fireballDmg: 21,
    superDmg: 24,
    throwDmg: 23,
  },
  doom: {
    id: 'doom',
    name: 'Dr. Doom',
    speed: 220,
    dashSpeed: 470,
    jumpVel: -600,
    punchDmg: 18,
    uppercutDmg: 32,
    kickDmg: 26,
    lowKickDmg: 22,
    jumpKickDmg: 27,
    fireballDmg: 24,
    superDmg: 27,
    throwDmg: 28,
  },
};

const MOVES = {
  punch: { total: 0.30, hitStart: 0.06, hitEnd: 0.16, range: 112, chip: 2, superGain: 12, hitStun: 0.24, knockX: 170, lunge: 80, kind: 'mid' },
  uppercut: { total: 0.52, hitStart: 0.07, hitEnd: 0.28, range: 105, chip: 5, superGain: 16, hitStun: 0.44, knockX: 210, popY: -470, lunge: 130, kind: 'mid' },
  kick: { total: 0.44, hitStart: 0.10, hitEnd: 0.26, range: 128, chip: 4, superGain: 15, hitStun: 0.30, knockX: 270, lunge: 110, kind: 'mid' },
  lowkick: { total: 0.44, hitStart: 0.09, hitEnd: 0.24, range: 130, chip: 3, superGain: 14, hitStun: 0.36, knockX: 190, sweep: true, lunge: 90, kind: 'low' },
  jumpkick: { total: 0.44, hitStart: 0.06, hitEnd: 0.36, range: 124, chip: 5, superGain: 16, hitStun: 0.34, knockX: 240, lunge: 180, kind: 'overhead' },
  fireball: { total: 0.40, hitStart: 0.13, hitEnd: 0.18, range: 0, chip: 4, superGain: 12, hitStun: 0.28, knockX: 220, lunge: 0, kind: 'proj' },
  super: { total: 0.62, hitStart: 0.14, hitEnd: 0.38, range: 0, chip: 12, superCost: 50, hitStun: 0.50, knockX: 360, popY: -320, lunge: 0, kind: 'super' },
};

const ARENA = {
  minX: 105,
  maxX: 1175,
  p1SpawnX: 430,
  p2SpawnX: 850,
};

const VIRTUAL_H = 540;
const GRAVITY = 1650;
const FIXED_DT = 1 / 60;
const ROUND_SECONDS = 150;
const ROUNDS_TO_WIN = 3;
const BASE_MAX_HP = 240;

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

export class StreetFighterGame {
  constructor(canvas, ui, net) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.ui = ui;
    this.net = net;
    this.input = new FightInputController(ui);

    this.gameState = 'loading'; // loading | menu | fighting | paused | ended
    this.mode = 'solo'; // solo | wifi
    this.ladderMode = false;
    this.ladderStage = 1;
    this.ladderOrder = ['naruto', 'itachi', 'zyrethia', 'doom'];
    this.aiDifficulty = 'medium';
    this.shadowStyle = '3d'; // '3d' (Arcade Sunset) | 'shadow' (Night CRT)
    this.mySlot = 1;

    this.isLowEndDevice = this._detectLowPowerDevice();
    this.qualityMode = 'auto';
    this.adaptiveDprCap = this.isLowEndDevice ? 1.15 : 1.75;
    this.dpr = 1;
    this.vw = 960;
    this.vh = VIRTUAL_H;

    this.fighters = [null, null];
    this.fireballs = Array.from({ length: 36 }, () => ({ active: false }));
    this.sparks = Array.from({ length: 140 }, () => ({ active: false }));
    this.popups = Array.from({ length: 24 }, () => ({ active: false }));

    this.camX = 640;
    this.round = 1;
    this.p1Wins = 0;
    this.p2Wins = 0;
    this.roundTimer = ROUND_SECONDS;
    this.roundPhase = 'intro';
    this.phaseTimer = 0;

    this.hitstop = 0;
    this.superFreezeTimer = 0;
    this.superFlashAlpha = 0;
    this.koSlowTimer = 0;
    this.shakeAmt = 0;
    this.bannerTimer = 0;
    this.toastTimer = 0;
    this.firstAttackGiven = false;
    this.attackSeq = 0;
    this.seenHitSeqs = new Set();

    this.physAccumulator = 0;
    this.physicsStepsTotal = 0;
    this._fpsSamples = [];
    this.avgFps = 60;
    this._simTime = 0;
    this._hudCache = {};
    this._netSendAcc = 0;
    this._aiDecisionTimer = 0;
    this._aiIntent = { moveX: 0, crouch: false, blocking: false };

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
    if (this.ui.btnQuality) {
      const label = this.qualityMode === 'auto' ? 'Auto Smooth' : this.qualityMode === 'high' ? 'High' : 'Mobile Eco';
      this.ui.btnQuality.textContent = `Graphics: ${label}`;
    }
  }

  refreshViewport() {
    this._refreshViewportSize();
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
      peer.crouch = Boolean(msg.crouch);
      peer.blocking = Boolean(msg.blocking);
      peer.state = msg.state || peer.state;
      peer.stateProgress = Number(msg.stateProgress ?? 0);
      peer.knockdownTimer = Number(msg.knockdownTimer ?? 0);
      peer.hp = Number(msg.hp ?? peer.hp);
      peer.superMeter = Number(msg.superMeter ?? peer.superMeter);
    });

    this.net.on('fireball_spawn', (msg) => {
      if (this.mode !== 'wifi' || this.gameState !== 'fighting') return;
      const f = this.fighters[(msg.fromSlot || 2) - 1];
      if (!f) return;
      if (msg.isSuper) {
        this.superFreezeTimer = 0.24;
        this.superFlashAlpha = 1.0;
        sound.playSuperFlash(f.charId, 0, `p${f.slot}`);
      } else {
        sound.playFireball(f.charId, 0, `p${f.slot}`);
      }
      this._allocFireball({
        slot: f.slot,
        charId: f.charId,
        x: Number(msg.x),
        y: Number(msg.y),
        vx: Number(msg.vx),
        dmg: Number(msg.dmg || 20),
        chip: Number(msg.chip || 4),
        isSuper: Boolean(msg.isSuper),
        hitsLeft: msg.isSuper ? 3 : 1,
        seq: Number(msg.seq || 0),
        fromRemote: true,
      });
    });

    this.net.on('hit_attempt', (msg) => {
      if (this.mode !== 'wifi' || this.gameState !== 'fighting') return;
      const me = this.fighters[this.mySlot - 1];
      const att = this.fighters[(msg.fromSlot || 1) - 1];
      if (!me || !att || this.roundPhase !== 'fight') return;
      if (this.seenHitSeqs.has(msg.seq)) return;
      this.seenHitSeqs.add(msg.seq);

      const res = this._applyIncomingHit(att, me, {
        moveName: msg.moveName || 'punch',
        dmg: clamp(Number(msg.dmg || 16), 4, 80),
        chip: clamp(Number(msg.chip || 2), 0, 20),
        knockX: Number(msg.knockX || 180),
        popY: Number(msg.popY || 0),
        sweep: Boolean(msg.sweep),
        kind: msg.kind || 'mid',
        hitStun: Number(msg.hitStun || 0.26),
        isThrow: Boolean(msg.isThrow),
        impactX: Number(msg.impactX ?? me.x),
        impactY: Number(msg.impactY ?? me.y - 95),
      });

      this.net.send({
        type: 'damage_ack',
        seq: msg.seq,
        victimHp: me.hp,
        victimSuper: me.superMeter,
        blocked: res.blocked,
        sweep: res.knockdown,
        impactX: res.impactX,
        impactY: res.impactY,
        attackerSlot: att.slot,
      });

      if (this.mySlot === 1 && me.hp <= 0) {
        this._resolveRoundWinner(att.slot, me.hp <= 0 ? 'K.O.!' : 'TIME OVER');
      }
    });

    this.net.on('damage_ack', (msg) => {
      if (this.mode !== 'wifi' || this.gameState !== 'fighting') return;
      const otherSlot = this.mySlot === 1 ? 2 : 1;
      const victim = this.fighters[otherSlot - 1];
      const att = this.fighters[this.mySlot - 1];
      if (!victim || !att) return;

      victim.hp = Math.max(0, Number(msg.victimHp ?? victim.hp));
      victim.superMeter = Number(msg.victimSuper ?? victim.superMeter);
      this._spawnHitSparks(Number(msg.impactX ?? victim.x), Number(msg.impactY ?? victim.y - 95), Boolean(msg.blocked));

      if (!msg.blocked) {
        att.comboCount += 1;
        att.comboTimer = 1.6;
        if (att.comboCount >= 2) this._showCombo(att.slot, att.comboCount);
      }

      if (this.mySlot === 1 && victim.hp <= 0 && this.roundPhase === 'fight') {
        this._resolveRoundWinner(this.mySlot, 'K.O.!');
      }
    });

    this.net.on('round_sync', (msg) => {
      if (this.mySlot === 1 || this.mode !== 'wifi') return;
      if (typeof msg.round === 'number') this.round = msg.round;
      if (typeof msg.p1Wins === 'number') this.p1Wins = msg.p1Wins;
      if (typeof msg.p2Wins === 'number') this.p2Wins = msg.p2Wins;
      if (typeof msg.roundTimer === 'number') this.roundTimer = msg.roundTimer;
      if (msg.phase === 'round_begin') {
        this._beginRound(this.round);
      } else if (msg.phase === 'fight') {
        this.roundPhase = 'fight';
        this.showBanner('FIGHT!', 0.7);
        sound.playFightGo();
      } else if (msg.phase === 'round_over') {
        this.roundPhase = 'round_over';
        this.showBanner(msg.banner || 'K.O.!', 1.8);
      } else if (msg.phase === 'match_over') {
        this._finishMatch(msg.winnerSlot, msg.summary);
      }
    });

    this.net.on('peer_left', () => {
      if (this.mode === 'wifi' && (this.gameState === 'fighting' || this.gameState === 'paused')) {
        this.showToast('Opponent disconnected.', 2.6);
        this.backToMenu();
      }
    });
  }

  // -------------------------------------------------------------------------
  // Instant 2D Load & Lobby Idle Loop
  // -------------------------------------------------------------------------
  async loadAssets() {
    const setProg = (pct, msg) => {
      if (this.ui.loadingBar) this.ui.loadingBar.style.width = `${pct}%`;
      if (this.ui.loadingText) this.ui.loadingText.textContent = msg;
      if (this.ui.btnEnterLobby && pct < 100) {
        this.ui.btnEnterLobby.textContent = `Loading Fighters… ${pct}%`;
      }
    };

    setProg(40, 'Loading 2D Street Fighter Sprites & DATM Gate Stage…');
    sound.loadManifest('./assets/sfx_manifest.json');
    await new Promise((r) => setTimeout(r, 80));

    setProg(85, 'Warming up 60 Hz Arcade Hitboxes & Combos…');
    this.setupMatchFighters('naruto', 'itachi');
    this.gameState = 'menu';
    sound.setAmbienceActive(true, this.shadowStyle === 'shadow');
    setProg(100, 'DATM Street Fighter 2D Ready — Select Mode or Enter Arena!');

    this._animate(performance.now());
    if (typeof this.ui.onReady === 'function') {
      this.ui.onReady();
    } else {
      this.ui.loadingScreen.classList.add('hidden');
      this.ui.menuScreen.classList.remove('hidden');
    }
  }

  _makeFighter(slot, charId) {
    const cfg = HEROES[charId] || HEROES.naruto;
    const spawnX = slot === 1 ? ARENA.p1SpawnX : ARENA.p2SpawnX;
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
      facing: slot === 1 ? 1 : -1,
      hp: BASE_MAX_HP,
      maxHp: BASE_MAX_HP,
      superMeter: 30,
      onGround: true,
      coyoteTimer: 0.08,
      crouch: false,
      blocking: false,
      blockFlash: 0,
      state: 'idle',
      stateTime: 0,
      stateProgress: 0,
      moveName: null,
      moveDidHit: false,
      moveHitCount: 0,
      attackSeq: 0,
      hitStun: 0,
      hitFlash: 0,
      knockdownTimer: 0,
      dashTimer: 0,
      animPhase: 0,
      comboCount: 0,
      comboTimer: 0,
    };
  }

  setupMatchFighters(p1CharId, p2CharId) {
    this.fighters[0] = this._makeFighter(1, p1CharId);
    this.fighters[1] = this._makeFighter(2, p2CharId);
  }

  async startMatch({
    mode = 'solo',
    p1Char = 'naruto',
    p2Char = 'itachi',
    mySlot = 1,
    aiDifficulty = 'medium',
    ladderMode = false,
    ladderStage = 1,
  }) {
    this.mode = (mode === 'wifi' || mode === 'online') ? 'wifi' : 'solo';
    this.ladderMode = Boolean(ladderMode && this.mode === 'solo');
    this.ladderStage = ladderStage;
    this.aiDifficulty = aiDifficulty;
    this.mySlot = mySlot;

    this.round = 1;
    this.p1Wins = 0;
    this.p2Wins = 0;
    this.shakeAmt = 0;
    this.superFreezeTimer = 0;
    this.superFlashAlpha = 0;
    this._hudCache = {};
    this._clearEffects();
    this.input.clearEdges();

    this.setupMatchFighters(p1Char, p2Char);
    this.fighters[0].superMeter = 30;
    this.fighters[1].superMeter = 30;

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

  _clearEffects() {
    for (const f of this.fireballs) f.active = false;
    for (const s of this.sparks) s.active = false;
    for (const p of this.popups) p.active = false;
  }

  _resetRoundPositions() {
    this._clearEffects();
    this.seenHitSeqs.clear();
    this.firstAttackGiven = false;
    this.hitstop = 0;
    this.superFreezeTimer = 0;
    this.superFlashAlpha = 0;
    this.koSlowTimer = 0;

    for (const f of this.fighters) {
      if (!f) continue;
      const sx = f.slot === 1 ? ARENA.p1SpawnX : ARENA.p2SpawnX;
      f.x = sx;
      f.y = GROUND_Y;
      f.prevX = sx;
      f.prevY = GROUND_Y;
      f.renderX = sx;
      f.renderY = GROUND_Y;
      f.vx = 0;
      f.vy = 0;
      f.facing = f.slot === 1 ? 1 : -1;
      f.hp = f.maxHp;
      f.onGround = true;
      f.crouch = false;
      f.blocking = false;
      f.state = 'idle';
      f.stateTime = 0;
      f.stateProgress = 0;
      f.moveName = null;
      f.hitStun = 0;
      f.hitFlash = 0;
      f.knockdownTimer = 0;
      f.dashTimer = 0;
      f.comboCount = 0;
      f.comboTimer = 0;
    }
    this.camX = 640;
  }

  _beginRound(r) {
    this.round = r;
    this.roundTimer = ROUND_SECONDS;
    this.roundPhase = 'intro';
    this.phaseTimer = 1.25;
    this._resetRoundPositions();
    const prefix = this.ladderMode ? `STAGE ${this.ladderStage} · ` : '';
    this.showBanner(`${prefix}ROUND ${r}`, 1.15);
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
      const tag = this.mode === 'solo'
        ? (this.ladderMode ? ` · STG ${this.ladderStage}` : ' (CPU)')
        : (this.mySlot === 2 ? ' (YOU)' : '');
      this.ui.p2Name.textContent = `P2 · ${f2.cfg.name.toUpperCase()}${tag}`;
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

  showToast(text, sec = 1.8) {
    if (!this.ui.toastMsg) return;
    this.ui.toastMsg.textContent = text;
    this.ui.toastMsg.classList.remove('hidden');
    this.toastTimer = sec;
  }

  _showCombo(slot, count) {
    const el = slot === 1 ? this.ui.comboP1 : this.ui.comboP2;
    if (!el) return;
    el.textContent = `${count} HIT COMBO!`;
    el.classList.remove('hidden');
    sound.playCombo(count, slot === 1 ? -0.4 : 0.4);
  }

  _spawnPopup(x, y, text, color = '#fde047') {
    for (let i = 0; i < this.popups.length; i++) {
      const p = this.popups[i];
      if (!p.active) {
        p.active = true;
        p.x = x;
        p.y = y;
        p.vy = -52;
        p.life = 0.78;
        p.text = text;
        p.color = color;
        break;
      }
    }
  }

  _spawnHitSparks(x, y, blocked = false) {
    // Central Street Fighter comic star burst
    for (let i = 0; i < this.sparks.length; i++) {
      const s = this.sparks[i];
      if (!s.active) {
        s.active = true;
        s.kind = 'burst';
        s.x = x;
        s.y = y;
        s.vx = 0;
        s.vy = 0;
        s.maxLife = 0.16;
        s.life = 0.16;
        s.size = blocked ? 26 : 34;
        s.rot = Math.random() * Math.PI;
        s.color = blocked ? '#38bdf8' : '#fde047';
        break;
      }
    }

    let left = 9;
    for (let i = 0; i < this.sparks.length && left > 0; i++) {
      const s = this.sparks[i];
      if (s.active) continue;
      const a = Math.random() * Math.PI * 2;
      const spd = 160 + Math.random() * 260;
      s.active = true;
      s.kind = 'dot';
      s.x = x;
      s.y = y;
      s.vx = Math.cos(a) * spd;
      s.vy = Math.sin(a) * spd - 60;
      s.maxLife = 0.22 + Math.random() * 0.16;
      s.life = s.maxLife;
      s.size = 4 + Math.random() * 4;
      s.color = blocked ? '#7dd3fc' : (left % 2 === 0 ? '#fde047' : '#f97316');
      left--;
    }
  }

  _allocFireball(opts) {
    const pal = HERO_PALETTES[opts.charId] || HERO_PALETTES.naruto;
    for (let i = 0; i < this.fireballs.length; i++) {
      const b = this.fireballs[i];
      if (!b.active) {
        Object.assign(b, opts, {
          active: true,
          color: pal.energy,
          coreColor: pal.energyCore,
          hitCooldown: 0,
        });
        return b;
      }
    }
    return null;
  }

  // -------------------------------------------------------------------------
  // Fixed 60 Hz Simulation Step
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
    if (this.shakeAmt > 0) this.shakeAmt = Math.max(0, this.shakeAmt - dt * 36);
    if (this.superFlashAlpha > 0) this.superFlashAlpha = Math.max(0, this.superFlashAlpha - dt * 2.4);

    // Super Combo dramatic freeze frame
    if (this.superFreezeTimer > 0) {
      this.superFreezeTimer -= dt;
      return;
    }

    // Impact Hit-Stop pause (classic arcade meaty hit crunch)
    if (this.hitstop > 0) {
      this.hitstop -= dt;
      this._stepEffectsOnly(dt * 0.45);
      return;
    }

    const effDt = this.koSlowTimer > 0 ? dt * 0.36 : dt;
    if (this.koSlowTimer > 0) this.koSlowTimer -= dt;

    const [f1, f2] = this.fighters;
    if (!f1 || !f2) return;

    // Round Lifecycle
    if (this.roundPhase === 'intro') {
      this.phaseTimer -= effDt;
      if (this.phaseTimer <= 0) {
        this.roundPhase = 'fight';
        this.showBanner('FIGHT!', 0.72);
        sound.playFightGo();
        if (this.mode === 'wifi' && this.mySlot === 1) {
          this.net.send({ type: 'round_sync', phase: 'fight', round: this.round });
        }
      }
      this._updateHud();
      return;
    }

    if (this.roundPhase === 'round_over') {
      this._stepFighterPassive(f1, effDt);
      this._stepFighterPassive(f2, effDt);
      this._stepEffectsOnly(effDt);
      this.phaseTimer -= dt;
      if (this.phaseTimer <= 0) {
        if (this.p1Wins >= ROUNDS_TO_WIN || this.p2Wins >= ROUNDS_TO_WIN) {
          const winnerSlot = this.p1Wins > this.p2Wins ? 1 : 2;
          this._finishMatch(winnerSlot, `Rounds ${this.p1Wins} - ${this.p2Wins} · First to ${ROUNDS_TO_WIN}`);
        } else {
          this._beginRound(this.round + 1);
          if (this.mode === 'wifi' && this.mySlot === 1) {
            this.net.send({
              type: 'round_sync',
              phase: 'round_begin',
              round: this.round,
              p1Wins: this.p1Wins,
              p2Wins: this.p2Wins,
            });
          }
        }
      }
      this._updateHud();
      return;
    }

    // Active Fight Clock
    if (this.roundPhase === 'fight') {
      const prevSec = Math.ceil(this.roundTimer);
      this.roundTimer = Math.max(0, this.roundTimer - effDt);
      const nowSec = Math.ceil(this.roundTimer);
      if (nowSec !== prevSec && this.mode === 'wifi' && this.mySlot === 1) {
        this.net.send({ type: 'round_sync', roundTimer: this.roundTimer });
      }
      if (this.roundTimer <= 0 && (this.mode === 'solo' || this.mySlot === 1)) {
        const winnerSlot = (f1.hp / f1.maxHp) >= (f2.hp / f2.maxHp) ? 1 : 2;
        this._resolveRoundWinner(winnerSlot, 'TIME OVER!');
        return;
      }
    }

    // Read inputs & step fighters
    if (this.mode === 'solo') {
      this._stepLocalFighter(f1, f2, this.input.getInput(), effDt);
      this._stepLocalFighter(f2, f1, this._computeAiInput(f2, f1, effDt), effDt);
    } else {
      const localF = this.fighters[this.mySlot - 1];
      const remoteF = this.fighters[this.mySlot === 1 ? 1 : 0];
      this._stepLocalFighter(localF, remoteF, this.input.getInput(), effDt);
      this._stepRemoteFighter(remoteF, effDt);

      this._netSendAcc += dt;
      if (this._netSendAcc >= 0.032) {
        this._netSendAcc = 0;
        this.net.send({
          type: 'state',
          x: localF.x,
          y: localF.y,
          vx: localF.vx,
          vy: localF.vy,
          facing: localF.facing,
          crouch: localF.crouch,
          blocking: localF.blocking,
          state: localF.state,
          stateProgress: localF.stateProgress,
          knockdownTimer: localF.knockdownTimer,
          hp: localF.hp,
          superMeter: localF.superMeter,
        });
      }
    }

    // Street Fighter Pushbox Body Separation (prevents overlap while grounded; allows jump cross-ups!)
    const horizDist = Math.abs(f1.x - f2.x);
    const vertDist = Math.abs(f1.y - f2.y);
    if (horizDist < 62 && vertDist < 85 && f1.knockdownTimer <= 0 && f2.knockdownTimer <= 0) {
      const overlap = (62 - horizDist) * 0.5;
      const sign = f1.x <= f2.x ? -1 : 1;
      if (this.mode === 'solo') {
        f1.x = clamp(f1.x + sign * overlap, ARENA.minX, ARENA.maxX);
        f2.x = clamp(f2.x - sign * overlap, ARENA.minX, ARENA.maxX);
      } else {
        const localF = this.fighters[this.mySlot - 1];
        const peerF = this.fighters[this.mySlot === 1 ? 1 : 0];
        const lSign = localF.x <= peerF.x ? -1 : 1;
        localF.x = clamp(localF.x + lSign * overlap, ARENA.minX, ARENA.maxX);
      }
    }

    // Step Hadouken Fireballs, Clashes & Hits
    this._stepFireballs(effDt);
    this._stepEffectsOnly(effDt);

    // Camera smoothly frames both fighters on the DATM Dojo
    const midX = (f1.x + f2.x) * 0.5;
    const minCam = Math.max(ARENA.minX + this.vw * 0.42, this.vw * 0.5);
    const maxCam = Math.min(1280 - this.vw * 0.5, ARENA.maxX - this.vw * 0.42 + 60);
    const targetCam = minCam <= maxCam ? clamp(midX, minCam, maxCam) : 640;
    this.camX += (targetCam - this.camX) * Math.min(1, dt * 10);

    this._updateHud();
  }

  _stepLocalFighter(f, foe, inp, dt) {
    f.prevX = f.x;
    f.prevY = f.y;
    if (f.hitFlash > 0) f.hitFlash = Math.max(0, f.hitFlash - dt);
    if (f.blockFlash > 0) f.blockFlash = Math.max(0, f.blockFlash - dt);
    if (f.dashTimer > 0) f.dashTimer = Math.max(0, f.dashTimer - dt);

    if (f.comboTimer > 0) {
      f.comboTimer -= dt;
      if (f.comboTimer <= 0) {
        f.comboCount = 0;
        const el = f.slot === 1 ? this.ui.comboP1 : this.ui.comboP2;
        el?.classList.add('hidden');
      }
    }

    // Passive Super Meter trickle
    f.superMeter = Math.min(100, f.superMeter + dt * 2.5);

    // Auto-face opponent when idle/walking on ground (classic SF auto-turnaround!)
    if (f.onGround && (f.state === 'idle' || f.state === 'walk' || f.state === 'crouch' || f.state === 'block')) {
      f.facing = foe.x >= f.x ? 1 : -1;
    }

    // Holding Back toward edge while opponent is active -> classic SF Guard Block!
    const holdingBack = inp.moveX * f.facing < -0.3;
    const foeAggressive = foe.state === 'attack' || foe.state === 'punch' || foe.state === 'kick' || foe.state === 'uppercut' || foe.state === 'lowkick' || foe.state === 'jumpkick' || foe.state === 'fireball' || foe.state === 'super' || this.fireballs.some((b) => b.active && b.slot !== f.slot && Math.abs(b.x - f.x) < 230);

    // Knockdown Floor Recovery
    if (f.knockdownTimer > 0) {
      f.knockdownTimer -= dt;
      this._integrateGravity(f, dt);
      if (f.knockdownTimer <= 0) {
        f.state = 'idle';
      }
      return;
    }

    // Hit Stun Recovery
    if (f.hitStun > 0) {
      f.hitStun -= dt;
      f.state = 'hit';
      f.vx *= Math.pow(0.06, dt);
      this._integrateGravity(f, dt);
      if (f.hitStun <= 0 && f.onGround) {
        f.state = 'idle';
      }
      return;
    }

    // Active Attack Frame Progression
    const isAttackState = ['punch', 'uppercut', 'kick', 'lowkick', 'jumpkick', 'fireball', 'super'].includes(f.state);
    if (isAttackState && f.moveName) {
      const m = MOVES[f.moveName];
      f.stateTime += dt;
      f.stateProgress = Math.min(1, f.stateTime / m.total);

      // Projectile launch on active frame (Hadouken / Super Combo Wave!)
      if ((f.moveName === 'fireball' || f.moveName === 'super') && !f.moveDidHit && f.stateTime >= m.hitStart) {
        f.moveDidHit = true;
        this._launchFireball(f, f.moveName === 'super');
      }

      // Melee Hitbox Check
      if (m.range > 0 && f.stateTime >= m.hitStart && f.stateTime <= m.hitEnd && !f.moveDidHit) {
        const reach = m.range + (f.charId === 'doom' || f.charId === 'itachi' ? 10 : 0);
        const dx = (foe.x - f.x) * f.facing;
        const dy = Math.abs((foe.y - 75) - (f.y - 75));
        if (dx >= -18 && dx <= reach && dy <= (f.state === 'uppercut' ? 135 : 95) && foe.knockdownTimer <= 0) {
          f.moveDidHit = true;
          this._deliverMeleeHit(f, foe, f.moveName, m);
        }
      }

      f.vx *= Math.pow(0.15, dt);
      this._integrateGravity(f, dt);

      if (f.stateTime >= m.total) {
        f.moveName = null;
        f.state = f.onGround ? (f.crouch ? 'crouch' : 'idle') : 'jump';
        f.stateProgress = 0;
      }
      return;
    }

    // Neutral Movement, Jump, Block & Attack Triggers
    f.crouch = Boolean(inp.crouch && f.onGround);
    f.blocking = Boolean(f.onGround && (inp.blocking || (holdingBack && foeAggressive)));

    if (inp.dashDir && f.onGround && !f.crouch) {
      f.vx = inp.dashDir * f.cfg.dashSpeed;
      f.dashTimer = 0.19;
      f.state = 'dash';
      sound.playDash(f.charId, clamp((f.x - 640) / 520, -1, 1), `p${f.slot}`);
    } else if (f.dashTimer > 0) {
      f.state = 'dash';
    } else if (f.blocking) {
      f.vx = 0;
      f.state = 'block';
    } else if (f.crouch) {
      f.vx = 0;
      f.state = 'crouch';
    } else if (f.onGround) {
      const targetVx = Math.abs(inp.moveX) > 0.1 ? inp.moveX * f.cfg.speed : 0;
      f.vx += (targetVx - f.vx) * Math.min(1, dt * 18);
      if (Math.abs(f.vx) > 25) {
        f.state = 'walk';
        f.animPhase += dt * (Math.abs(f.vx) / 210);
        if (this.physicsStepsTotal % 16 === 0) {
          sound.playFootstep(f.charId, 0, false, `p${f.slot}`, 'concrete');
        }
      } else {
        f.state = 'idle';
      }
    } else {
      f.state = 'jump';
    }

    // Jump trigger
    if (f.onGround) f.coyoteTimer = 0.08;
    else f.coyoteTimer = Math.max(0, f.coyoteTimer - dt);

    if (inp.jump && f.coyoteTimer > 0 && !f.blocking) {
      f.vy = f.cfg.jumpVel;
      f.vx = clamp(f.vx + inp.moveX * 145, -340, 340);
      f.onGround = false;
      f.coyoteTimer = 0;
      f.crouch = false;
      f.state = 'jump';
      sound.playJump(f.charId, clamp((f.x - 640) / 520, -1, 1), `p${f.slot}`, 'concrete');
    }

    // Attack Triggers (Super -> Hadouken -> Throws -> Normal Strikes)
    if (this.roundPhase === 'fight') {
      const dist = Math.abs(foe.x - f.x);
      if (inp.special && f.onGround && f.superMeter >= 50) {
        this._startAttack(f, 'super');
      } else if (inp.fireball && f.onGround) {
        this._startAttack(f, 'fireball');
      } else if (inp.punch && f.onGround && dist <= 66 && inp.moveX * f.facing > 0.45 && foe.onGround && foe.knockdownTimer <= 0) {
        // Classic Street Fighter Close Throw beats Blocking!
        this._executeCloseThrow(f, foe);
      } else if (inp.punch) {
        this._startAttack(f, f.crouch ? 'uppercut' : 'punch');
      } else if (inp.kick) {
        if (!f.onGround) this._startAttack(f, 'jumpkick');
        else if (f.crouch) this._startAttack(f, 'lowkick');
        else this._startAttack(f, 'kick');
      }
    }

    this._integrateGravity(f, dt);
  }

  _integrateGravity(f, dt) {
    f.vy += GRAVITY * dt;
    f.x = clamp(f.x + f.vx * dt, ARENA.minX, ARENA.maxX);
    f.y += f.vy * dt;

    if (f.y >= GROUND_Y) {
      if (!f.onGround && f.vy > 220) {
        sound.playLand(0, f.vy / 150, 'concrete', f.charId, `p${f.slot}`);
      }
      f.y = GROUND_Y;
      f.vy = 0;
      f.onGround = true;
    } else {
      f.onGround = false;
    }
  }

  _stepFighterPassive(f, dt) {
    f.prevX = f.x;
    f.prevY = f.y;
    if (f.hitFlash > 0) f.hitFlash = Math.max(0, f.hitFlash - dt);
    if (f.knockdownTimer > 0) f.knockdownTimer = Math.max(0, f.knockdownTimer - dt);
    f.vx *= Math.pow(0.08, dt);
    this._integrateGravity(f, dt);
    if (f.hp <= 0) f.state = 'ko';
    else if (f.onGround && f.knockdownTimer <= 0) f.state = 'victory';
  }

  _stepRemoteFighter(f, dt) {
    f.prevX = f.x;
    f.prevY = f.y;
    f.x += (f.remoteTargetX - f.x) * Math.min(1, dt * 20);
    f.y += (f.remoteTargetY - f.y) * Math.min(1, dt * 20);
    if (f.hitFlash > 0) f.hitFlash = Math.max(0, f.hitFlash - dt);
    if (f.state === 'walk') f.animPhase += dt * 1.1;
  }

  _startAttack(f, moveName) {
    const m = MOVES[moveName];
    if (!m) return;
    if (m.superCost) {
      if (f.superMeter < m.superCost) return;
      f.superMeter -= m.superCost;
      this.superFreezeTimer = 0.28;
      this.superFlashAlpha = 1.0;
      sound.playSuperFlash(f.charId, clamp((f.x - 640) / 520, -1, 1), `p${f.slot}`);
      this.showToast(`${f.cfg.name.toUpperCase()} SUPER COMBO!`, 1.25);
    } else if (moveName !== 'fireball') {
      const pan = clamp((f.x - 640) / 520, -1, 1);
      const heavy = moveName === 'uppercut' || moveName === 'kick';
      sound.playWhoosh(f.charId, pan, heavy, `p${f.slot}`);
    }

    f.state = moveName;
    f.moveName = moveName;
    f.stateTime = 0;
    f.stateProgress = 0;
    f.moveDidHit = false;
    f.crouch = moveName === 'lowkick';
    if (m.lunge) f.vx = f.facing * m.lunge;
    if (moveName === 'uppercut') {
      f.vy = -490;
      f.onGround = false;
    }
  }

  _launchFireball(f, isSuper = false) {
    this.attackSeq += 1;
    const bx = f.x + f.facing * 52;
    const by = f.y - 96;
    const speed = isSuper ? 680 : 475;
    const dmg = isSuper ? f.cfg.superDmg : f.cfg.fireballDmg;
    const chip = isSuper ? 10 : 4;
    const pan = clamp((f.x - 640) / 520, -1, 1);

    if (!isSuper) sound.playFireball(f.charId, pan, `p${f.slot}`);

    this._allocFireball({
      slot: f.slot,
      charId: f.charId,
      x: bx,
      y: by,
      vx: f.facing * speed,
      dmg,
      chip,
      isSuper,
      hitsLeft: isSuper ? 3 : 1,
      seq: this.attackSeq,
      fromRemote: false,
    });

    if (this.mode === 'wifi' && f.slot === this.mySlot) {
      this.net.send({
        type: 'fireball_spawn',
        x: bx,
        y: by,
        vx: f.facing * speed,
        dmg,
        chip,
        isSuper,
        seq: this.attackSeq,
      });
    }
  }

  _executeCloseThrow(att, foe) {
    this.attackSeq += 1;
    att.state = 'punch';
    att.moveName = 'punch';
    att.stateTime = 0.08;
    att.moveDidHit = true;

    const dmg = att.cfg.throwDmg;
    const impactX = (att.x + foe.x) * 0.5;
    const impactY = foe.y - 90;
    this._spawnPopup(foe.x, foe.y - 175, 'THROW!', '#fb923c');

    if (this.mode === 'wifi' && att.slot === this.mySlot) {
      this._spawnHitSparks(impactX, impactY, false);
      this.net.send({
        type: 'hit_attempt',
        seq: this.attackSeq,
        moveName: 'throw',
        dmg,
        chip: dmg,
        knockX: 340,
        popY: -360,
        sweep: true,
        hitStun: 0.48,
        isThrow: true,
        impactX,
        impactY,
      });
    } else {
      this._applyIncomingHit(att, foe, {
        moveName: 'throw',
        dmg,
        chip: dmg,
        knockX: 340,
        popY: -360,
        sweep: true,
        hitStun: 0.48,
        isThrow: true,
        impactX,
        impactY,
      });
    }
  }

  _deliverMeleeHit(att, foe, moveName, m) {
    this.attackSeq += 1;
    const dmg = moveName === 'uppercut'
      ? att.cfg.uppercutDmg
      : moveName === 'kick'
        ? att.cfg.kickDmg
        : moveName === 'lowkick'
          ? att.cfg.lowKickDmg
          : moveName === 'jumpkick'
            ? att.cfg.jumpKickDmg
            : att.cfg.punchDmg;

    const impactX = (att.x + foe.x) * 0.5;
    const impactY = foe.y - (moveName === 'lowkick' ? 28 : 96);

    att.superMeter = Math.min(100, att.superMeter + (m.superGain || 12));

    if (this.mode === 'wifi' && att.slot === this.mySlot) {
      this._spawnHitSparks(impactX, impactY, false);
      this.net.send({
        type: 'hit_attempt',
        seq: this.attackSeq,
        moveName,
        dmg,
        chip: m.chip,
        knockX: m.knockX,
        popY: m.popY || 0,
        sweep: Boolean(m.sweep),
        kind: m.kind,
        hitStun: m.hitStun,
        impactX,
        impactY,
      });
    } else {
      this._applyIncomingHit(att, foe, {
        moveName,
        dmg,
        chip: m.chip,
        knockX: m.knockX,
        popY: m.popY || 0,
        sweep: Boolean(m.sweep),
        kind: m.kind,
        hitStun: m.hitStun,
        impactX,
        impactY,
      });
    }
  }

  _applyIncomingHit(att, victim, h) {
    const blocked = !h.isThrow && victim.blocking && (
      h.kind === 'mid' ||
      h.kind === 'proj' ||
      (h.kind === 'low' && victim.crouch) ||
      (h.kind === 'overhead' && !victim.crouch)
    );

    const pan = clamp((victim.x - 640) / 520, -1, 1);

    if (blocked) {
      victim.hp = Math.max(1, victim.hp - h.chip);
      victim.vx = att.facing * (h.knockX * 0.45);
      victim.blockFlash = 0.14;
      victim.superMeter = Math.min(100, victim.superMeter + 6);
      this.hitstop = 0.04;
      this._spawnHitSparks(h.impactX, h.impactY, true);
      this._spawnPopup(victim.x, victim.y - 165, 'BLOCK', '#38bdf8');
      sound.playBlock(victim.charId, pan, `p${victim.slot}`);
      return { blocked: true, knockdown: false, impactX: h.impactX, impactY: h.impactY };
    }

    // Counter hit bonus if victim was starting an attack!
    const isCounter = ['punch', 'kick', 'uppercut', 'lowkick', 'fireball'].includes(victim.state);
    const finalDmg = Math.round(h.dmg * (isCounter ? 1.2 : 1.0));

    victim.hp = Math.max(0, victim.hp - finalDmg);
    victim.hitFlash = 0.18;
    victim.superMeter = Math.min(100, victim.superMeter + 12);
    victim.vx = att.facing * h.knockX;
    if (h.popY) {
      victim.vy = h.popY;
      victim.onGround = false;
    }

    if (h.sweep || (h.popY && h.popY < -380)) {
      victim.knockdownTimer = 0.72;
      victim.hitStun = 0.42;
      victim.state = 'hit';
    } else {
      victim.hitStun = h.hitStun;
      victim.state = 'hit';
    }

    if (!this.firstAttackGiven) {
      this.firstAttackGiven = true;
      this._spawnPopup(att.x, att.y - 185, 'FIRST ATTACK!', '#fde047');
    } else if (isCounter) {
      this._spawnPopup(victim.x, victim.y - 185, 'COUNTER HIT!', '#fb7185');
    }

    att.comboCount += 1;
    att.comboTimer = 1.65;
    if (att.comboCount >= 2) this._showCombo(att.slot, att.comboCount);

    this.hitstop = h.isSuper || h.moveName === 'uppercut' ? 0.085 : 0.055;
    this.shakeAmt = Math.min(16, this.shakeAmt + (h.isSuper || h.moveName === 'uppercut' ? 10 : 5));
    this._spawnHitSparks(h.impactX, h.impactY, false);

    if (h.moveName === 'uppercut') sound.playUppercutHit(victim.charId, pan, `p${victim.slot}`);
    else if (h.moveName === 'kick' || h.moveName === 'lowkick' || h.moveName === 'jumpkick') sound.playKickHit(victim.charId, pan, `p${victim.slot}`);
    else sound.playPunchHit(victim.charId, pan, `p${victim.slot}`);

    if (victim.hp <= 0 && this.roundPhase === 'fight' && (this.mode === 'solo' || victim.slot === this.mySlot)) {
      if (this.mode === 'solo') {
        this._resolveRoundWinner(att.slot, 'K.O.!');
      }
    }

    return { blocked: false, knockdown: Boolean(h.sweep), impactX: h.impactX, impactY: h.impactY };
  }

  _stepFireballs(dt) {
    const [f1, f2] = this.fighters;
    for (let i = 0; i < this.fireballs.length; i++) {
      const b = this.fireballs[i];
      if (!b.active) continue;
      if (b.hitCooldown > 0) b.hitCooldown -= dt;
      b.x += b.vx * dt;

      if (b.x < ARENA.minX - 180 || b.x > ARENA.maxX + 180) {
        b.active = false;
        continue;
      }

      // Street Fighter Fireball vs Fireball Clash!
      for (let j = i + 1; j < this.fireballs.length; j++) {
        const o = this.fireballs[j];
        if (!o.active || o.slot === b.slot) continue;
        if (Math.abs(o.x - b.x) < 42 && Math.abs(o.y - b.y) < 42) {
          b.hitsLeft -= 1;
          o.hitsLeft -= 1;
          if (b.hitsLeft <= 0) b.active = false;
          if (o.hitsLeft <= 0) o.active = false;
          this._spawnHitSparks((b.x + o.x) * 0.5, b.y, true);
          this._spawnPopup((b.x + o.x) * 0.5, b.y - 40, 'CLASH!', '#fde047');
          sound.playClash(0);
          break;
        }
      }
      if (!b.active) continue;

      // Hit opposing fighter
      const target = b.slot === 1 ? f2 : f1;
      const att = b.slot === 1 ? f1 : f2;
      if (target && att && b.hitCooldown <= 0 && target.knockdownTimer <= 0 && this.roundPhase === 'fight') {
        const halfH = target.crouch ? 38 : 74;
        const centerY = target.y - halfH;
        if (Math.abs(b.x - target.x) < (b.isSuper ? 56 : 36) && Math.abs(b.y - centerY) < halfH + 14) {
          b.hitsLeft -= 1;
          b.hitCooldown = 0.09;
          if (b.hitsLeft <= 0) b.active = false;

          if (this.mode === 'solo' || (!b.fromRemote && att.slot === this.mySlot)) {
            this.attackSeq += 1;
            if (this.mode === 'wifi' && att.slot === this.mySlot) {
              this._spawnHitSparks(b.x, b.y, false);
              this.net.send({
                type: 'hit_attempt',
                seq: this.attackSeq,
                moveName: b.isSuper ? 'super' : 'fireball',
                dmg: b.dmg,
                chip: b.chip,
                knockX: b.isSuper ? 350 : 210,
                popY: b.isSuper ? -280 : 0,
                sweep: b.isSuper,
                kind: 'proj',
                hitStun: b.isSuper ? 0.45 : 0.28,
                impactX: b.x,
                impactY: b.y,
              });
            } else if (this.mode === 'solo') {
              this._applyIncomingHit(att, target, {
                moveName: b.isSuper ? 'super' : 'fireball',
                dmg: b.dmg,
                chip: b.chip,
                knockX: b.isSuper ? 350 : 210,
                popY: b.isSuper ? -280 : 0,
                sweep: b.isSuper,
                kind: 'proj',
                hitStun: b.isSuper ? 0.45 : 0.28,
                impactX: b.x,
                impactY: b.y,
                isSuper: b.isSuper,
              });
            }
          }
        }
      }
    }
  }

  _stepEffectsOnly(dt) {
    for (let i = 0; i < this.sparks.length; i++) {
      const s = this.sparks[i];
      if (!s.active) continue;
      s.life -= dt;
      if (s.life <= 0) {
        s.active = false;
        continue;
      }
      if (s.kind === 'dot') {
        s.vy += 450 * dt;
        s.x += s.vx * dt;
        s.y += s.vy * dt;
      }
    }

    for (let i = 0; i < this.popups.length; i++) {
      const p = this.popups[i];
      if (!p.active) continue;
      p.life -= dt;
      p.y += p.vy * dt;
      if (p.life <= 0) p.active = false;
    }
  }

  _computeAiInput(ai, foe, dt) {
    if (this.roundPhase !== 'fight') return { moveX: 0 };
    this._aiDecisionTimer -= dt;
    const dist = Math.abs(foe.x - ai.x);
    const dir = foe.x >= ai.x ? 1 : -1;
    const rate = this.aiDifficulty === 'hard' ? 1.0 : this.aiDifficulty === 'easy' ? 0.45 : 0.78;

    let punch = false;
    let kick = false;
    let jump = false;
    let fireball = false;
    let special = false;

    if (this._aiDecisionTimer <= 0) {
      this._aiDecisionTimer = this.aiDifficulty === 'hard' ? 0.14 : 0.26;
      const incomingProj = this.fireballs.some((b) => b.active && b.slot !== ai.slot && Math.abs(b.x - ai.x) < 170);

      let moveX = 0;
      let crouch = false;
      let blocking = false;

      if (incomingProj && Math.random() < 0.75 * rate) {
        jump = Math.random() < 0.65;
        if (!jump) blocking = true;
      } else if (dist > 180) {
        if (Math.random() < 0.34 * rate) fireball = true;
        else moveX = dir * 0.92;
      } else if (dist > 110) {
        moveX = dir * 0.75;
        if (Math.random() < 0.25 * rate) kick = true;
      } else {
        // Close footsies & mixups!
        const r = Math.random();
        if (r < 0.28 * rate) blocking = true;
        else if (r < 0.52 * rate) {
          crouch = Math.random() < 0.55;
          punch = true;
        } else if (r < 0.74 * rate) {
          crouch = Math.random() < 0.5;
          kick = true;
        } else if (ai.superMeter >= 50 && Math.random() < 0.35 * rate) {
          special = true;
        } else {
          moveX = -dir * 0.6;
        }
      }

      this._aiIntent = { moveX, crouch, blocking };
    }

    return {
      moveX: this._aiIntent.moveX,
      crouch: this._aiIntent.crouch,
      blocking: this._aiIntent.blocking,
      punch,
      kick,
      jump,
      fireball,
      special,
    };
  }

  _resolveRoundWinner(winnerSlot, reason = 'K.O.!') {
    if (this.roundPhase !== 'fight') return;
    this.roundPhase = 'round_over';
    this.phaseTimer = 2.1;
    this.koSlowTimer = reason === 'K.O.!' ? 0.9 : 0;

    if (winnerSlot === 1) this.p1Wins += 1;
    else this.p2Wins += 1;

    const winner = this.fighters[winnerSlot - 1];
    const loser = this.fighters[winnerSlot === 1 ? 1 : 0];
    if (loser) {
      loser.state = 'ko';
      sound.playKO(loser.charId, 0, `p${loser.slot}`);
    }
    const isPerfect = winner && winner.hp >= winner.maxHp;
    const banner = isPerfect ? 'PERFECT · K.O.!' : reason;
    this.showBanner(banner, 1.9);

    if (this.mode === 'wifi' && this.mySlot === 1) {
      this.net.send({
        type: 'round_sync',
        phase: 'round_over',
        banner,
        p1Wins: this.p1Wins,
        p2Wins: this.p2Wins,
      });
    }
    this._updateHud();
  }

  _finishMatch(winnerSlot, summaryText) {
    this.gameState = 'ended';
    const [f1] = this.fighters;
    const winner = this.fighters[winnerSlot - 1] || f1;
    this.ui.hud.classList.add('hidden');
    this.ui.endScreen.classList.remove('hidden');

    if (this.ladderMode && winnerSlot === 1 && this.ladderStage < this.ladderOrder.length) {
      const nextStage = this.ladderStage + 1;
      if (this.ui.endBadge) this.ui.endBadge.textContent = `STAGE ${this.ladderStage} CLEAR!`;
      if (this.ui.endTitle) this.ui.endTitle.textContent = `${winner.cfg.name.toUpperCase()} WINS!`;
      if (this.ui.endSummary) this.ui.endSummary.textContent = `Next Challenger: Stage ${nextStage}`;
      if (this.ui.btnPlayAgain) {
        this.ui.btnPlayAgain.disabled = false;
        this.ui.btnPlayAgain.textContent = `Fight Stage ${nextStage} →`;
      }
    } else {
      if (this.ui.endBadge) {
        this.ui.endBadge.textContent = this.ladderMode && winnerSlot === 1 ? 'ARCADE CHAMPION!' : 'MATCH COMPLETE';
      }
      if (this.ui.endTitle) this.ui.endTitle.textContent = `${winner.cfg.name.toUpperCase()} WINS!`;
      if (this.ui.endSummary) this.ui.endSummary.textContent = summaryText || '';
      if (this.ui.btnPlayAgain) {
        this.ui.btnPlayAgain.disabled = false;
        this.ui.btnPlayAgain.textContent = 'Rematch';
      }
    }

    sound.playVictory(winner.charId, 0, `p${winner.slot}`);

    if (this.mode === 'wifi' && this.mySlot === 1) {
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
  // Cached HUD Updates & 60–144+ Hz Sub-Frame Render
  // -------------------------------------------------------------------------
  _updateHud() {
    const [f1, f2] = this.fighters;
    if (!f1 || !f2) return;

    const setW = (k, el, pct) => {
      const w = `${clamp(pct, 0, 100).toFixed(1)}%`;
      if (el && this._hudCache[k] !== w) {
        this._hudCache[k] = w;
        el.style.width = w;
      }
    };
    const setTxt = (k, el, t) => {
      if (el && this._hudCache[k] !== t) {
        this._hudCache[k] = t;
        el.textContent = t;
      }
    };

    const p1Pct = (f1.hp / f1.maxHp) * 100;
    const p2Pct = (f2.hp / f2.maxHp) * 100;
    setW('p1hp', this.ui.p1HpFill, p1Pct);
    setW('p1tr', this.ui.p1HpTrail, p1Pct);
    setW('p2hp', this.ui.p2HpFill, p2Pct);
    setW('p2tr', this.ui.p2HpTrail, p2Pct);

    setW('p1sup', this.ui.p1Super, f1.superMeter);
    setW('p2sup', this.ui.p2Super, f2.superMeter);
    setTxt('p1st', this.ui.p1SuperTag, f1.superMeter >= 50 ? `SUPER READY! ${Math.floor(f1.superMeter)}%` : `SUPER ${Math.floor(f1.superMeter)}%`);
    setTxt('p2st', this.ui.p2SuperTag, f2.superMeter >= 50 ? `SUPER READY! ${Math.floor(f2.superMeter)}%` : `SUPER ${Math.floor(f2.superMeter)}%`);

    setTxt('p1dots', this.ui.p1Dots, Array.from({ length: ROUNDS_TO_WIN }, (_, i) => (i < this.p1Wins ? '●' : '○')).join(' '));
    setTxt('p2dots', this.ui.p2Dots, Array.from({ length: ROUNDS_TO_WIN }, (_, i) => (i < this.p2Wins ? '●' : '○')).join(' '));

    const sec = Math.max(0, Math.ceil(this.roundTimer));
    const mm = Math.floor(sec / 60);
    const ss = String(sec % 60).padStart(2, '0');
    setTxt('rlab', this.ui.hudRoundLabel, this.ladderMode ? `STAGE ${this.ladderStage} · RD ${this.round}` : `ROUND ${this.round}`);
    setTxt('rtim', this.ui.hudTimer, `${mm}:${ss}`);

    const myF = this.fighters[this.mySlot - 1] || f1;
    if (this.ui.touchSpecial && myF) {
      this.ui.touchSpecial.classList.toggle('ready', myF.superMeter >= 50);
    }
    if (this.mode === 'wifi' && this.ui.hudNetPill && this.net.roomCode) {
      setTxt('net', this.ui.hudNetPill, `ROOM ${this.net.roomCode} · ${this.net.pingMs || '--'}ms`);
    }
  }

  _renderFrame() {
    const ctx = this.ctx;
    const cw = this.canvas.width;
    const ch = this.canvas.height;
    const sx = cw / this.vw;
    const sy = ch / this.vh;

    ctx.save();
    ctx.setTransform(sx, 0, 0, sy, 0, 0);

    const shX = this.shakeAmt > 0.2 ? (Math.random() - 0.5) * this.shakeAmt : 0;
    const shY = this.shakeAmt > 0.2 ? (Math.random() - 0.5) * this.shakeAmt : 0;
    ctx.translate(shX, shY);

    drawStreetFighterStage(ctx, this.camX, this.vw, this.vh, this._simTime, this.superFlashAlpha, this.shadowStyle);

    for (const f of this.fighters) {
      if (!f) continue;
      drawStreetFighterCharacter(ctx, f, this.camX, this.vw, this._simTime);
    }

    drawFireballsAndSparks(ctx, this.fireballs, this.sparks, this.popups, this.camX, this.vw, this._simTime);

    if (this.shadowStyle === 'shadow') {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.20)';
      for (let y = 0; y < this.vh; y += 4) ctx.fillRect(0, y, this.vw, 1.5);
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
      const alpha = this.physAccumulator / FIXED_DT;
      for (const f of this.fighters) {
        if (!f) continue;
        f.renderX = f.prevX + (f.x - f.prevX) * alpha;
        f.renderY = f.prevY + (f.y - f.prevY) * alpha;
      }
    } else if (this.gameState === 'menu') {
      this._simTime += rawDt;
      this.camX = 640 + Math.sin(this._simTime * 0.4) * 32;
    }

    this._renderFrame();
  }
}

export const ShadowDuelGame = StreetFighterGame;
export const ContraGame = StreetFighterGame;
