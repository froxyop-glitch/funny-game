/**
 * Cross-Network 1v1 Multiplayer Client using Room IDs.
 * - Primary: PeerJS WebRTC DataChannel (works across different networks, mobile data, Netlify static hosting).
 * - Automatic Fallback / Local Co-Host: Node /ws WebSocket when served via `node server.js`.
 */

const PEER_PREFIX = 'sa-datm-room-v1-';
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const ICE_SERVERS = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  { urls: 'stun:global.stun.twilio.com:3478' },
];
const VALID_HEROES = new Set(['naruto', 'itachi', 'zyrethia', 'doom']);

function makeRoomId(len = 5) {
  let out = '';
  for (let i = 0; i < len; i++) {
    out += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
  }
  return out;
}

function parseRoomCode(raw) {
  const s = String(raw || '').trim();
  const qMatch = /[?&]room=([A-Za-z0-9_-]+)/i.exec(s);
  const extracted = qMatch ? qMatch[1] : s;
  return extracted.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 12);
}

function normHero(id, fallback = 'naruto') {
  return VALID_HEROES.has(id) ? id : fallback;
}

export class RoomNetClient {
  constructor() {
    this.ws = null;
    this.hasLocalWs = false;
    this.peer = null;
    this.guestConn = null;
    this.hostConn = null;
    this.transport = null; // 'p2p' | 'ws'
    this.connected = false;
    this.roomCode = null;
    this.slot = 0; // 1 = Host (P1), 2 = Guest (P2)
    this.pingMs = 0;
    this.roomState = null;
    this.handlers = new Map();
    this._pingTimer = null;
    this._serverInfoChecked = false;
  }

  on(type, fn) {
    if (!this.handlers.has(type)) this.handlers.set(type, new Set());
    this.handlers.get(type).add(fn);
    return () => this.handlers.get(type)?.delete(fn);
  }

  _emit(type, data) {
    const set = this.handlers.get(type);
    if (!set) return;
    for (const fn of set) fn(data);
  }

  async detectCapabilities() {
    if (this._serverInfoChecked) return { hasWs: this.hasLocalWs, p2pReady: Boolean(window.Peer) };
    this._serverInfoChecked = true;
    try {
      const res = await fetch('./api/lan-info', { cache: 'no-store' });
      if (res.ok) {
        const json = await res.json();
        this.hasLocalWs = Boolean(json && (json.hasWs || json.port));
      }
    } catch {
      this.hasLocalWs = false;
    }
    this._emit('status', { connected: Boolean(window.Peer || this.hasLocalWs) });
    return { hasWs: this.hasLocalWs, p2pReady: Boolean(window.Peer) };
  }

  // Compatibility alias for existing init calls
  async fetchLanInfo() {
    return this.detectCapabilities();
  }

  _connectLocalWs() {
    if (!this.hasLocalWs) return Promise.reject(new Error('Local WebSocket server not present'));
    if (this.ws && this.ws.readyState === WebSocket.OPEN) return Promise.resolve();
    if (this.ws && this.ws.readyState === WebSocket.CONNECTING) {
      return new Promise((resolve, reject) => {
        const ws = this.ws;
        ws.addEventListener('open', () => resolve(), { once: true });
        ws.addEventListener('error', () => reject(new Error('WebSocket failed')), { once: true });
      });
    }

    const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = `${proto}//${location.host}/ws`;
    return new Promise((resolve, reject) => {
      const ws = new WebSocket(url);
      this.ws = ws;
      let settled = false;

      ws.addEventListener('open', () => {
        if (this.transport === 'ws') this.connected = true;
        settled = true;
        this._emit('status', { connected: true });
        resolve();
      });

      ws.addEventListener('message', (ev) => {
        let msg = null;
        try {
          msg = JSON.parse(ev.data);
        } catch {
          return;
        }
        if (!msg || typeof msg.type !== 'string') return;
        if (this.transport === 'p2p') {
          // Ignore duplicate WS room_created, but accept a local WS guest if P2P has no guest yet
          if (msg.type === 'peer_joined' && !this.guestConn && msg.roomState) {
            this._destroyP2P();
            this.transport = 'ws';
            this.connected = true;
            this.roomCode = msg.roomState.code;
            this.slot = 1;
            this.roomState = msg.roomState;
            this._startPing();
            this._emit('peer_joined', msg);
          }
          return;
        }
        if (msg.type === 'pong' && typeof msg.t === 'number') {
          this.pingMs = Math.max(1, Math.round(performance.now() - msg.t));
          this._emit('ping', this.pingMs);
          return;
        }
        if (msg.type === 'room_created' || msg.type === 'room_joined') {
          this.transport = 'ws';
          this.connected = true;
          this.roomCode = msg.code;
          this.slot = msg.slot;
          this.roomState = msg.roomState;
          this._startPing();
        }
        if (msg.type === 'room_state' || msg.type === 'peer_joined' || msg.type === 'match_start') {
          if (msg.roomState) this.roomState = msg.roomState;
        }
        if (msg.type === 'peer_left') {
          if (msg.newSlot) this.slot = msg.newSlot;
          if (msg.roomState) this.roomState = msg.roomState;
        }
        this._emit(msg.type, msg);
      });

      ws.addEventListener('close', () => {
        if (this.transport === 'ws') {
          this.connected = false;
          this._stopPing();
        }
        if (!settled) {
          settled = true;
          reject(new Error('WebSocket closed'));
        }
      });

      ws.addEventListener('error', () => {
        if (!settled) {
          settled = true;
          reject(new Error('WebSocket error'));
        }
      });
    });
  }

