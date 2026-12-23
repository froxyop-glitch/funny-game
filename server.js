import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
const distDir = path.join(root, 'dist');
const port = Number(process.env.PORT || 5173);

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.glb': 'model/gltf-binary',
  '.gltf': 'model/gltf+json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.mp3': 'audio/mpeg',
  '.m4a': 'audio/mp4',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.ogg': 'audio/ogg',
  '.wav': 'audio/wav',
};

const WS_MAGIC = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const MAX_FRAME_BYTES = 256 * 1024;

function getLanUrls() {
  const candidates = [];
  for (const [ifName, ifaces] of Object.entries(os.networkInterfaces())) {
    const lname = ifName.toLowerCase();
    for (const addr of ifaces || []) {
      if (addr.family !== 'IPv4' || addr.internal) continue;
      let score = 0;
      if (lname.includes('wi-fi') || lname.includes('wlan') || lname.includes('wireless')) score += 50;
      else if (lname.includes('ethernet')) score += 30;
      if (lname.includes('vethernet') || lname.includes('wsl') || lname.includes('docker') || lname.includes('virtual')) score -= 40;
      if (addr.address.startsWith('192.168.')) score += 30;
      else if (addr.address.startsWith('10.')) score += 20;
      candidates.push({
        ip: addr.address,
        iface: ifName,
        url: `http://${addr.address}:${port}`,
        score,
      });
    }
  }
  candidates.sort((a, b) => b.score - a.score);
  return candidates;
}

// ---------------------------------------------------------------------------
// Minimal Pure-Node RFC 6455 WebSocket Frame Codec
// ---------------------------------------------------------------------------
function encodeWsFrame(opcode, payloadBuf) {
  const len = payloadBuf.length;
  let header;
  if (len < 126) {
    header = Buffer.allocUnsafe(2);
    header[0] = 0x80 | (opcode & 0x0f);
    header[1] = len;
  } else if (len < 65536) {
    header = Buffer.allocUnsafe(4);
    header[0] = 0x80 | (opcode & 0x0f);
    header[1] = 126;
    header.writeUInt16BE(len, 2);
  } else {
    header = Buffer.allocUnsafe(10);
    header[0] = 0x80 | (opcode & 0x0f);
    header[1] = 127;
    header.writeBigUInt64BE(BigInt(len), 2);
  }
  return Buffer.concat([header, payloadBuf]);
}

function wsSend(client, obj) {
  if (!client || client.closed || !client.socket || client.socket.destroyed || !client.socket.writable) return;
  try {
    const buf = Buffer.from(JSON.stringify(obj), 'utf8');
    client.socket.write(encodeWsFrame(0x1, buf));
  } catch {
    // Ignore transient closed-pipe write
  }
}

function attachWebSocket(socket, onMessage, onClose) {
  socket.setNoDelay(true);
  socket.setKeepAlive(true, 15000);

  let rxBuf = Buffer.alloc(0);
  let fragChunks = [];
  let fragOpcode = 0;

  const client = {
    socket,
    closed: false,
    roomCode: null,
    slot: 0,
    send(obj) {
      wsSend(client, obj);
    },
    close() {
      if (client.closed) return;
      client.closed = true;
      try {
        socket.end(encodeWsFrame(0x8, Buffer.alloc(0)));
      } catch {
        socket.destroy();
      }
    },
  };

  socket.on('data', (chunk) => {
    if (client.closed) return;
    rxBuf = rxBuf.length ? Buffer.concat([rxBuf, chunk]) : chunk;

    while (rxBuf.length >= 2) {
      const b0 = rxBuf[0];
      const b1 = rxBuf[1];
      const fin = (b0 & 0x80) !== 0;
      const opcode = b0 & 0x0f;
      const masked = (b1 & 0x80) !== 0;
      let payloadLen = b1 & 0x7f;
      let offset = 2;

      if (payloadLen === 126) {
        if (rxBuf.length < 4) return;
        payloadLen = rxBuf.readUInt16BE(2);
        offset = 4;
      } else if (payloadLen === 127) {
        if (rxBuf.length < 10) return;
        const bigLen = rxBuf.readBigUInt64BE(2);
        if (bigLen > BigInt(MAX_FRAME_BYTES)) {
          client.close();
          return;
        }
        payloadLen = Number(bigLen);
        offset = 10;
      }

      if (payloadLen > MAX_FRAME_BYTES) {
        client.close();
        return;
      }

      const maskBytes = masked ? 4 : 0;
      if (rxBuf.length < offset + maskBytes + payloadLen) return;

      let payload = rxBuf.subarray(offset + maskBytes, offset + maskBytes + payloadLen);
      if (masked) {
        const maskKey = rxBuf.subarray(offset, offset + 4);
        const unmasked = Buffer.allocUnsafe(payloadLen);
        for (let i = 0; i < payloadLen; i++) {
          unmasked[i] = payload[i] ^ maskKey[i & 3];
        }
        payload = unmasked;
      }
      rxBuf = rxBuf.subarray(offset + maskBytes + payloadLen);

      if (opcode === 0x8) {
        client.close();
        return;
      }
      if (opcode === 0x9) {
        if (!socket.destroyed && socket.writable) {
          socket.write(encodeWsFrame(0xA, payload));
        }
        continue;
      }
      if (opcode === 0xA) {
        continue;
      }

      if (opcode !== 0x0) {
        fragOpcode = opcode;
        fragChunks = [payload];
      } else {
        fragChunks.push(payload);
      }

      if (fin) {
        const fullBuf = fragChunks.length === 1 ? fragChunks[0] : Buffer.concat(fragChunks);
        fragChunks = [];
        if (fragOpcode === 0x1 || fragOpcode === 0x2) {
          try {
            const msg = JSON.parse(fullBuf.toString('utf8'));
            onMessage(client, msg);
          } catch {
            wsSend(client, { type: 'error', reason: 'Invalid JSON message' });
          }
        }
      }
    }
  });

  let didCleanup = false;
  const cleanup = () => {
    if (didCleanup) return;
    didCleanup = true;
    client.closed = true;
    try {
      socket.destroy();
    } catch {
      // Ignore already destroyed socket
    }
    onClose(client);
  };
  socket.on('end', cleanup);
  socket.on('close', cleanup);
  socket.on('error', cleanup);
  return client;
}

