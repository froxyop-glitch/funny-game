/** DATM Contra 2D Lobby, Mode Switcher (Campaign / 1v1 Gunfight / Room ID Co-op & Duel), Style & Audio glue. */

import { ContraGame } from './game.js';
import { RoomNetClient } from './net.js';
import { sound } from './sound.js';

const ui = {
  loadingScreen: document.getElementById('loading-screen'),
  loadingBar: document.getElementById('loading-bar'),
  loadingText: document.getElementById('loading-text'),
  loadingVideo: document.getElementById('loading-video'),
  btnVideoPlay: document.getElementById('btn-video-play'),
  btnVideoSound: document.getElementById('btn-video-sound'),
  loadingSeek: document.getElementById('loading-seek'),
  videoTimeLabel: document.getElementById('video-time-label'),
  btnEnterLobby: document.getElementById('btn-enter-lobby'),
  btnMenuIntro: document.getElementById('btn-menu-intro'),
  menuScreen: document.getElementById('menu-screen'),
  pauseScreen: document.getElementById('pause-screen'),
  endScreen: document.getElementById('end-screen'),
  hud: document.getElementById('hud'),

  p1Name: document.getElementById('p1-name'),
  p2Name: document.getElementById('p2-name'),
  p1HpFill: document.getElementById('p1-hp-fill'),
  p1HpTrail: document.getElementById('p1-hp-trail'),
  p2HpFill: document.getElementById('p2-hp-fill'),
  p2HpTrail: document.getElementById('p2-hp-trail'),
  p1Super: document.getElementById('p1-super'),
  p2Super: document.getElementById('p2-super'),
  p1SuperTag: document.getElementById('p1-super-tag'),
  p2SuperTag: document.getElementById('p2-super-tag'),
  p1Dots: document.getElementById('p1-dots'),
  p2Dots: document.getElementById('p2-dots'),
  hudRoundLabel: document.getElementById('hud-round-label'),
  hudTimer: document.getElementById('hud-timer'),
  hudNetPill: document.getElementById('hud-net-pill'),
  comboP1: document.getElementById('combo-p1'),
  comboP2: document.getElementById('combo-p2'),
  centerBanner: document.getElementById('center-banner'),
  toastMsg: document.getElementById('toast-msg'),
  pcHints: document.getElementById('pc-hints'),

  touchControls: document.getElementById('touch-controls'),
  btnTouchToggle: document.getElementById('btn-touch-toggle'),
  joystickZone: document.getElementById('joystick-zone'),
  joystickKnob: document.getElementById('joystick-knob'),
  touchJump: document.getElementById('touch-jump'),
  touchBlock: document.getElementById('touch-block'),
  touchPunch: document.getElementById('touch-punch'),
  touchKick: document.getElementById('touch-kick'),
  touchSpecial: document.getElementById('touch-special'),

  btnPause: document.getElementById('btn-pause'),
  btnResume: document.getElementById('btn-resume'),
  btnQuality: document.getElementById('btn-quality'),
  btnHudSfx: document.getElementById('btn-hud-sfx'),
  btnMenuSfx: document.getElementById('btn-menu-sfx'),
  btnSound: document.getElementById('btn-sound'),
  btnMenuFullscreen: document.getElementById('btn-menu-fullscreen'),
  btnHudFullscreen: document.getElementById('btn-hud-fullscreen'),
  btnPauseFullscreen: document.getElementById('btn-pause-fullscreen'),
  btnMenuLandscape: document.getElementById('btn-menu-landscape'),
  btnHudLandscape: document.getElementById('btn-hud-landscape'),
  btnAuthorGithub: document.getElementById('btn-author-github'),
  btnLoadingAuthor: document.getElementById('btn-loading-author'),
  appStage: document.getElementById('app-stage'),
  btnMenuStyle: document.getElementById('btn-menu-style'),
  btnHudStyle: document.getElementById('btn-hud-style'),
  btnPauseStyle: document.getElementById('btn-pause-style'),
  btnRestart: document.getElementById('btn-restart'),
  btnMainMenu: document.getElementById('btn-mainmenu'),

  endBadge: document.getElementById('end-badge'),
  endTitle: document.getElementById('end-title'),
  endSummary: document.getElementById('end-summary'),
  btnPlayAgain: document.getElementById('btn-play-again'),
  btnEndMenu: document.getElementById('btn-end-menu'),
};