  async connect() {
    await this.detectCapabilities();
    if (this.hasLocalWs) {
      await this._connectLocalWs().catch(() => {});
    }
  }

  _destroyP2P() {
    this._stopPing();
    try {
      this.guestConn?.close();
    } catch {}
    try {
      this.hostConn?.close();
    } catch {}
    try {
      this.peer?.destroy();
    } catch {}
    this.guestConn = null;
    this.hostConn = null;
    this.peer = null;
  }

  _startPing() {
    this._stopPing();
    this._pingTimer = setInterval(() => {
      this.send({ type: 'ping', t: performance.now() });
    }, 2200);
  }

  _stopPing() {
    if (this._pingTimer) {
      clearInterval(this._pingTimer);
      this._pingTimer = null;
    }
  }

  _openHostPeer(code) {
    return new Promise((resolve, reject) => {
      if (!window.Peer) {
        reject(new Error('PeerJS WebRTC library not loaded'));
        return;
      }
      const peer = new window.Peer(`${PEER_PREFIX}${code}`, {
        debug: 0,
        config: { iceServers: ICE_SERVERS },
      });
      let opened = false;
      const timer = setTimeout(() => {
        if (!opened) {
          try {
            peer.destroy();
          } catch {}
          reject(new Error('Signaling timeout'));
        }
      }, 4500);

      peer.on('open', () => {
        opened = true;
        clearTimeout(timer);
        resolve(peer);
      });

      peer.on('error', (err) => {
        if (!opened) {
          clearTimeout(timer);
          try {
            peer.destroy();
          } catch {}
          reject(err || new Error('PeerJS error'));
        } else {
          this._emit('status', { connected: false });
        }
      });
    });
  }