// ---------------------------------------------------------------------------
// Wi-Fi LAN Fighting Room Manager
// ---------------------------------------------------------------------------
const rooms = new Map();
const allClients = new Set();

function makeRoomCode() {
  for (let attempt = 0; attempt < 32; attempt++) {
    let code = '';
    for (let i = 0; i < 4; i++) {
      code += CODE_CHARS[crypto.randomInt(CODE_CHARS.length)];
    }
    if (!rooms.has(code)) return code;
  }
  return String(Date.now()).slice(-4);
}

function serializeRoom(room) {
  return {
    code: room.code,
    phase: room.phase,
    gameMode: room.gameMode || 'campaign',
    round: room.round,
    p1Wins: room.p1Wins,
    p2Wins: room.p2Wins,
    players: [1, 2].map((slot) => {
      const p = room.players[slot];
      return p ? { slot, charId: p.charId, name: p.name } : null;
    }),
  };
}

const HERO_LABELS = {
  naruto: 'Naruto',
  itachi: 'Itachi',
  zyrethia: 'Zyrethia',
  doom: 'Dr. Doom',
};

function normalizeHeroId(id, fallback = 'naruto') {
  return Object.prototype.hasOwnProperty.call(HERO_LABELS, id) ? id : fallback;
}

function heroLabel(id) {
  return HERO_LABELS[id] || 'Naruto';
}

function publicRoomsSummary() {
  const list = [];
  for (const room of rooms.values()) {
    const p1 = room.players[1];
    const p2 = room.players[2];
    if (!p1 && !p2) continue;
    list.push({
      code: room.code,
      phase: room.phase,
      count: (p1 ? 1 : 0) + (p2 ? 1 : 0),
      hostName: p1 ? p1.name : 'Host',
      hostChar: p1 ? p1.charId : 'naruto',
      hostHeroLabel: heroLabel(p1?.charId),
    });
  }
  return list;
}

function broadcastRoom(room, obj, exceptClient = null) {
  for (const slot of [1, 2]) {
    const p = room.players[slot];
    if (p && p.client !== exceptClient) {
      wsSend(p.client, obj);
    }
  }
}

function broadcastRoomListToLobby() {
  const summary = publicRoomsSummary();
  for (const c of allClients) {
    if (!c.roomCode) {
      wsSend(c, { type: 'room_list', rooms: summary });
    }
  }
}

function leaveCurrentRoom(client) {
  if (!client.roomCode) return;
  const room = rooms.get(client.roomCode);
  const oldSlot = client.slot;
  client.roomCode = null;
  client.slot = 0;
  if (!room) return;

  room.players[oldSlot] = null;
  if (!room.players[1] && !room.players[2]) {
    rooms.delete(room.code);
    broadcastRoomListToLobby();
    return;
  }

  // If P1 left while P2 remained, promote P2 to host (slot 1)
  if (!room.players[1] && room.players[2]) {
    room.players[1] = room.players[2];
    room.players[2] = null;
    room.players[1].client.slot = 1;
    room.phase = 'lobby';
    wsSend(room.players[1].client, {
      type: 'peer_left',
      newSlot: 1,
      roomState: serializeRoom(room),
    });
  } else {
    room.phase = 'lobby';
    broadcastRoom(room, {
      type: 'peer_left',
      newSlot: room.players[1] ? 1 : 2,
      roomState: serializeRoom(room),
    });
  }
  broadcastRoomListToLobby();
}