const net = new RoomNetClient();
const canvas = document.getElementById('game-canvas');
const game = new ContraGame(canvas, ui, net);
window.__shadowArena = { game, sound, net };

let selectedChar = 'naruto';
let selectedDiff = 'medium';
let roomGameMode = 'campaign'; // 'campaign' | 'duel'

const wsDot = document.getElementById('ws-dot');
const tabSolo = document.getElementById('tab-solo');
const tabDuel = document.getElementById('tab-duel');
const tabRoom = document.getElementById('tab-room');
const panelSolo = document.getElementById('panel-solo');
const panelDuel = document.getElementById('panel-duel');
const panelRoom = document.getElementById('panel-room');
const roomModeCoop = document.getElementById('room-mode-coop');
const roomModeDuel = document.getElementById('room-mode-duel');
const roomIdleControls = document.getElementById('room-idle-controls');
const roomActiveControls = document.getElementById('room-active-controls');
const lobbyRoomCode = document.getElementById('lobby-room-code');
const lobbySlotText = document.getElementById('lobby-slot-text');
const inviteUrlInput = document.getElementById('invite-url-input');
const lobbyPlayers = document.getElementById('lobby-players');
const roomError = document.getElementById('room-error');
const inputRoomCode = document.getElementById('input-room-code');
const btnRoomStart = document.getElementById('btn-room-start');
const btnRoomHost = document.getElementById('btn-room-host');
const btnRoomJoin = document.getElementById('btn-room-join');

function setModeTab(tab) {
  const mode = tab === 'room' || tab === 'wifi' ? 'room' : tab === 'duel' ? 'duel' : 'solo';
  tabSolo?.classList.toggle('active', mode === 'solo');
  tabDuel?.classList.toggle('active', mode === 'duel');
  tabRoom?.classList.toggle('active', mode === 'room');
  panelSolo?.classList.toggle('hidden', mode !== 'solo');
  panelDuel?.classList.toggle('hidden', mode !== 'duel');
  panelRoom?.classList.toggle('hidden', mode !== 'room');
}

tabSolo?.addEventListener('click', () => {
  sound.playSwitch();
  setModeTab('solo');
});
tabDuel?.addEventListener('click', () => {
  sound.playSwitch();
  setModeTab('duel');
});
tabRoom?.addEventListener('click', () => {
  sound.playSwitch();
  setModeTab('room');
  net.detectCapabilities().catch(() => {});
});

function syncRoomModeButtons() {
  roomModeCoop?.classList.toggle('active', roomGameMode === 'campaign');
  roomModeDuel?.classList.toggle('active', roomGameMode === 'duel');
}

roomModeCoop?.addEventListener('click', () => {
  roomGameMode = 'campaign';
  sound.playSwitch();
  syncRoomModeButtons();
  if (net.roomCode && net.slot === 1) net.setGameMode('campaign');
});

roomModeDuel?.addEventListener('click', () => {
  roomGameMode = 'duel';
  sound.playSwitch();
  syncRoomModeButtons();
  if (net.roomCode && net.slot === 1) net.setGameMode('duel');
});

function showRoomError(msg) {
  if (!roomError) return;
  if (!msg) {
    roomError.classList.add('hidden');
    roomError.textContent = '';
  } else {
    roomError.textContent = msg;
    roomError.classList.remove('hidden');
  }
}

const HERO_META = {
  naruto: { full: 'Naruto Uzumaki', short: 'Naruto' },
  itachi: { full: 'Itachi Uchiha', short: 'Itachi' },
  zyrethia: { full: 'Zyrethia', short: 'Zyrethia' },
  doom: { full: 'Victor Von Doom', short: 'Dr. Doom' },
};

function heroName(id) {
  return (HERO_META[id] || HERO_META.naruto).full;
}

function pickOpponentHero(p1Id) {
  if (p1Id === 'naruto') return 'itachi';
  if (p1Id === 'zyrethia') return 'doom';
  if (p1Id === 'doom') return 'zyrethia';
  return 'naruto';
}

