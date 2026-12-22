/** Shadow Arena Lobby, Mode Tabs (Solo AI / 1v1 Wi-Fi), Style & Audio glue. */

import { ShadowDuelGame } from './game.js';
import { LanNetClient } from './net.js';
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
  btnBgm: document.getElementById('btn-bgm'),
  btnHudBgm: document.getElementById('btn-hud-bgm'),
  btnMenuBgm: document.getElementById('btn-menu-bgm'),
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

const net = new LanNetClient();
const canvas = document.getElementById('game-canvas');
const game = new ShadowDuelGame(canvas, ui, net);

let selectedChar = 'naruto';
let selectedDiff = 'medium';
let primaryLanOrigin = location.origin;

const wsDot = document.getElementById('ws-dot');
const lanIpLabel = document.getElementById('lan-ip-label');
const tabSolo = document.getElementById('tab-solo');
const tabWifi = document.getElementById('tab-wifi');
const panelSolo = document.getElementById('panel-solo');
const panelWifi = document.getElementById('panel-wifi');
const wifiIdleControls = document.getElementById('wifi-idle-controls');
const wifiRoomControls = document.getElementById('wifi-room-controls');
const lobbyRoomCode = document.getElementById('lobby-room-code');
const lobbySlotText = document.getElementById('lobby-slot-text');
const inviteUrlInput = document.getElementById('invite-url-input');
const lobbyPlayers = document.getElementById('lobby-players');
const openRoomsList = document.getElementById('open-rooms-list');
const wifiError = document.getElementById('wifi-error');
const inputRoomCode = document.getElementById('input-room-code');
const btnWifiStart = document.getElementById('btn-wifi-start');

function setModeTab(tab) {
  const isWifi = tab === 'wifi';
  tabSolo?.classList.toggle('active', !isWifi);
  tabWifi?.classList.toggle('active', isWifi);
  panelSolo?.classList.toggle('hidden', isWifi);
  panelWifi?.classList.toggle('hidden', !isWifi);
}

tabSolo?.addEventListener('click', () => {
  sound.playSwitch();
  setModeTab('solo');
});
tabWifi?.addEventListener('click', () => {
  sound.playSwitch();
  setModeTab('wifi');
  net.listRooms().catch(() => {});
});

function showWifiError(msg) {
  if (!wifiError) return;
  if (!msg) {
    wifiError.classList.add('hidden');
    wifiError.textContent = '';
  } else {
    wifiError.textContent = msg;
    wifiError.classList.remove('hidden');
  }
}

function heroName(id) {
  return id === 'itachi' ? 'Itachi Uchiha' : 'Naruto Uzumaki';
}

function renderOpenRooms(rooms) {
  if (!openRoomsList) return;
  if (!rooms || rooms.length === 0) {
    openRoomsList.innerHTML = '<span class="muted">No active rooms yet — tap Host 1v1 Room!</span>';
    return;
  }
  openRoomsList.innerHTML = '';
  for (const r of rooms) {
    const btn = document.createElement('button');
    btn.className = 'room-chip';
    const hName = r.hostChar === 'itachi' ? 'Itachi' : 'Naruto';
    btn.textContent = r.count >= 2 ? `Room ${r.code} (Full)` : `Join ${r.code} · ${hName} (${r.count}/2)`;
    btn.disabled = r.count >= 2;
    btn.addEventListener('click', () => {
      showWifiError('');
      net.joinRoom(r.code, selectedChar, 'Mobile/LAN').catch((err) => showWifiError(err.message));
    });
    openRoomsList.appendChild(btn);
  }
}

