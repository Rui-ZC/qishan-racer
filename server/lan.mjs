import http from 'node:http';
import { WebSocketServer } from 'ws';
import { randomUUID } from 'node:crypto';

const PORT = Number(process.env.PORT || 8787);
const rooms = new Map();

function makeRoom(input = {}) {
  const id = randomUUID().slice(0, 8);
  const room = {
    id,
    name: input.name || '旗山环线房间',
    mapId: input.mapId || 'fjnu',
    carId: input.carId || 'gt',
    laps: Number(input.laps) || 3,
    max: Number(input.max) || 8,
    host: input.host || '房主',
    hostId: null,
    players: new Map(),
    sockets: new Set(),
    createdAt: Date.now(),
    startAt: null,
  };
  rooms.set(id, room);
  return room;
}

function roomInfo(room) {
  return {
    id: room.id,
    name: room.name,
    mapId: room.mapId,
    carId: room.carId,
    laps: room.laps,
    players: room.players.size,
    max: room.max,
    host: room.host,
  };
}

function playerList(room) {
  return [...room.players.values()].map((p) => ({
    id: p.id,
    name: p.name,
    carId: p.carId,
    ready: p.ready,
    progress: p.progress,
    lap: p.lap,
    time: p.time,
    finished: p.finished,
  }));
}

function broadcast(room, msg) {
  const data = JSON.stringify(msg);
  for (const ws of room.sockets) {
    if (ws.readyState === 1) ws.send(data);
  }
}

function send(ws, msg) {
  if (ws.readyState === 1) ws.send(JSON.stringify(msg));
}

function snapshot(room) {
  broadcast(room, { type: 'room', room: roomInfo(room), players: playerList(room) });
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url || '/', `http://${req.headers.host}`);
  res.setHeader('access-control-allow-origin', '*');
  res.setHeader('access-control-allow-headers', 'content-type');
  res.setHeader('access-control-allow-methods', 'GET,POST,OPTIONS');
  if (req.method === 'OPTIONS') {
    res.writeHead(204).end();
    return;
  }
  if (url.pathname === '/health') {
    res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ ok: true, rooms: rooms.size }));
    return;
  }
  if (url.pathname === '/rooms' && req.method === 'GET') {
    const list = [...rooms.values()].map(roomInfo).filter((r) => r.players > 0 || Date.now() - (rooms.get(r.id)?.createdAt || 0) < 600000);
    res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ rooms: list }));
    return;
  }
  if (url.pathname === '/rooms' && req.method === 'POST') {
    let body = '';
    req.on('data', (c) => (body += c));
    req.on('end', () => {
      try {
        const input = body ? JSON.parse(body) : {};
        const room = makeRoom(input);
        res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ room: roomInfo(room) }));
      } catch {
        res.writeHead(400, { 'content-type': 'application/json' }).end(JSON.stringify({ error: 'bad json' }));
      }
    });
    return;
  }
  res.writeHead(404, { 'content-type': 'application/json' }).end(JSON.stringify({ error: 'not found' }));
});

const wss = new WebSocketServer({ server, path: '/ws' });

wss.on('connection', (ws, req) => {
  const url = new URL(req.url || '/', `http://${req.headers.host}`);
  const roomId = url.searchParams.get('room') || '';
  const name = (url.searchParams.get('name') || '车手').slice(0, 16);
  const carId = url.searchParams.get('car') || 'gt';
  const room = rooms.get(roomId);
  if (!room) {
    send(ws, { type: 'error', message: '房间不存在或已关闭' });
    ws.close();
    return;
  }
  if (room.players.size >= room.max) {
    send(ws, { type: 'error', message: '房间已满' });
    ws.close();
    return;
  }
  const id = randomUUID().slice(0, 6);
  const player = {
    id,
    name,
    carId,
    ready: false,
    progress: 0,
    lap: 1,
    time: null,
    finished: false,
    ws,
  };
  room.players.set(id, player);
  room.sockets.add(ws);
  if (room.players.size === 1) {
    room.host = name;
    room.hostId = id;
  }
  send(ws, { type: 'room', room: roomInfo(room), players: playerList(room), you: id });
  snapshot(room);

  ws.on('message', (buf) => {
    let msg;
    try {
      msg = JSON.parse(String(buf));
    } catch {
      return;
    }
    if (msg.type === 'ready') {
      player.ready = !!msg.ready;
      snapshot(room);
    } else if (msg.type === 'start') {
      if (room.hostId !== id) return;
      room.startAt = Date.now() + 3600;
      broadcast(room, { type: 'start', startAt: room.startAt, mapId: room.mapId, laps: room.laps });
    } else if (msg.type === 'state') {
      player.progress = Number(msg.progress) || 0;
      player.lap = Number(msg.lap) || 1;
      broadcast(room, { type: 'state', players: playerList(room) });
    } else if (msg.type === 'finish') {
      player.finished = true;
      player.time = Number(msg.time) || null;
      broadcast(room, { type: 'state', players: playerList(room) });
    }
  });

  ws.on('close', () => {
    room.players.delete(id);
    room.sockets.delete(ws);
    if (room.players.size === 0) {
      rooms.delete(room.id);
    } else {
      if (room.hostId === id) {
        const next = [...room.players.values()][0];
        room.hostId = next.id;
        room.host = next.name;
      }
      snapshot(room);
    }
  });
});

setInterval(() => {
  const now = Date.now();
  for (const [id, room] of rooms) {
    if (room.players.size === 0 && now - room.createdAt > 1800000) rooms.delete(id);
  }
}, 60000);

server.listen(PORT, '0.0.0.0', () => {
  console.log(`[qishan] LAN room server http://0.0.0.0:${PORT}  ws://0.0.0.0:${PORT}/ws`);
});