function renderRoomLobby(roomState) {
  if (!roomState) {
    roomIdleControls?.classList.remove('hidden');
    roomActiveControls?.classList.add('hidden');
    return;
  }
  setModeTab('room');
  roomGameMode = roomState.gameMode === 'duel' ? 'duel' : 'campaign';
  syncRoomModeButtons();
  roomIdleControls?.classList.add('hidden');
  roomActiveControls?.classList.remove('hidden');
  if (lobbyRoomCode) lobbyRoomCode.textContent = roomState.code;
  if (lobbySlotText) {
    const modeLabel = roomGameMode === 'duel' ? '1v1 Gunfight' : '2P Co-op Campaign';
    lobbySlotText.textContent = `You are P${net.slot} (${net.slot === 1 ? 'Host' : 'Guest'}) · ${modeLabel}`;
  }
  if (inviteUrlInput) inviteUrlInput.value = `${location.origin}/?room=${roomState.code}`;

  if (lobbyPlayers) {
    const slots = [0, 1].map((idx) => {
      const p = roomState.players[idx];
      if (!p) return `<div class="lobby-slot"><strong>P${idx + 1}:</strong> <span class="muted">Share Room ID…</span></div>`;
      return `<div class="lobby-slot"><strong>P${p.slot}${p.slot === net.slot ? ' (You)' : ''}:</strong> ${heroName(p.charId)}</div>`;
    });
    lobbyPlayers.innerHTML = slots.join('');
  }

  const readyCount = roomState.players.filter(Boolean).length;
  if (btnRoomStart) {
    if (readyCount < 2) {
      btnRoomStart.disabled = true;
      btnRoomStart.textContent = 'Waiting for P2…';
    } else if (net.slot === 1) {
      btnRoomStart.disabled = false;
      btnRoomStart.textContent = roomGameMode === 'duel' ? 'Start 1v1 Gunfight!' : 'Start 2P Contra Co-op!';
    } else {
      btnRoomStart.disabled = true;
      btnRoomStart.textContent = 'Host starting soon…';
    }
  }
}

// Hero selection
document.querySelectorAll('.char-card').forEach((card) => {
  card.addEventListener('click', () => {
    document.querySelectorAll('.char-card').forEach((c) => c.classList.remove('active'));
    card.classList.add('active');
    selectedChar = HERO_META[card.dataset.char] ? card.dataset.char : 'naruto';
    sound.playSwitch();
    if (net.roomCode) {
      net.selectChar(selectedChar);
    }
  });
});

// AI Rank selector
document.querySelectorAll('.diff-btn[data-diff]').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.diff-btn[data-diff]').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    selectedDiff = btn.dataset.diff || 'medium';
    sound.playSwitch();
  });
});

// Start Solo Campaign (Side-Scroller)
document.getElementById('btn-start-solo')?.addEventListener('click', () => {
  tryEnterMobileLandscape();
  game.startMatch({
    mode: 'solo',
    gameMode: 'campaign',
    p1Char: selectedChar,
    p2Char: pickOpponentHero(selectedChar),
    mySlot: 1,
    aiDifficulty: selectedDiff,
  });
});

// Start 1v1 Gunfight Arena vs AI
document.getElementById('btn-start-duel')?.addEventListener('click', () => {
  const cpuChar = pickOpponentHero(selectedChar);
  tryEnterMobileLandscape();
  game.startMatch({
    mode: 'solo',
    gameMode: 'duel',
    p1Char: selectedChar,
    p2Char: cpuChar,
    mySlot: 1,
    aiDifficulty: selectedDiff,
  });
});

// Online Room ID Hosting & Joining
btnRoomHost?.addEventListener('click', async () => {
  showRoomError('');
  btnRoomHost.disabled = true;
  btnRoomHost.textContent = 'Creating Room…';
  try {
    await net.createRoom(selectedChar, 'Host', { gameMode: roomGameMode });
  } catch (err) {
    showRoomError(err.message);
  } finally {
    btnRoomHost.disabled = false;
    btnRoomHost.textContent = 'Create Room ID';
  }
});

btnRoomJoin?.addEventListener('click', async () => {
  const code = (inputRoomCode?.value || '').trim().toUpperCase();
  if (!code) {
    showRoomError('Enter the Room ID shared by Player 1.');
    return;
  }
  showRoomError('');
  btnRoomJoin.disabled = true;
  btnRoomJoin.textContent = 'Joining…';
  try {
    await net.joinRoom(code, selectedChar, 'Guest');
  } catch (err) {
    showRoomError(err.message);
  } finally {
    btnRoomJoin.disabled = false;
    btnRoomJoin.textContent = 'Join Room';
  }
});