function renderRoomLobby(roomState) {
  if (!roomState) {
    wifiIdleControls?.classList.remove('hidden');
    wifiRoomControls?.classList.add('hidden');
    return;
  }
  setModeTab('wifi');
  wifiIdleControls?.classList.add('hidden');
  wifiRoomControls?.classList.remove('hidden');
  if (lobbyRoomCode) lobbyRoomCode.textContent = roomState.code;
  if (lobbySlotText) lobbySlotText.textContent = net.slot === 1 ? 'You are P1 (Host)' : 'You are P2 (Guest)';
  if (inviteUrlInput) inviteUrlInput.value = `${primaryLanOrigin}/?room=${roomState.code}`;

  if (lobbyPlayers) {
    const slots = [0, 1].map((idx) => {
      const p = roomState.players[idx];
      if (!p) return `<div class="lobby-slot"><strong>P${idx + 1}:</strong> <span class="muted">Waiting on Wi-Fi…</span></div>`;
      return `<div class="lobby-slot"><strong>P${p.slot}${p.slot === net.slot ? ' (You)' : ''}:</strong> ${heroName(p.charId)}</div>`;
    });
    lobbyPlayers.innerHTML = slots.join('');
  }

  const readyCount = roomState.players.filter(Boolean).length;
  if (btnWifiStart) {
    if (readyCount < 2) {
      btnWifiStart.disabled = true;
      btnWifiStart.textContent = 'Waiting for P2…';
    } else if (net.slot === 1) {
      btnWifiStart.disabled = false;
      btnWifiStart.textContent = 'Start 1v1 Fight!';
    } else {
      btnWifiStart.disabled = true;
      btnWifiStart.textContent = 'Host starting soon…';
    }
  }
}

