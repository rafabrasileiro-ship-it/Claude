'use strict';
// Combate (Stratego) - servidor para 2 jogadores na mesma rede Wi-Fi.
// Sem dependências: apenas Node.js 16+.  Uso: node server.js
const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');

const PORT = +process.env.PORT || 3000;
const PUB = path.join(__dirname, 'public');
const DISCOVERY_PORT = +process.env.DISCOVERY_PORT || 3001;
const EMOTES = 8;
const rooms = new Map();
const { Game, flip } = require('./public/js/rules.js');

const cleanName = (s) => String(s == null ? '' : s).replace(/[\u0000-\u001f<>&"]/g, '').trim().slice(0, 14);
function mkPlayer(name) {
  return { token: crypto.randomBytes(12).toString('hex'), name: cleanName(name), clients: new Set(), ready: false, rematch: false, lastEmote: 0 };
}
function newRoom(name) {
  let code;
  do { code = String(Math.floor(1000 + Math.random() * 9000)); } while (rooms.has(code));
  const room = { code, players: [mkPlayer(name), null], waiting: true, game: new Game(0), updated: Date.now() };
  rooms.set(code, room);
  return room;
}

function view(room, p) {
  const opp = room.players[1 - p], me = room.players[p];
  const v = room.game.view(p);
  if (room.waiting) v.phase = 'waiting';
  return Object.assign(v, {
    code: room.code, meReady: me.ready, name: me.name,
    opp: { joined: !!opp, connected: !!opp && opp.clients.size > 0, ready: !!opp && opp.ready, name: opp ? opp.name : '' },
    rematch: { me: me.rematch, opp: !!opp && opp.rematch },
  });
}

function broadcast(room) {
  room.updated = Date.now();
  room.players.forEach((pl, i) => {
    if (!pl) return;
    const data = 'event: state\ndata: ' + JSON.stringify(view(room, i)) + '\n\n';
    for (const res of pl.clients) res.write(data);
  });
}

// ---------- HTTP ----------
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json', '.woff2': 'font/woff2' };
function json(res, code, obj) {
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'Access-Control-Allow-Origin': '*' });
  res.end(JSON.stringify(obj));
}
function body(req) {
  return new Promise((resolve, reject) => {
    let s = '';
    req.on('data', (d) => { s += d; if (s.length > 20000) { reject(new Error('grande demais')); req.destroy(); } });
    req.on('end', () => { try { resolve(s ? JSON.parse(s) : {}); } catch (e) { reject(e); } });
  });
}
function auth(code, token) {
  const room = rooms.get(String(code));
  if (!room) return null;
  const p = room.players.findIndex((x) => x && x.token === token);
  return p < 0 ? null : { room, p };
}
function lanUrls() {
  const out = [];
  for (const list of Object.values(os.networkInterfaces())) {
    for (const i of list || []) if (i.family === 'IPv4' && !i.internal) out.push(`http://${i.address}:${PORT}`);
  }
  return out;
}