inputRoomCode?.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') btnRoomJoin?.click();
});

document.getElementById('btn-copy-code')?.addEventListener('click', async () => {
  const code = lobbyRoomCode?.textContent || '';
  if (!code) return;
  try {
    await navigator.clipboard.writeText(code);
    game.showToast(`Copied Room ID: ${code}`);
  } catch {
    game.showToast(`Room ID: ${code}`);
  }
});

document.getElementById('btn-copy-invite')?.addEventListener('click', async () => {
  if (!inviteUrlInput) return;
  try {
    await navigator.clipboard.writeText(inviteUrlInput.value);
    game.showToast('Copied Room Invite Link!');
  } catch {
    inviteUrlInput.select();
    document.execCommand('copy');
  }
});

btnRoomStart?.addEventListener('click', () => net.startMatch());

document.getElementById('btn-room-leave')?.addEventListener('click', () => {
  net.leaveRoom();
  renderRoomLobby(null);
});

// Room events
net.on('status', ({ connected }) => wsDot?.classList.toggle('online', connected));
net.on('room_created', ({ roomState }) => renderRoomLobby(roomState));
net.on('room_joined', ({ roomState }) => renderRoomLobby(roomState));
net.on('peer_joined', ({ roomState }) => renderRoomLobby(roomState));
net.on('room_state', ({ roomState }) => renderRoomLobby(roomState));
net.on('peer_left', ({ roomState }) => renderRoomLobby(roomState));
net.on('error', ({ reason }) => showRoomError(reason));

net.on('match_start', ({ roomState }) => {
  const p1 = roomState.players[0]?.charId || 'naruto';
  const p2 = roomState.players[1]?.charId || 'itachi';
  const gm = roomState.gameMode === 'duel' ? 'duel' : 'campaign';
  tryEnterMobileLandscape();
  game.startMatch({ mode: 'online', gameMode: gm, p1Char: p1, p2Char: p2, mySlot: net.slot });
});

net.on('rematch_vote', () => game.showToast('Teammate / Opponent wants to Play Again!'));

// Visual Style & Audio Sync
function syncStyleUi() {
  const isRetro = game.shadowStyle === 'shadow';
  const fullLabel = isRetro ? 'Style: Retro 8-Bit CRT' : 'Style: 2D Arcade';
  if (ui.btnMenuStyle) {
    ui.btnMenuStyle.textContent = fullLabel;
    ui.btnMenuStyle.classList.toggle('active', isRetro);
  }
  if (ui.btnPauseStyle) ui.btnPauseStyle.textContent = fullLabel;
  if (ui.btnHudStyle) {
    ui.btnHudStyle.textContent = isRetro ? 'CRT' : '2D HD';
    ui.btnHudStyle.classList.toggle('active', isRetro);
  }
}

[ui.btnMenuStyle, ui.btnHudStyle, ui.btnPauseStyle].forEach((btn) => {
  btn?.addEventListener('click', () => {
    const next = game.toggleShadowStyle();
    sound.playSwitch();
    syncStyleUi();
    game.showToast(next === 'shadow' ? 'Retro 8-Bit CRT Filter!' : 'Full 2D Arcade HD!', 1.3);
  });
});

function syncAudioUi() {
  const sfxOn = sound.sfxEnabled;
  const sfxText = `Auto Contra SFX: ${sfxOn ? 'ON' : 'OFF'}`;

  if (ui.btnHudSfx) {
    ui.btnHudSfx.textContent = `SFX: ${sfxOn ? 'ON' : 'OFF'}`;
    ui.btnHudSfx.classList.toggle('active', sfxOn);
  }
  if (ui.btnMenuSfx) {
    ui.btnMenuSfx.textContent = sfxText;
    ui.btnMenuSfx.classList.toggle('active', sfxOn);
  }
  if (ui.btnSound) ui.btnSound.textContent = sfxText;
}

sound.onChange(syncAudioUi);
syncAudioUi();
syncStyleUi();

[ui.btnMenuSfx, ui.btnHudSfx, ui.btnSound].forEach((btn) => {
  btn?.addEventListener('click', () => {
    const next = sound.toggleSfx();
    sound.unlock();
    if (next) sound.playSwitch();
    game.showToast(`Auto Contra SFX: ${next ? 'ON' : 'OFF'}`, 1.4);
  });
});

