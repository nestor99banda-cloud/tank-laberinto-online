const express = require('express');
const http = require('http');
const crypto = require('crypto');
const WebSocket = require('ws');

const app = express();
const server = http.createServer(app);
const wss = new WebSocket.Server({ server });
const GAME_PIN = process.env.GAME_PIN || '4821';

app.use(express.static('public'));

const rooms = new Map();

function broadcastRoom(roomName, payload, exceptWs = null) {
  const room = rooms.get(roomName);
  if (!room) return;
  const raw = JSON.stringify(payload);
  for (const client of room.values()) {
    if (client.ws.readyState === WebSocket.OPEN && client.ws !== exceptWs) {
      client.ws.send(raw);
    }
  }
}

wss.on('connection', (ws, req) => {
  const url = new URL(req.url, 'http://localhost');
  const pin = url.searchParams.get('pin');
  if (pin !== GAME_PIN) {
    ws.close(4001, 'PIN invalido');
    return;
  }

  const id = 'p_' + crypto.randomBytes(4).toString('hex');
  let currentRoom = null;

  ws.send(JSON.stringify({ type: 'welcome', id }));

  ws.on('message', (rawMsg) => {
    let msg;
    try {
      msg = JSON.parse(rawMsg.toString());
    } catch {
      return;
    }

    if (msg.type === 'join') {
      const roomName = String(msg.room || 'SALA1').trim().slice(0, 24) || 'SALA1';
      if (currentRoom && rooms.has(currentRoom)) {
        rooms.get(currentRoom).delete(id);
        broadcastRoom(currentRoom, { type: 'player_left', id });
      }
      if (!rooms.has(roomName)) rooms.set(roomName, new Map());
      const room = rooms.get(roomName);

      if (room.size >= 2 && !room.has(id)) {
        ws.send(JSON.stringify({ type: 'room_full', room: roomName }));
        return;
      }

      currentRoom = roomName;
      const tank = {
        id,
        name: String(msg.name || 'Jugador').trim().slice(0, 20) || 'Jugador',
        x: Number.isFinite(msg.x) ? msg.x : 80,
        y: Number.isFinite(msg.y) ? msg.y : 80,
        angle: Number.isFinite(msg.angle) ? msg.angle : 0,
        hp: 100
      };
      room.set(id, { ws, tank });

      const players = Array.from(room.values()).map((c) => c.tank);
      ws.send(JSON.stringify({ type: 'joined', room: roomName, players }));
      broadcastRoom(roomName, { type: 'player_joined', tank }, ws);
      return;
    }

    if (!currentRoom || !rooms.has(currentRoom)) return;
    const room = rooms.get(currentRoom);
    const entry = room.get(id);
    if (!entry) return;

    if (msg.type === 'state') {
      if (Number.isFinite(msg.x)) entry.tank.x = msg.x;
      if (Number.isFinite(msg.y)) entry.tank.y = msg.y;
      if (Number.isFinite(msg.angle)) entry.tank.angle = msg.angle;
      broadcastRoom(currentRoom, {
        type: 'state',
        id,
        x: entry.tank.x,
        y: entry.tank.y,
        angle: entry.tank.angle,
        hp: entry.tank.hp
      }, ws);
    } else if (msg.type === 'shoot' && msg.bullet) {
      broadcastRoom(currentRoom, {
        type: 'shoot',
        bullet: { ...msg.bullet, id }
      }, ws);
    } else if (msg.type === 'hit' && msg.targetId) {
      const target = room.get(msg.targetId);
      if (target) {
        target.tank.hp = Math.max(0, target.tank.hp - (Number(msg.dmg) || 25));
        broadcastRoom(currentRoom, {
          type: 'hp',
          id: msg.targetId,
          hp: target.tank.hp,
          attackerId: id
        });
        if (target.tank.hp <= 0) {
          target.tank.hp = 100;
          target.tank.x = 80;
          target.tank.y = 80;
          broadcastRoom(currentRoom, {
            type: 'respawn',
            id: msg.targetId,
            x: target.tank.x,
            y: target.tank.y,
            hp: target.tank.hp
          });
        }
      }
    }
  });

  ws.on('close', () => {
    if (currentRoom && rooms.has(currentRoom)) {
      const room = rooms.get(currentRoom);
      room.delete(id);
      if (room.size === 0) rooms.delete(currentRoom);
      else broadcastRoom(currentRoom, { type: 'player_left', id });
    }
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => console.log('Servidor en puerto ' + PORT));