const actions = {
  create({ name }) {
    const room = newRoom(name);
    return { code: room.code, token: room.players[0].token };
  },
  join({ code, name }) {
    const room = rooms.get(String(code));
    if (!room) throw Object.assign(new Error('Sala não encontrada'), { status: 404 });
    if (room.players[1]) throw Object.assign(new Error('Esta sala já está cheia'), { status: 409 });
    room.players[1] = mkPlayer(name);
    room.waiting = false;
    broadcast(room);
    return { code: room.code, token: room.players[1].token };
  },
  ready({ room, p, placement }) {
    if (room.waiting) throw new Error('Fase inválida');
    room.game.setSetup(p, placement);
    room.players[p].ready = true;
    if (room.players[0].ready && room.players[1].ready) room.game.start();
    broadcast(room);
    return {};
  },
  move({ room, p, from, to }) {
    if (!Array.isArray(from) || !Array.isArray(to)) throw new Error('Movimento inválido');
    room.game.move(p, flip(p, from[0], from[1]), flip(p, to[0], to[1]));
    broadcast(room);
    return {};
  },
  resign({ room, p }) {
    room.game.resign(p);
    broadcast(room);
    return {};
  },
  emote({ room, p, e }) {
    const now = Date.now(), me = room.players[p];
    if (!Number.isInteger(e) || e < 0 || e >= EMOTES) throw new Error('Reação inválida');
    if (now - me.lastEmote < 900) return {}; // sem flood
    me.lastEmote = now;
    room.players.forEach((pl, i) => {
      if (pl) for (const res of pl.clients) res.write('event: emote\ndata: ' + JSON.stringify({ mine: i === p, e }) + '\n\n');
    });
    return {};
  },
  rematch({ room, p }) {
    if (room.game.phase !== 'over') throw new Error('Fase inválida');
    room.players[p].rematch = true;
    if (room.players[0].rematch && room.players[1].rematch) {
      room.game.first = 1 - room.game.first;
      room.game.reset();
      for (const x of room.players) { x.ready = false; x.rematch = false; }
    }
    broadcast(room);
    return {};
  },
};

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  try {
    if (req.method === 'GET' && url.pathname === '/api/events') {
      const a = auth(url.searchParams.get('code'), url.searchParams.get('token'));
      if (!a) return json(res, 404, { error: 'Sessão inválida' });
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache, no-transform', Connection: 'keep-alive', 'Access-Control-Allow-Origin': '*', 'X-Accel-Buffering': 'no' });
      res.write('retry: 1500\n\n');
      const pl = a.room.players[a.p];
      pl.clients.add(res);
      res.write('event: state\ndata: ' + JSON.stringify(view(a.room, a.p)) + '\n\n');
      broadcast(a.room);
      req.on('close', () => { pl.clients.delete(res); broadcast(a.room); });
      return;
    }
    if (req.method === 'GET' && url.pathname === '/api/check') {
      return auth(url.searchParams.get('code'), url.searchParams.get('token')) ? json(res, 200, {}) : json(res, 404, {});
    }
    if (req.method === 'GET' && url.pathname === '/api/info') return json(res, 200, { v: 2, urls: lanUrls() });
    if (req.method === 'POST' && url.pathname.startsWith('/api/')) {
      const name = url.pathname.slice(5);
      const b = await body(req);
      if (!Object.prototype.hasOwnProperty.call(actions, name)) return json(res, 404, { error: 'Ação desconhecida' });
      if (name === 'create' || name === 'join') return json(res, 200, actions[name](b));
      const a = auth(b.code, b.token);
      if (!a) return json(res, 403, { error: 'Sessão inválida' });
      return json(res, 200, actions[name]({ ...b, room: a.room, p: a.p }));
    }
    if (req.method === 'GET') {
      let f = url.pathname === '/' ? '/index.html' : decodeURIComponent(url.pathname);
      const file = path.normalize(path.join(PUB, f));
      if (!file.startsWith(PUB + path.sep)) { res.writeHead(403); return res.end(); }
      return fs.readFile(file, (err, data) => {
        if (err) { res.writeHead(404); return res.end('Não encontrado'); }
        res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
        res.end(data);
      });
    }
    res.writeHead(405); res.end();
  } catch (e) {
    json(res, e.status || 400, { error: e.message || 'Erro' });
  }
});

setInterval(() => {
  for (const room of rooms.values()) for (const pl of room.players) if (pl) for (const r of pl.clients) r.write(': ping\n\n');
}, 20000);
setInterval(() => {
  for (const [code, room] of rooms) if (Date.now() - room.updated > 4 * 3600 * 1000) rooms.delete(code);
}, 600000);

// ---------- descoberta na rede: o app pergunta "COMBATE?" e recebe a sala aberta ----------
function startDiscovery() {
  const u = require('dgram').createSocket({ type: 'udp4', reuseAddr: true });
  u.on('error', () => u.close());
  u.on('message', (msg, from) => {
    if (msg.toString() !== 'COMBATE?') return;
    for (const room of rooms.values()) {
      if (room.waiting && room.players[0].clients.size) u.send(JSON.stringify({ combate: 2, port: PORT, code: room.code, name: room.players[0].name }), from.port, from.address);
    }
  });
  u.bind(DISCOVERY_PORT);
}

module.exports = { server, PORT };
if (require.main === module) {
  startDiscovery();
  server.listen(PORT, '0.0.0.0', () => {
    console.log('\n  COMBATE - servidor rodando!\n');
    console.log('  Nos dois celulares (mesma rede Wi-Fi), abra no navegador:');
    const urls = lanUrls();
    (urls.length ? urls : [`http://localhost:${PORT}`]).forEach((u) => console.log('    ' + u));
    console.log('');
  });
}