// Hero cards
document.querySelectorAll('.char-card').forEach((card) => {
  card.addEventListener('click', () => {
    document.querySelectorAll('.char-card').forEach((c) => c.classList.remove('active'));
    card.classList.add('active');
    selectedChar = card.dataset.char === 'itachi' ? 'itachi' : 'naruto';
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
  const cpuChar = selectedChar === 'naruto' ? 'itachi' : 'naruto';
  game.startMatch({ mode: 'solo', p1Char: selectedChar, p2Char: cpuChar, mySlot: 1, aiDifficulty: selectedDiff });
});

// Wi-Fi 1v1 actions
document.getElementById('btn-wifi-host')?.addEventListener('click', () => {
  showWifiError('');
  net.createRoom(selectedChar, 'Host').catch((err) => showWifiError(err.message));
});

document.getElementById('btn-wifi-join')?.addEventListener('click', () => {
  const code = (inputRoomCode?.value || '').trim().toUpperCase();
  if (!code) {
    showWifiError('Enter a 4-letter Room Code or tap an Open Room below.');
    return;
  }
  showWifiError('');
  net.joinRoom(code, selectedChar, 'Guest').catch((err) => showWifiError(err.message));
});

document.getElementById('btn-refresh-rooms')?.addEventListener('click', () => {
  net.listRooms().catch(() => {});
});

document.getElementById('btn-copy-invite')?.addEventListener('click', async () => {
  if (!inviteUrlInput) return;
  try {
    await navigator.clipboard.writeText(inviteUrlInput.value);
    game.showToast('Copied Wi-Fi Invite URL!');
  } catch {
    inviteUrlInput.select();
    document.execCommand('copy');
  }
});

btnWifiStart?.addEventListener('click', () => net.startMatch());

document.getElementById('btn-wifi-leave')?.addEventListener('click', () => {
  net.leaveRoom();
  renderRoomLobby(null);
});

// WebSocket lifecycle events
net.on('status', ({ connected }) => wsDot?.classList.toggle('online', connected));
net.on('hello', ({ rooms }) => renderOpenRooms(rooms));
net.on('room_list', ({ rooms }) => renderOpenRooms(rooms));
net.on('room_created', ({ roomState }) => renderRoomLobby(roomState));
net.on('room_joined', ({ roomState }) => renderRoomLobby(roomState));
net.on('peer_joined', ({ roomState }) => renderRoomLobby(roomState));
net.on('room_state', ({ roomState }) => renderRoomLobby(roomState));
net.on('peer_left', ({ roomState }) => renderRoomLobby(roomState));
net.on('error', ({ reason }) => showWifiError(reason));

net.on('match_start', ({ roomState }) => {
  const p1 = roomState.players[0]?.charId || 'naruto';
  const p2 = roomState.players[1]?.charId || 'itachi';
  game.startMatch({ mode: 'wifi', p1Char: p1, p2Char: p2, mySlot: net.slot });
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
  const bgmOn = sound.bgmEnabled;
  const sfxOn = sound.sfxEnabled;
  const bgmText = `Music: ${bgmOn ? 'ON' : 'OFF'}`;
  const sfxText = `Fight SFX: ${sfxOn ? 'ON' : 'OFF'}`;

  if (ui.btnMenuBgm) {
    ui.btnMenuBgm.textContent = bgmText;
    ui.btnMenuBgm.classList.toggle('active', bgmOn);
  }
  if (ui.btnHudBgm) {
    ui.btnHudBgm.textContent = bgmText;
    ui.btnHudBgm.classList.toggle('active', bgmOn);
  }
  if (ui.btnBgm) ui.btnBgm.textContent = bgmText;

  if (ui.btnMenuSfx) {
    ui.btnMenuSfx.textContent = sfxText;
    ui.btnMenuSfx.classList.toggle('active', sfxOn);
  }
  if (ui.btnSound) ui.btnSound.textContent = sfxText;
}

sound.onChange(syncAudioUi);
syncAudioUi();
syncStyleUi();

[ui.btnMenuBgm, ui.btnHudBgm, ui.btnBgm].forEach((btn) => {
  btn?.addEventListener('click', () => {
    const next = sound.toggleBgm();
    sound.unlock();
    game.showToast(`Background Music: ${next ? 'ON' : 'OFF'}`, 1.4);
  });
});

[ui.btnMenuSfx, ui.btnSound].forEach((btn) => {
  btn?.addEventListener('click', () => {
    const next = sound.toggleSfx();
    sound.unlock();
    if (next) sound.playSwitch();
  });
});

window.addEventListener('keydown', (e) => {
  if (e.repeat || document.activeElement?.tagName === 'INPUT') return;
  if (e.code === 'KeyM') {
    const next = sound.toggleBgm();
    sound.unlock();
    game.showToast(`Background Music: ${next ? 'ON' : 'OFF'}`, 1.4);
  }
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
  const p2 = game.fighters[1]?.charId || (p1 === 'naruto' ? 'itachi' : 'naruto');
  game.startMatch({ mode: game.mode, p1Char: p1, p2Char: p2, mySlot: game.mySlot, aiDifficulty: selectedDiff });
});
ui.btnMainMenu?.addEventListener('click', () => {
  game.backToMenu();
  renderRoomLobby(null);
});
ui.btnPlayAgain?.addEventListener('click', () => {
  if (game.mode === 'wifi') {
    net.sendRematch();
    ui.btnPlayAgain.disabled = true;
    ui.btnPlayAgain.textContent = 'Waiting for opponent…';
  } else {
    const p1 = game.fighters[0]?.charId || selectedChar;
    const p2 = game.fighters[1]?.charId || (p1 === 'naruto' ? 'itachi' : 'naruto');
    game.startMatch({ mode: 'solo', p1Char: p1, p2Char: p2, mySlot: 1, aiDifficulty: selectedDiff });
  }
});
ui.btnEndMenu?.addEventListener('click', () => {
  game.backToMenu();
  renderRoomLobby(null);
});

// Initialize LAN info, WS connection, and auto-join ?room=CODE links
(async () => {
  const info = await net.fetchLanInfo();
  if (info?.primaryUrl) {
    primaryLanOrigin = info.primaryUrl;
    if (lanIpLabel) lanIpLabel.textContent = info.primaryUrl;
  }
  await net.connect().catch(() => {});

  const params = new URLSearchParams(location.search);
  const autoRoom = params.get('room');
  if (autoRoom && inputRoomCode) {
    setModeTab('wifi');
    inputRoomCode.value = autoRoom.toUpperCase();
    net.joinRoom(autoRoom, 'auto', 'Wi-Fi Player').catch((err) => showWifiError(err.message));
  }
})();

game.loadAssets().catch((err) => {
  console.error(err);
  if (ui.loadingText) ui.loadingText.textContent = `Load error: ${err.message}`;
});