[ui.btnAuthorGithub, ui.btnLoadingAuthor].forEach((btn) => {
  btn?.addEventListener('click', () => sound.playSwitch());
});

// PC Fullscreen (Esc)
function getFullscreenElement() {
  return document.fullscreenElement || document.webkitFullscreenElement || null;
}

async function enterFullscreen() {
  const el = document.documentElement;
  try {
    if (el.requestFullscreen) await el.requestFullscreen();
    else if (el.webkitRequestFullscreen) el.webkitRequestFullscreen();
  } catch {
    // Fullscreen requires an active browser user gesture
  }
  return Boolean(getFullscreenElement());
}

async function exitFullscreen() {
  try {
    if (document.exitFullscreen) await document.exitFullscreen();
    else if (document.webkitExitFullscreen) document.webkitExitFullscreen();
  } catch {
    // Ignore
  }
}

async function toggleFullscreen(fromEsc = false) {
  sound.playSwitch();
  if (getFullscreenElement()) {
    await exitFullscreen();
  } else {
    const ok = await enterFullscreen();
    if (ok) {
      game.showToast('Fullscreen ON (Press Esc to exit)', 1.5);
    } else if (fromEsc) {
      game.showToast('Click anywhere or tap Fullscreen (Esc) button to enter fullscreen', 2.0);
    }
  }
  syncFullscreenUi();
}

function syncFullscreenUi() {
  const active = Boolean(getFullscreenElement());
  if (!active) lastFullscreenExitAt = performance.now();
  if (ui.btnMenuFullscreen) {
    ui.btnMenuFullscreen.textContent = `Fullscreen (Esc): ${active ? 'ON' : 'OFF'}`;
    ui.btnMenuFullscreen.classList.toggle('active', active);
  }
  if (ui.btnPauseFullscreen) {
    ui.btnPauseFullscreen.textContent = `Fullscreen (Esc): ${active ? 'ON' : 'OFF'}`;
  }
  if (ui.btnHudFullscreen) {
    ui.btnHudFullscreen.textContent = active ? 'Exit Full' : 'Full';
    ui.btnHudFullscreen.classList.toggle('active', active);
  }
  game.refreshViewport();
}

let lastFullscreenExitAt = 0;

document.addEventListener('fullscreenchange', syncFullscreenUi);
document.addEventListener('webkitfullscreenchange', syncFullscreenUi);

[ui.btnMenuFullscreen, ui.btnHudFullscreen, ui.btnPauseFullscreen].forEach((btn) => {
  btn?.addEventListener('click', () => {
    btn.blur();
    toggleFullscreen(false);
  });
});

window.addEventListener('keydown', (e) => {
  if (e.code !== 'Escape' || e.repeat) return;
  if (performance.now() - lastFullscreenExitAt < 250) return;
  const tag = document.activeElement?.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA') {
    document.activeElement.blur();
  }
  toggleFullscreen(true);
});

// Mobile Landscape View Mode
let landscapeViewEnabled = true;

function isMobileEnvironment() {
  const uaMobile = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
  const coarse = window.matchMedia?.('(pointer: coarse)')?.matches;
  const touchCap = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
  const compactDims = Math.max(window.innerWidth, window.innerHeight) <= 960 && Math.min(window.innerWidth, window.innerHeight) <= 560;
  return Boolean(uaMobile || coarse || (touchCap && compactDims));
}

async function tryEnterMobileLandscape() {
  if (!isMobileEnvironment() || !landscapeViewEnabled) return;
  try {
    if (!getFullscreenElement()) {
      await enterFullscreen();
    }
    if (screen.orientation?.lock) {
      await screen.orientation.lock('landscape');
    }
  } catch {
    // Fallback handled by rotated landscape stage
  }
  syncMobileLandscapeUi();
}

