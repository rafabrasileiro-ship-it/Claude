// Relay UDP do Metal Racing: encaminha pacotes entre jogadores de uma mesma sala (código de 5 letras).
// Uso: node relay.js [porta]   (padrão 47779/udp)
const dgram = require('dgram');
const PORT = parseInt(process.argv[2] || '47779', 10);
const rooms = new Map(); // code -> { members: [ {addr, port, t} x4 ], t }
const sock = dgram.createSocket('udp4');
const key = (r) => `${r.address}:${r.port}`;

sock.on('message', (msg, rinfo) => {
  if (msg.length < 2) return;
  const type = msg[0];
  if (type === 0xF1) { // criar sala
    const code = msg.toString('ascii', 1);
    rooms.set(code, { members: [{ addr: rinfo.address, port: rinfo.port, t: Date.now() }, null, null, null], t: Date.now() });
    sock.send(Buffer.from([0xF2, 0]), rinfo.port, rinfo.address);
  } else if (type === 0xF2) { // entrar
    const code = msg.toString('ascii', 1);
    const room = rooms.get(code);
    if (!room) return sock.send(Buffer.from([0xF3]), rinfo.port, rinfo.address);
    let slot = room.members.findIndex((m) => m && key({ address: m.addr, port: m.port }) === key(rinfo));
    if (slot < 0) slot = room.members.findIndex((m, i) => i > 0 && !m);
    if (slot < 0) return sock.send(Buffer.from([0xF3]), rinfo.port, rinfo.address);
    room.members[slot] = { addr: rinfo.address, port: rinfo.port, t: Date.now() };
    sock.send(Buffer.from([0xF2, slot]), rinfo.port, rinfo.address);
  } else if (type === 0xF0 && msg.length > 7) { // dados: [F0][code5][to][payload]
    const code = msg.toString('ascii', 1, 6);
    const room = rooms.get(code);
    if (!room) return;
    const from = room.members.findIndex((m) => m && m.addr === rinfo.address && m.port === rinfo.port);
    if (from < 0) return;
    room.t = Date.now(); room.members[from].t = Date.now();
    const to = msg[6];
    const out = Buffer.concat([Buffer.from([0xF0, from]), msg.subarray(7)]);
    const m = room.members[to & 3];
    if (m) sock.send(out, m.port, m.addr);
  }
});

setInterval(() => { const now = Date.now(); for (const [c, r] of rooms) if (now - r.t > 300000) rooms.delete(c); }, 30000);
sock.bind(PORT, () => console.log(`Metal Racing relay ouvindo em udp/${PORT}`));
