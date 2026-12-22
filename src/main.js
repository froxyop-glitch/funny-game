/** Shadow Arena Lobby, Mode Tabs (Solo AI / 1v1 Room ID), Style & Audio glue. */

import { ShadowDuelGame } from './game.js';
import { RoomNetClient } from './net.js';
import { sound } from './sound.js';

const ui = {
  loadingScreen: document.getElementById('loading-screen'),
  loadingBar: document.getElementById('loading-bar'),
  loadingText: document.getElementById('loading-text'),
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
const game = new ShadowDuelGame(canvas, ui, net);
window.__shadowArena = { game, sound, net };

let selectedChar = 'naruto';
let selectedDiff = 'medium';

const wsDot = document.getElementById('ws-dot');
const tabSolo = document.getElementById('tab-solo');
const tabRoom = document.getElementById('tab-room');
const panelSolo = document.getElementById('panel-solo');
const panelRoom = document.getElementById('panel-room');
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
  const isRoom = tab === 'room' || tab === 'wifi';
  tabSolo?.classList.toggle('active', !isRoom);
  tabRoom?.classList.toggle('active', isRoom);
  panelSolo?.classList.toggle('hidden', isRoom);
  panelRoom?.classList.toggle('hidden', !isRoom);
}

tabSolo?.addEventListener('click', () => {
  sound.playSwitch();
  setModeTab('solo');
});
tabRoom?.addEventListener('click', () => {
  sound.playSwitch();
  setModeTab('room');
  net.detectCapabilities().catch(() => {});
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

function heroShort(id) {
  return (HERO_META[id] || HERO_META.naruto).short;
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
  roomIdleControls?.classList.add('hidden');
  roomActiveControls?.classList.remove('hidden');
  if (lobbyRoomCode) lobbyRoomCode.textContent = roomState.code;
  if (lobbySlotText) lobbySlotText.textContent = net.slot === 1 ? 'You are P1 (Host)' : 'You are P2 (Guest)';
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
      btnRoomStart.textContent = 'Start 1v1 Fight!';
    } else {
      btnRoomStart.disabled = true;
      btnRoomStart.textContent = 'Host starting soon…';
    }
  }
}

// Hero cards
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

// AI Rank buttons
document.querySelectorAll('.diff-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.diff-btn').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    selectedDiff = btn.dataset.diff || 'medium';
    sound.playSwitch();
  });
});

// Start Solo Arena
document.getElementById('btn-start-solo')?.addEventListener('click', () => {
  const cpuChar = pickOpponentHero(selectedChar);
  game.startMatch({ mode: 'solo', p1Char: selectedChar, p2Char: cpuChar, mySlot: 1, aiDifficulty: selectedDiff });
});

// Online Room ID 1v1 actions
btnRoomHost?.addEventListener('click', async () => {
  showRoomError('');
  btnRoomHost.disabled = true;
  btnRoomHost.textContent = 'Creating Room…';
  try {
    await net.createRoom(selectedChar, 'Host');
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

// Room connection & signaling lifecycle events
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
  game.startMatch({ mode: 'online', p1Char: p1, p2Char: p2, mySlot: net.slot });
});

net.on('rematch_vote', () => game.showToast('Opponent wants a Rematch!'));

// Visual Style & Audio Sync
function syncStyleUi() {
  const isShadow = game.shadowStyle === 'shadow';
  const fullLabel = isShadow ? 'Style: Shadow Silhouette' : 'Style: 3D Heroes';
  if (ui.btnMenuStyle) {
    ui.btnMenuStyle.textContent = fullLabel;
    ui.btnMenuStyle.classList.toggle('active', isShadow);
  }
  if (ui.btnPauseStyle) ui.btnPauseStyle.textContent = fullLabel;
  if (ui.btnHudStyle) {
    ui.btnHudStyle.textContent = isShadow ? 'Shadow' : '3D';
    ui.btnHudStyle.classList.toggle('active', isShadow);
  }
}

[ui.btnMenuStyle, ui.btnHudStyle, ui.btnPauseStyle].forEach((btn) => {
  btn?.addEventListener('click', () => {
    const next = game.toggleShadowStyle();
    sound.playSwitch();
    syncStyleUi();
    game.showToast(next === 'shadow' ? 'Shadow Silhouette Style!' : 'Full 3D Heroes Style!', 1.3);
  });
});

function syncAudioUi() {
  const sfxOn = sound.sfxEnabled;
  const sfxText = `Auto Fight SFX: ${sfxOn ? 'ON' : 'OFF'}`;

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
    game.showToast(`Auto Character SFX: ${next ? 'ON' : 'OFF'}`, 1.4);
  });
});

// HUD, Pause, End buttons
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
  game.startMatch({ mode: game.mode, p1Char: p1, p2Char: p2, mySlot: game.mySlot, aiDifficulty: selectedDiff });
});
ui.btnMainMenu?.addEventListener('click', () => {
  game.backToMenu();
  renderRoomLobby(null);
});
ui.btnPlayAgain?.addEventListener('click', () => {
  if (game.mode === 'wifi' || game.mode === 'online') {
    net.sendRematch();
    ui.btnPlayAgain.disabled = true;
    ui.btnPlayAgain.textContent = 'Waiting for opponent…';
  } else {
    const p1 = game.fighters[0]?.charId || selectedChar;
    const p2 = game.fighters[1]?.charId || pickOpponentHero(p1);
    game.startMatch({ mode: 'solo', p1Char: p1, p2Char: p2, mySlot: 1, aiDifficulty: selectedDiff });
  }
});
ui.btnEndMenu?.addEventListener('click', () => {
  game.backToMenu();
  renderRoomLobby(null);
});

// Initialize room capability detection and auto-join ?room=CODE links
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