function syncMobileLandscapeUi() {
  const mobile = isMobileEnvironment();
  const isPortrait = window.innerHeight > window.innerWidth;
  const useRotatedStage = Boolean(mobile && landscapeViewEnabled && isPortrait);

  if (ui.appStage) {
    ui.appStage.classList.toggle('landscape-rotated', useRotatedStage);
  }
  document.body.classList.toggle('mobile-landscape-active', Boolean(mobile && landscapeViewEnabled));

  if (mobile && !game.input.touchVisible) {
    game.input.touchVisible = true;
    game.input.syncTouchVisibility();
  }

  if (ui.btnMenuLandscape) {
    ui.btnMenuLandscape.classList.toggle('hidden', !mobile);
    ui.btnMenuLandscape.textContent = `Landscape View: ${landscapeViewEnabled ? 'ON' : 'OFF'}`;
    ui.btnMenuLandscape.classList.toggle('active', landscapeViewEnabled);
  }
  if (ui.btnHudLandscape) {
    ui.btnHudLandscape.classList.toggle('hidden', !mobile);
    ui.btnHudLandscape.textContent = landscapeViewEnabled ? 'Land: ON' : 'Land: OFF';
    ui.btnHudLandscape.classList.toggle('active', landscapeViewEnabled);
  }

  game.refreshViewport();
}

[ui.btnMenuLandscape, ui.btnHudLandscape].forEach((btn) => {
  btn?.addEventListener('click', () => {
    landscapeViewEnabled = !landscapeViewEnabled;
    sound.playSwitch();
    if (landscapeViewEnabled) tryEnterMobileLandscape();
    syncMobileLandscapeUi();
    game.showToast(landscapeViewEnabled ? 'Landscape View Mode ON' : 'Portrait Auto View', 1.4);
  });
});

window.addEventListener('resize', syncMobileLandscapeUi);
window.addEventListener('orientationchange', syncMobileLandscapeUi);
syncFullscreenUi();
syncMobileLandscapeUi();

// HUD, Pause & End Screen buttons
ui.btnTouchToggle?.addEventListener('click', () => game.input.toggleTouchControls());
ui.btnPause?.addEventListener('click', () => {
  if (game.mode === 'wifi') game.backToMenu();
  else game.pause();
});
ui.btnResume?.addEventListener('click', () => game.resume());
ui.btnQuality?.addEventListener('click', () => game.toggleQuality());
ui.btnRestart?.addEventListener('click', () => {
  const p1 = game.fighters[0]?.charId || selectedChar;
  const p2 = game.fighters[1]?.charId || pickOpponentHero(p1);
  game.startMatch({ mode: game.mode, gameMode: game.gameMode, p1Char: p1, p2Char: p2, mySlot: game.mySlot, aiDifficulty: selectedDiff });
});
ui.btnMainMenu?.addEventListener('click', () => {
  game.backToMenu();
  renderRoomLobby(null);
});
ui.btnPlayAgain?.addEventListener('click', () => {
  if (game.mode === 'wifi' || game.mode === 'online') {
    net.sendRematch();
    ui.btnPlayAgain.disabled = true;
    ui.btnPlayAgain.textContent = 'Waiting for peer…';
  } else {
    const p1 = game.fighters[0]?.charId || selectedChar;
    const p2 = game.fighters[1]?.charId || pickOpponentHero(p1);
    game.startMatch({ mode: 'solo', gameMode: game.gameMode, p1Char: p1, p2Char: p2, mySlot: 1, aiDifficulty: selectedDiff });
  }
});
ui.btnEndMenu?.addEventListener('click', () => {
  game.backToMenu();
  renderRoomLobby(null);
});

// Interactive Video Loading Intro Controls
let introAutoDismissed = false;
let assetsAreReady = false;
let introReplayMode = false;

function formatVideoTime(sec) {
  const s = Math.max(0, Math.floor(sec || 0));
  const m = Math.floor(s / 60);
  const r = String(s % 60).padStart(2, '0');
  return `${m}:${r}`;
}

function syncIntroVideoControls() {
  const vid = ui.loadingVideo;
  if (!vid) return;
  if (ui.btnVideoPlay) {
    ui.btnVideoPlay.textContent = vid.paused ? '▶ Play' : '⏸ Pause';
    ui.btnVideoPlay.classList.toggle('active', !vid.paused);
  }
  if (ui.btnVideoSound) {
    ui.btnVideoSound.textContent = vid.muted ? '🔇 Unmute Sound' : '🔊 Sound ON';
    ui.btnVideoSound.classList.toggle('active', !vid.muted);
  }
}

function enterLobbyFromIntro() {
  introAutoDismissed = true;
  if (ui.loadingVideo) {
    ui.loadingVideo.muted = true;
    ui.loadingVideo.pause();
  }
  syncIntroVideoControls();
  ui.loadingScreen?.classList.add('hidden');
  ui.menuScreen?.classList.remove('hidden');
  game.refreshViewport();
  sound.unlock();
  tryEnterMobileLandscape();
}

