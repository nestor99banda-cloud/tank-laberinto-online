const http = require('http');
const fs = require('fs');
const path = require('path');
const express = require('express');
const WebSocket = require('ws');

const app = express();
const PORT = process.env.PORT || 3000;
const publicDir = path.join(__dirname, 'public');
fs.mkdirSync(publicDir, { recursive: true });
app.use(express.static(publicDir));

const server = http.createServer(app);
const wss = new WebSocket.Server({ server });
const rooms = new Map();

const SPAWNS = [
  { x: 140, y: 115 },
  { x: 860, y: 565 },
  { x: 860, y: 115 },
  { x: 140, y: 565 }
];

function send(ws, payload) {
  if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(payload));
}

function broadcast(room, payload, excludeId = null) {
  const raw = JSON.stringify(payload);
  for (const [id, client] of room.clients.entries()) {
    if (id !== excludeId && client.ws.readyState === WebSocket.OPEN) client.ws.send(raw);
  }
}

wss.on('connection', (ws) => {
  const clientId = 'p_' + Math.random().toString(36).slice(2, 8);
  let currentRoom = null;
  send(ws, { type: 'welcome', id: clientId });

  ws.on('message', (raw) => {
    let msg;
    try { msg = JSON.parse(raw.toString()); } catch { return; }

    if (msg.type === 'join') {
      const code = String(msg.room || 'SALA1').toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 12) || 'SALA1';
      if (!rooms.has(code)) {
        rooms.set(code, {
          code,
          seed: Math.floor(Math.random() * 1e9),
          clients: new Map(),
          scores: {},
          matchStarted: false
        });
      }
      currentRoom = rooms.get(code);
      const colorIndex = currentRoom.clients.size;
      const sp = SPAWNS[colorIndex % SPAWNS.length];
      const tank = {
        id: clientId,
        name: String(msg.name || 'Tanque').trim().slice(0, 16) || 'Tanque',
        colorIndex,
        x: sp.x,
        y: sp.y,
        angle: 0,
        alive: true
      };
      currentRoom.clients.set(clientId, { ws, tank });
      if (!(clientId in currentRoom.scores)) currentRoom.scores[clientId] = 0;

      const players = Array.from(currentRoom.clients.values()).map(c => c.tank);
      send(ws, {
        type: 'joined',
        room: code,
        id: clientId,
        seed: currentRoom.seed,
        players,
        scores: currentRoom.scores
      });
      broadcast(currentRoom, { type: 'player_joined', tank }, clientId);
      return;
    }

    if (!currentRoom) return;

    if (msg.type === 'start_round') {
      if (currentRoom.clients.size < 2 || currentRoom.matchStarted) return;
      currentRoom.matchStarted = true;
      currentRoom.seed = Math.floor(Math.random() * 1e9);
      let idx = 0;
      for (const entry of currentRoom.clients.values()) {
        const sp = SPAWNS[idx % SPAWNS.length];
        entry.tank.x = sp.x;
        entry.tank.y = sp.y;
        entry.tank.alive = true;
        idx++;
      }
      const players = Array.from(currentRoom.clients.values()).map(c => c.tank);
      broadcast(currentRoom, { type: 'start_countdown', seed: currentRoom.seed, players });
    } else if (msg.type === 'state') {
      const entry = currentRoom.clients.get(clientId);
      if (!entry) return;
      entry.tank.x = Number(msg.x) || 0;
      entry.tank.y = Number(msg.y) || 0;
      entry.tank.angle = Number(msg.angle) || 0;
      entry.tank.alive = Boolean(msg.alive);
      broadcast(currentRoom, {
        type: 'state',
        id: clientId,
        x: entry.tank.x,
        y: entry.tank.y,
        angle: entry.tank.angle,
        alive: entry.tank.alive
      }, clientId);
    } else if (msg.type === 'shoot') {
      broadcast(currentRoom, {
        type: 'shoot',
        id: clientId,
        x: Number(msg.x),
        y: Number(msg.y),
        vx: Number(msg.vx),
        vy: Number(msg.vy),
        maxBounces: 4
      }, clientId);
    } else if (msg.type === 'hit') {
      const victimId = String(msg.victimId || '');
      const victim = currentRoom.clients.get(victimId);
      if (victim && victim.tank.alive) {
        victim.tank.alive = false;
        currentRoom.scores[clientId] = (currentRoom.scores[clientId] || 0) + 1;
        broadcast(currentRoom, {
          type: 'tank_died',
          victimId,
          killerId: clientId,
          scores: currentRoom.scores
        });
        const roomRef = currentRoom;
        setTimeout(() => {
          if (!rooms.has(roomRef.code)) return;
          roomRef.seed = Math.floor(Math.random() * 1e9);
          let idx = 0;
          for (const entry of roomRef.clients.values()) {
            const sp = SPAWNS[idx % SPAWNS.length];
            entry.tank.x = sp.x;
            entry.tank.y = sp.y;
            entry.tank.alive = true;
            idx++;
          }
          const players = Array.from(roomRef.clients.values()).map(c => c.tank);
          broadcast(roomRef, { type: 'round_started', seed: roomRef.seed, players });
        }, 2200);
      }
    }
  });

  ws.on('close', () => {
    if (!currentRoom) return;
    currentRoom.clients.delete(clientId);
    broadcast(currentRoom, { type: 'player_left', id: clientId });
    if (currentRoom.clients.size < 2) currentRoom.matchStarted = false;
    if (currentRoom.clients.size === 0) rooms.delete(currentRoom.code);
  });
});

server.listen(PORT, () => console.log('Servidor Tank Laberinto 1v1 en http://localhost:' + PORT));