function handleWsMessage(client, msg) {
  if (!msg || typeof msg.type !== 'string') return;

  if (msg.type === 'ping') {
    wsSend(client, { type: 'pong', t: msg.t });
    return;
  }

  if (msg.type === 'list_rooms') {
    wsSend(client, { type: 'room_list', rooms: publicRoomsSummary() });
    return;
  }

  if (msg.type === 'create_room') {
    leaveCurrentRoom(client);
    const pref = typeof msg.preferredCode === 'string'
      ? msg.preferredCode.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 12)
      : '';
    const code = pref.length >= 4 && !rooms.has(pref) ? pref : makeRoomCode();
    const charId = normalizeHeroId(msg.charId, 'naruto');
    const name = String(msg.name || 'Player 1').slice(0, 20);
    const room = {
      code,
      phase: 'lobby',
      gameMode: msg.gameMode === 'duel' ? 'duel' : 'campaign',
      round: 1,
      p1Wins: 0,
      p2Wins: 0,
      players: {
        1: { client, charId, name, rematch: false },
        2: null,
      },
    };
    rooms.set(code, room);
    client.roomCode = code;
    client.slot = 1;
    wsSend(client, {
      type: 'room_created',
      code,
      slot: 1,
      roomState: serializeRoom(room),
    });
    broadcastRoomListToLobby();
    return;
  }

  if (msg.type === 'join_room') {
    const code = String(msg.code || '').trim().toUpperCase();
    const room = rooms.get(code);
    if (!room) {
      wsSend(client, { type: 'error', reason: `Room ID "${code}" not found.` });
      return;
    }
    if (room.players[2] && room.players[2].client !== client) {
      wsSend(client, { type: 'error', reason: `Room "${code}" already has 2 fighters.` });
      return;
    }
    leaveCurrentRoom(client);
    const hostChar = room.players[1]?.charId || 'naruto';
    const charId = normalizeHeroId(msg.charId, hostChar === 'naruto' ? 'itachi' : 'naruto');
    const name = String(msg.name || 'Player 2').slice(0, 20);
    room.players[2] = { client, charId, name, rematch: false };
    client.roomCode = code;
    client.slot = 2;

    const rs = serializeRoom(room);
    wsSend(client, { type: 'room_joined', code, slot: 2, roomState: rs });
    broadcastRoom(room, { type: 'peer_joined', roomState: rs }, client);
    broadcastRoomListToLobby();
    return;
  }

  if (msg.type === 'leave_room') {
    leaveCurrentRoom(client);
    return;
  }

  const room = client.roomCode ? rooms.get(client.roomCode) : null;
  if (!room) {
    wsSend(client, { type: 'error', reason: 'Not in a Room.' });
    return;
  }

  if (msg.type === 'select_char') {
    const p = room.players[client.slot];
    if (!p) return;
    p.charId = normalizeHeroId(msg.charId, p.charId || 'naruto');
    const rs = serializeRoom(room);
    broadcastRoom(room, { type: 'room_state', roomState: rs });
    broadcastRoomListToLobby();
    return;
  }

  if (msg.type === 'set_game_mode' && client.slot === 1) {
    room.gameMode = msg.gameMode === 'duel' ? 'duel' : 'campaign';
    broadcastRoom(room, { type: 'room_state', roomState: serializeRoom(room) });
    return;
  }

  if (msg.type === 'start_match') {
    if (!room.players[1] || !room.players[2]) {
      wsSend(client, { type: 'error', reason: 'Waiting for Player 2 to join with Room ID.' });
      return;
    }
    room.phase = 'fighting';
    room.round = 1;
    room.p1Wins = 0;
    room.p2Wins = 0;
    room.players[1].rematch = false;
    room.players[2].rematch = false;
    broadcastRoom(room, {
      type: 'match_start',
      roomState: serializeRoom(room),
    });
    broadcastRoomListToLobby();
    return;
  }

  if (msg.type === 'rematch') {
    const p = room.players[client.slot];
    if (!p || !room.players[1] || !room.players[2]) return;
    p.rematch = true;
    broadcastRoom(room, { type: 'rematch_vote', slot: client.slot }, client);
    if (room.players[1].rematch && room.players[2].rematch) {
      room.phase = 'fighting';
      room.round = 1;
      room.p1Wins = 0;
      room.p2Wins = 0;
      room.players[1].rematch = false;
      room.players[2].rematch = false;
      broadcastRoom(room, {
        type: 'match_start',
        roomState: serializeRoom(room),
      });
    }
    return;
  }

  // Real-time combat & Contra co-op relay messages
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
    if (msg.type === 'round_sync' && client.slot === 1) {
      room.round = Number(msg.round || room.round);
      room.p1Wins = Number(msg.p1Wins ?? room.p1Wins);
      room.p2Wins = Number(msg.p2Wins ?? room.p2Wins);
      if (msg.phase === 'match_over') room.phase = 'match_over';
      else if (msg.phase === 'fighting') room.phase = 'fighting';
    }
    const payload = { ...msg, fromSlot: client.slot };
    broadcastRoom(room, payload, client);
  }
}