  _bindHostPeerEvents(peer) {
    peer.on('connection', (conn) => {
      conn.on('data', (msg) => {
        if (!msg || typeof msg.type !== 'string') return;

        if (msg.type === 'ping') {
          try {
            conn.send({ type: 'pong', t: msg.t });
          } catch {}
          return;
        }
        if (msg.type === 'pong' && typeof msg.t === 'number') {
          this.pingMs = Math.max(1, Math.round(performance.now() - msg.t));
          this._emit('ping', this.pingMs);
          return;
        }

        if (msg.type === 'join_room') {
          if (this.guestConn && this.guestConn !== conn && this.guestConn.open) {
            try {
              conn.send({ type: 'error', reason: `Room "${this.roomCode}" already has 2 fighters.` });
              setTimeout(() => conn.close(), 150);
            } catch {}
            return;
          }
          // Close WS lobby placeholder so a 3rd LAN player cannot hijack slot 2
          if (this.ws && this.ws.readyState === WebSocket.OPEN) {
            try {
              this.ws.send(JSON.stringify({ type: 'leave_room' }));
            } catch {}
          }
          this.transport = 'p2p';
          this.connected = true;
          this.guestConn = conn;
          const hostChar = this.roomState.players[0]?.charId || 'naruto';
          const guestChar = normHero(msg.charId, hostChar === 'naruto' ? 'itachi' : 'naruto');
          this.roomState.players[1] = {
            slot: 2,
            charId: guestChar,
            name: String(msg.name || 'Challenger').slice(0, 20),
            rematch: false,
          };
          this._startPing();
          try {
            conn.send({
              type: 'room_joined',
              code: this.roomCode,
              slot: 2,
              roomState: this.roomState,
            });
          } catch {}
          this._emit('peer_joined', { roomState: this.roomState });
          return;
        }

        if (conn !== this.guestConn) return;

        if (msg.type === 'select_char') {
          if (!this.roomState?.players[1]) return;
          this.roomState.players[1].charId = normHero(msg.charId, this.roomState.players[1].charId);
          try {
            conn.send({ type: 'room_state', roomState: this.roomState });
          } catch {}
          this._emit('room_state', { roomState: this.roomState });
          return;
        }

        if (msg.type === 'leave_room') {
          this._handleGuestDisconnected();
          return;
        }

        if (msg.type === 'rematch') {
          if (!this.roomState?.players[0] || !this.roomState?.players[1]) return;
          this.roomState.players[1].rematch = true;
          this._emit('rematch_vote', { slot: 2 });
          if (this.roomState.players[0].rematch && this.roomState.players[1].rematch) {
            this._triggerHostStartMatch();
          }
          return;
        }

        if (
          msg.type === 'state' ||
          msg.type === 'shoot_event' ||
          msg.type === 'special_event' ||
          msg.type === 'enemy_hit' ||
          msg.type === 'pickup_spawn' ||
          msg.type === 'pickup_take' ||
          msg.type === 'coop_sync' ||
          msg.type === 'hit_attempt' ||
          msg.type === 'damage_ack' ||
          msg.type === 'round_sync' ||
          msg.type === 'sfx_event'
        ) {
          this._emit(msg.type, { ...msg, fromSlot: 2 });
        }
      });

      conn.on('close', () => {
        if (conn === this.guestConn) {
          this._handleGuestDisconnected();
        }
      });
    });
  }

  _handleGuestDisconnected() {
    this._stopPing();
    this.guestConn = null;
    if (!this.roomState) return;
    this.roomState.players[1] = null;
    this.roomState.phase = 'lobby';
    this._emit('peer_left', { newSlot: 1, roomState: this.roomState });
  }

  _triggerHostStartMatch() {
    if (!this.roomState?.players[0] || !this.roomState?.players[1]) return;
    this.roomState.phase = 'fighting';
    this.roomState.round = 1;
    this.roomState.p1Wins = 0;
    this.roomState.p2Wins = 0;
    this.roomState.players[0].rematch = false;
    this.roomState.players[1].rematch = false;
    const payload = { type: 'match_start', roomState: this.roomState };
    try {
      this.guestConn?.send(payload);
    } catch {}
    this._emit('match_start', payload);
  }

