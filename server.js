const express = require('express');
const http = require('http');
const WebSocket = require('ws');
const app = express();
const server = http.createServer(app);
const wss = new WebSocket.Server({ server });
const GAME_PIN = process.env.GAME_PIN || '4821';
app.use(express.static('public'));
wss.on('connection', (ws, req) => {
  const url = new URL(req.url, 'http://localhost');
  const pin = url.searchParams.get('pin');
  if (pin !== GAME_PIN) { ws.close(4001, 'PIN invalido'); return; }
  ws.on('message', (msg) => {
    wss.clients.forEach((client) => { if (client.readyState === WebSocket.OPEN) client.send(msg.toString()); });
  });
});
const PORT = process.env.PORT || 3000;
server.listen(PORT, () => console.log('Servidor en puerto ' + PORT));