// ---------------------------------------------------------------------------
// HTTP Static Server + API + WebSocket Upgrade
// ---------------------------------------------------------------------------
const server = http.createServer((req, res) => {
  const urlPath = (req.url || '/').split('?')[0];

  if (urlPath === '/api/lan-info' || urlPath === '/api/server-info') {
    const lanList = getLanUrls();
    const body = JSON.stringify({
      hasWs: true,
      port,
      lanUrls: lanList,
      primaryUrl: lanList[0]?.url || `http://localhost:${port}`,
      rooms: publicRoomsSummary(),
    });
    res.writeHead(200, {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    });
    res.end(body);
    return;
  }

  const rel = urlPath === '/' ? 'index.html' : urlPath.replace(/^\/+/, '');
  const filePath = path.normalize(path.join(distDir, rel));

  if (!filePath.startsWith(distDir)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  fs.stat(filePath, (err, st) => {
    if (err || !st.isFile()) {
      res.writeHead(404);
      res.end('Not Found');
      return;
    }
    const ext = path.extname(filePath).toLowerCase();
    const contentType = MIME[ext] || 'application/octet-stream';
    const range = req.headers.range;

    if (range) {
      const m = /^bytes=(\d*)-(\d*)$/.exec(range);
      if (m) {
        const start = m[1] ? Number(m[1]) : 0;
        const end = m[2] ? Math.min(Number(m[2]), st.size - 1) : st.size - 1;
        if (start >= st.size || start > end || Number.isNaN(start) || Number.isNaN(end)) {
          res.writeHead(416, { 'Content-Range': `bytes */${st.size}` });
          res.end();
          return;
        }
        res.writeHead(206, {
          'Content-Type': contentType,
          'Content-Range': `bytes ${start}-${end}/${st.size}`,
          'Accept-Ranges': 'bytes',
          'Content-Length': end - start + 1,
          'Cache-Control': 'no-cache',
        });
        fs.createReadStream(filePath, { start, end }).pipe(res);
        return;
      }
    }

    res.writeHead(200, {
      'Content-Type': contentType,
      'Content-Length': st.size,
      'Accept-Ranges': 'bytes',
      'Cache-Control': 'no-cache',
    });
    fs.createReadStream(filePath).pipe(res);
  });
});

server.on('upgrade', (req, socket) => {
  const upgrade = (req.headers.upgrade || '').toLowerCase();
  const key = req.headers['sec-websocket-key'];
  if (upgrade !== 'websocket' || !key) {
    socket.write('HTTP/1.1 400 Bad Request\r\n\r\n');
    socket.destroy();
    return;
  }

  const accept = crypto.createHash('sha1').update(key + WS_MAGIC).digest('base64');
  socket.write(
    [
      'HTTP/1.1 101 Switching Protocols',
      'Upgrade: websocket',
      'Connection: Upgrade',
      `Sec-WebSocket-Accept: ${accept}`,
      '',
      '',
    ].join('\r\n')
  );

  let clientRef = null;
  clientRef = attachWebSocket(
    socket,
    (client, msg) => handleWsMessage(client, msg),
    (client) => {
      allClients.delete(client);
      leaveCurrentRoom(client);
    }
  );
  allClients.add(clientRef);
  wsSend(clientRef, {
    type: 'hello',
    rooms: publicRoomsSummary(),
  });
});

server.listen(port, '0.0.0.0', () => {
  console.log('Shadow Arena 3D: DATM Gate (Online Room ID + Local WS) running on:');
  console.log(`  PC:     http://localhost:${port}/`);
  for (const l of getLanUrls()) {
    console.log(`  LAN (${l.iface}): ${l.url}/`);
  }
});