function openIntroReplay() {
  introReplayMode = true;
  ui.menuScreen?.classList.add('hidden');
  ui.loadingScreen?.classList.remove('hidden');
  if (ui.loadingVideo) {
    ui.loadingVideo.loop = true;
    ui.loadingVideo.currentTime = 0;
    ui.loadingVideo.play().catch(() => {});
  }
  if (ui.btnEnterLobby && assetsAreReady) {
    ui.btnEnterLobby.disabled = false;
    ui.btnEnterLobby.textContent = 'BACK TO LOBBY →';
  }
  syncIntroVideoControls();
}

if (ui.loadingVideo) {
  const vid = ui.loadingVideo;
  const updateSeekUi = () => {
    const dur = Number.isFinite(vid.duration) && vid.duration > 0 ? vid.duration : 25;
    if (ui.loadingSeek) {
      ui.loadingSeek.value = String((vid.currentTime / dur) * 100);
    }
    if (ui.videoTimeLabel) {
      ui.videoTimeLabel.textContent = `${formatVideoTime(vid.currentTime)} / ${formatVideoTime(dur)}`;
    }
  };

  vid.addEventListener('timeupdate', updateSeekUi);
  vid.addEventListener('loadedmetadata', updateSeekUi);
  vid.addEventListener('play', syncIntroVideoControls);
  vid.addEventListener('pause', syncIntroVideoControls);
  vid.addEventListener('volumechange', syncIntroVideoControls);

  vid.addEventListener('ended', () => {
    if (assetsAreReady && !introReplayMode && !introAutoDismissed) {
      enterLobbyFromIntro();
    }
  });

  vid.addEventListener('click', () => {
    sound.unlock();
    if (vid.muted) {
      vid.muted = false;
      if (vid.paused) vid.play().catch(() => {});
    } else if (vid.paused) {
      vid.play().catch(() => {});
    } else {
      vid.pause();
    }
    syncIntroVideoControls();
  });
}

ui.btnVideoPlay?.addEventListener('click', () => {
  const vid = ui.loadingVideo;
  if (!vid) return;
  sound.unlock();
  if (vid.paused) vid.play().catch(() => {});
  else vid.pause();
  syncIntroVideoControls();
});

ui.btnVideoSound?.addEventListener('click', () => {
  const vid = ui.loadingVideo;
  if (!vid) return;
  sound.unlock();
  vid.muted = !vid.muted;
  if (!vid.muted && vid.paused) vid.play().catch(() => {});
  syncIntroVideoControls();
});

ui.loadingSeek?.addEventListener('input', () => {
  const vid = ui.loadingVideo;
  if (!vid) return;
  const dur = Number.isFinite(vid.duration) && vid.duration > 0 ? vid.duration : 25;
  vid.currentTime = (Number(ui.loadingSeek.value) / 100) * dur;
});

ui.btnEnterLobby?.addEventListener('click', () => {
  sound.playSwitch();
  enterLobbyFromIntro();
});

ui.btnMenuIntro?.addEventListener('click', () => {
  sound.playSwitch();
  openIntroReplay();
});

syncIntroVideoControls();

ui.onReady = () => {
  assetsAreReady = true;
  if (ui.btnEnterLobby) {
    ui.btnEnterLobby.disabled = false;
    ui.btnEnterLobby.textContent = introReplayMode ? 'BACK TO LOBBY →' : 'ENTER CONTRA ARENA →';
  }
  const hasAutoRoom = Boolean(new URLSearchParams(location.search).get('room'));
  if (hasAutoRoom) {
    enterLobbyFromIntro();
  }
};

(async () => {
  await net.connect().catch(() => {});

  const params = new URLSearchParams(location.search);
  const autoRoom = params.get('room');
  if (autoRoom && inputRoomCode) {
    setModeTab('room');
    inputRoomCode.value = autoRoom.toUpperCase();
    net.joinRoom(autoRoom, 'auto', 'Challenger').catch((err) => showRoomError(err.message));
  }
})();

game.loadAssets().catch((err) => {
  console.error(err);
  if (ui.loadingText) ui.loadingText.textContent = `Load error: ${err.message}`;
});