  async createRoom(charId, name = 'Host', opts = {}) {
    await this.detectCapabilities();
    this.leaveRoom();

    const safeChar = normHero(charId, 'naruto');
    const safeName = String(name || 'Host').slice(0, 20);
    let code = makeRoomId(5);
    let peerReady = false;

    // 1) Open WebRTC P2P signaling first so any player anywhere can join with Room ID
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const peer = await this._openHostPeer(code);
        this.peer = peer;
        this.transport = 'p2p';
        this.connected = true;
        this.roomCode = code;
        this.slot = 1;
        this.roomState = {
          code,
          phase: 'lobby',
          gameMode: opts.gameMode === 'duel' ? 'duel' : 'campaign',
          round: 1,
          p1Wins: 0,
          p2Wins: 0,
          players: [{ slot: 1, charId: safeChar, name: safeName, rematch: false }, null],
        };
        this._bindHostPeerEvents(peer);
        peerReady = true;
        this._emit('status', { connected: true });
        this._emit('room_created', { code, slot: 1, roomState: this.roomState });
        break;
      } catch (err) {
        if (err?.type === 'unavailable-id' && attempt === 0) {
          code = makeRoomId(5);
          continue;
        }
        break;
      }
    }

    // 2) Co-register on local Node /ws if running locally (offline/same-host support)
    if (this.hasLocalWs && !opts.forceP2P) {
      try {
        await this._connectLocalWs();
        const wsPayload = {
          type: 'create_room',
          charId: safeChar,
          name: safeName,
          gameMode: opts.gameMode === 'duel' ? 'duel' : 'campaign',
          preferredCode: code,
        };
        if (peerReady) {
          this.ws?.send(JSON.stringify(wsPayload));
        } else {
          this.transport = 'ws';
          this.ws?.send(JSON.stringify(wsPayload));
          return;
        }
      } catch {
        // Ignore if WS unavailable
      }
    }

    if (!peerReady) {
      throw new Error('Could not reach online signaling server. Check internet connection.');
    }
  }

  _tryLocalWsJoin(code, charId, name) {
    return new Promise((resolve) => {
      if (!this.hasLocalWs) return resolve({ ok: false, fallbackP2P: true });
      this._connectLocalWs()
        .then(() => {
          const timer = setTimeout(() => {
            cleanup();
            resolve({ ok: false, fallbackP2P: true });
          }, 1200);

          const onMsg = (ev) => {
            let msg = null;
            try {
              msg = JSON.parse(ev.data);
            } catch {
              return;
            }
            if (msg?.type === 'room_joined' && msg.code === code) {
              cleanup();
              resolve({ ok: true });
            } else if (msg?.type === 'error') {
              cleanup();
              const isNotFound = String(msg.reason || '').toLowerCase().includes('not found');
              resolve({ ok: false, fallbackP2P: isNotFound, reason: msg.reason });
            }
          };

          const cleanup = () => {
            clearTimeout(timer);
            this.ws?.removeEventListener('message', onMsg);
          };

          this.ws.addEventListener('message', onMsg);
          this.ws.send(JSON.stringify({ type: 'join_room', code, charId, name }));
        })
        .catch(() => resolve({ ok: false, fallbackP2P: true }));
    });
  }

  async joinRoom(rawCode, charId = 'auto', name = 'Challenger', opts = {}) {
    await this.detectCapabilities();
    const code = parseRoomCode(rawCode);
    if (!code) {
      throw new Error('Enter a valid Room ID.');
    }

    this.leaveRoom();

    // If local Node server knows this Room ID locally (e.g. offline test or same local host), join fast via WS
    if (this.hasLocalWs && !opts.forceP2P) {
      const wsRes = await this._tryLocalWsJoin(code, charId, name);
      if (wsRes.ok) return;
      if (!wsRes.fallbackP2P && wsRes.reason) {
        throw new Error(wsRes.reason);
      }
    }

    if (!window.Peer) {
      throw new Error(`Room "${code}" not found.`);
    }

    // Join over global PeerJS WebRTC using only Room ID (works across any network / Netlify)
    await new Promise((resolve, reject) => {
      const guestPeer = new window.Peer(undefined, {
        debug: 0,
        config: { iceServers: ICE_SERVERS },
      });
      this.peer = guestPeer;
      let settled = false;

      const timer = setTimeout(() => {
        if (!settled) {
          settled = true;
          this._destroyP2P();
          reject(new Error(`Could not connect to Room ID "${code}". Verify the ID and ensure Host is waiting in lobby.`));
        }
      }, 9000);

      const fail = (msg) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        this._destroyP2P();
        reject(new Error(msg));
      };

      guestPeer.on('error', (err) => {
        if (err?.type === 'peer-unavailable') {
          fail(`Room ID "${code}" not found. Ask the host to verify the Room ID.`);
        } else if (!settled) {
          fail(err?.message || `Failed to join Room ID "${code}".`);
        }
      });

      guestPeer.on('open', () => {
        const conn = guestPeer.connect(`${PEER_PREFIX}${code}`, {
          reliable: true,
          serialization: 'json',
        });
        this.hostConn = conn;

        conn.on('open', () => {
          try {
            conn.send({
              type: 'join_room',
              code,
              charId,
              name: String(name || 'Challenger').slice(0, 20),
            });
          } catch {}
        });

        conn.on('data', (msg) => {
          if (!msg || typeof msg.type !== 'string') return;

          if (msg.type === 'ping') {
            try {
              conn.send({ type: 'pong', t: msg.t });
            } catch {}
            return;
          }
          if (msg.type === 'pong' && typeof msg.t === 'number') {
            this.pingMs = Math.max(1, Math.round(performance.now() - msg.t));
            this._emit('ping', this.pingMs);
            return;
          }

          if (msg.type === 'error' && !settled) {
            fail(msg.reason || `Unable to join Room ID "${code}".`);
            return;
          }

          if (msg.type === 'room_joined' && !settled) {
            settled = true;
            clearTimeout(timer);
            this.transport = 'p2p';
            this.connected = true;
            this.roomCode = msg.code || code;
            this.slot = msg.slot || 2;
            this.roomState = msg.roomState;
            this._startPing();
            this._emit('status', { connected: true });
            this._emit('room_joined', msg);
            resolve();
            return;
          }

          if (msg.type === 'room_state' || msg.type === 'match_start') {
            if (msg.roomState) this.roomState = msg.roomState;
          }
          this._emit(msg.type, msg);
        });

        conn.on('close', () => {
          if (!settled) {
            fail(`Connection to Room "${code}" closed.`);
          } else {
            this._stopPing();
            this.connected = false;
            this._emit('peer_left', { roomState: null });
          }
        });
      });
    });
  }

  send(obj) {
    if (!obj || typeof obj.type !== 'string') return false;
    if (this.transport === 'p2p') {
      const conn = this.slot === 1 ? this.guestConn : this.hostConn;
      if (!conn || !conn.open) return false;
      try {
        conn.send({ ...obj, fromSlot: this.slot });
        return true;
      } catch {
        return false;
      }
    }
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      try {
        this.ws.send(JSON.stringify(obj));
        return true;
      } catch {
        return false;
      }
    }
    return false;
  }

  selectChar(charId) {
    const safeChar = normHero(charId, 'naruto');
    if (this.transport === 'p2p' && this.slot === 1 && this.roomState?.players[0]) {
      this.roomState.players[0].charId = safeChar;
      try {
        this.guestConn?.send({ type: 'room_state', roomState: this.roomState });
      } catch {}
      this._emit('room_state', { roomState: this.roomState });
      // Also mirror on WS if active before match
      if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        try {
          this.ws.send(JSON.stringify({ type: 'select_char', charId: safeChar }));
        } catch {}
      }
      return;
    }
    this.send({ type: 'select_char', charId: safeChar });
  }

  setGameMode(gameMode) {
    const gm = gameMode === 'duel' ? 'duel' : 'campaign';
    if (this.transport === 'p2p' && this.slot === 1 && this.roomState) {
      this.roomState.gameMode = gm;
      try {
        this.guestConn?.send({ type: 'room_state', roomState: this.roomState });
      } catch {}
      this._emit('room_state', { roomState: this.roomState });
      if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        try {
          this.ws.send(JSON.stringify({ type: 'set_game_mode', gameMode: gm }));
        } catch {}
      }
      return;
    }
    this.send({ type: 'set_game_mode', gameMode: gm });
  }

  startMatch() {
    if (this.transport === 'p2p' && this.slot === 1) {
      if (!this.roomState?.players[0] || !this.roomState?.players[1]) {
        this._emit('error', { reason: 'Share the Room ID and wait for Player 2 to join.' });
        return;
      }
      this._triggerHostStartMatch();
      return;
    }
    this.send({ type: 'start_match' });
  }

  sendRematch() {
    if (this.transport === 'p2p' && this.slot === 1 && this.roomState?.players[0]) {
      this.roomState.players[0].rematch = true;
      try {
        this.guestConn?.send({ type: 'rematch_vote', slot: 1 });
      } catch {}
      if (this.roomState.players[1]?.rematch) {
        this._triggerHostStartMatch();
      }
      return;
    }
    this.send({ type: 'rematch' });
  }

  leaveRoom() {
    if (this.transport === 'p2p') {
      try {
        const conn = this.slot === 1 ? this.guestConn : this.hostConn;
        conn?.send({ type: 'leave_room' });
      } catch {}
    }
    this._destroyP2P();
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      try {
        this.ws.send(JSON.stringify({ type: 'leave_room' }));
      } catch {}
    }
    this.roomCode = null;
    this.slot = 0;
    this.roomState = null;
    this.transport = null;
  }
}

export const LanNetClient = RoomNetClient;
