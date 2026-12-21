/** Wi-Fi LAN WebSocket multiplayer client connecting PC & mobile browsers on the same network. */

export class LanNetClient {
  constructor() {
    this.ws = null;
    this.connected = false;
    this.roomCode = null;
    this.slot = 0; // 1 = Host (P1), 2 = Guest (P2)
    this.pingMs = 0;
    this.rooms = [];
    this.handlers = new Map();
    this._pingTimer = null;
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

  async fetchLanInfo() {
    try {
      const res = await fetch('./api/lan-info', { cache: 'no-store' });
      if (!res.ok) return null;
      return await res.json();
    } catch {
      return null;
    }
  }

  connect() {
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return Promise.resolve();
    }
    const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = `${proto}//${location.host}/ws`;

    return new Promise((resolve, reject) => {
      const ws = new WebSocket(url);
      this.ws = ws;
      let settled = false;

      ws.addEventListener('open', () => {
        this.connected = true;
        settled = true;
        this._startPing();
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
        if (msg.type === 'pong' && typeof msg.t === 'number') {
          this.pingMs = Math.max(1, Math.round(performance.now() - msg.t));
          this._emit('ping', this.pingMs);
          return;
        }
        if (msg.type === 'hello' || msg.type === 'room_list') {
          this.rooms = msg.rooms || [];
        }
        if (msg.type === 'room_created' || msg.type === 'room_joined') {
          this.roomCode = msg.code;
          this.slot = msg.slot;
        }
        if (msg.type === 'peer_left' && msg.newSlot) {
          this.slot = msg.newSlot;
        }
        this._emit(msg.type, msg);
      });

      ws.addEventListener('close', () => {
        this.connected = false;
        this._stopPing();
        this._emit('status', { connected: false });
        if (!settled) {
          settled = true;
          reject(new Error('WebSocket closed'));
        }
      });

      ws.addEventListener('error', () => {
        this.connected = false;
        this._stopPing();
        if (!settled) {
          settled = true;
          reject(new Error('WebSocket error'));
        }
      });
    });
  }

  _startPing() {
    this._stopPing();
    this._pingTimer = setInterval(() => {
      this.send({ type: 'ping', t: performance.now() });
    }, 2500);
  }

  _stopPing() {
    if (this._pingTimer) {
      clearInterval(this._pingTimer);
      this._pingTimer = null;
    }
  }

  send(obj) {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return false;
    try {
      this.ws.send(JSON.stringify(obj));
      return true;
    } catch {
      return false;
    }
  }

  async createRoom(charId, name = 'Host') {
    await this.connect();
    this.send({ type: 'create_room', charId, name });
  }

  async joinRoom(code, charId = 'auto', name = 'Challenger') {
    await this.connect();
    this.send({ type: 'join_room', code: String(code || '').trim().toUpperCase(), charId, name });
  }

  async listRooms() {
    await this.connect();
    this.send({ type: 'list_rooms' });
  }

  selectChar(charId) {
    this.send({ type: 'select_char', charId });
  }

  startMatch() {
    this.send({ type: 'start_match' });
  }

  sendRematch() {
    this.send({ type: 'rematch' });
  }

  leaveRoom() {
    this.roomCode = null;
    this.slot = 0;
    this.send({ type: 'leave_room' });
  }
}
