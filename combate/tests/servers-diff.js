// Joga partidas aleatórias iguais em dois servidores (Node e Java) e exige estados idênticos.
// node tests/servers-diff.js http://127.0.0.1:3100 http://127.0.0.1:3200 [partidas]
const http = require('http'), assert = require('assert'), R = require('../public/js/rules.js');
const [A, B, n = 12] = process.argv.slice(2);
const agent = new http.Agent({ keepAlive: false });
const post = (u, name, b) => new Promise((ok, no) => {
  const d = Buffer.from(JSON.stringify(b || {}));
  const q = http.request(u + '/api/' + name, { method: 'POST', agent, headers: { 'Content-Length': d.length } }, (r) => { let s = ''; r.on('data', (x) => (s += x)); r.on('end', () => ok({ status: r.statusCode, body: JSON.parse(s) })); });
  q.on('error', no); q.end(d);
});
class Client {
  constructor(u, s) { this.u = u; this.s = s; this.q = []; this.emotes = []; }
  open() { return new Promise((ok) => { http.get(`${this.u}/api/events?code=${this.s.code}&token=${this.s.token}`, (r) => {
    this.res = r; let buf = ''; r.setEncoding('utf8');
    r.on('data', (x) => { buf += x; let i; while ((i = buf.indexOf('\n\n')) >= 0) { const m = buf.slice(0, i); buf = buf.slice(i + 2);
      const ev = /event: (\w+)/.exec(m), data = /data: (.*)/.exec(m); if (!ev) continue;
      if (ev[1] === 'state') { this.S = JSON.parse(data[1]); ok(this); } else this.emotes.push(JSON.parse(data[1])); } });
    r.on('error', () => {}); }); }); }
  act(name, b) { return post(this.u, name, { ...this.s, ...b }); }
}
const norm = (S) => { const { code, ...o } = S; return JSON.parse(JSON.stringify(o)); };
const until = async (f) => { for (let i = 0; i < 2000; i++) { if (f()) return; await new Promise((r) => setTimeout(r, 1)); } throw new Error('tempo esgotado'); };
async function room(u) {
  const a = new Client(u, (await post(u, 'create', { name: ' Ana<b>"\n ' })).body); await a.open();
  const b = new Client(u, (await post(u, 'join', { code: a.s.code, name: 'Beto com nome muito longo' })).body); await b.open();
  return [a, b];
}
async function game() {
  const rooms = [await room(A), await room(B)]; let steps = 0;
  const same = async (w) => { await until(() => { try { for (const p of [0, 1]) assert.deepStrictEqual(norm(rooms[0][p].S), norm(rooms[1][p].S)); return true; } catch (e) { same.err = e; return false; } }).catch(() => { throw new Error(w + ': ' + same.err.message); }); };
  await same('entrada'); assert.equal(rooms[0][1].S.opp.name, 'Anab');
  for (let round = 0; round < 2; round++) {
    for (const p of [0, 1]) { const pl = R.shuffle(R.aiSetup(), Math.random); for (const rm of rooms) assert.equal((await rm[p].act('ready', { placement: pl })).status, 200); await same('pronto'); }
    for (const rm of rooms) assert.equal((await rm[0].act('ready', { placement: [] })).status, 400);
    while (rooms[0][0].S.phase === 'play') {
      const p = rooms[0][0].S.turn, S = rooms[0][p].S, ks = Object.keys(S.moves), k = ks[Math.floor(Math.random() * ks.length)], ts = S.moves[k];
      const atk = []; for (const q of ks) for (const t of S.moves[q]) if (S.board[t[0]][t[1]]) atk.push([q, t]);
      const [f, t] = atk.length && Math.random() < 0.6 ? atk[Math.floor(Math.random() * atk.length)] : [k, ts[Math.floor(Math.random() * ts.length)]];
      for (const rm of rooms) { const n0 = rm[0].S.n, r = await rm[p].act('move', { from: f.split(',').map(Number), to: t }); assert.equal(r.status, 200, JSON.stringify(r)); await until(() => rm[0].S.n > n0 && rm[1].S.n > n0); }
      await same('lance ' + ++steps);
      if (steps % 40 === 0) for (const rm of rooms) assert.equal((await rm[p].act('move', { from: [0, 0], to: [0, 1] })).status, 400);
      if (steps > 400 && round === 0) { for (const rm of rooms) await rm[1].act('resign'); await same('desistência'); }
    }
    assert.ok(rooms[0][0].S.replay.moves.length === rooms[0][0].S.n);
    for (const p of [0, 1]) { for (const rm of rooms) await rm[p].act('rematch'); await same('revanche'); }
  }
  for (const rm of rooms) { assert.equal((await rm[0].act('emote', { e: 3 })).status, 200); await rm[0].act('emote', { e: 3 }); assert.equal((await rm[0].act('emote', { e: 99 })).status, 400); await until(() => rm[1].emotes.length); assert.deepEqual(rm[1].emotes, [{ mine: false, e: 3 }]); }
  for (const rm of rooms) for (const c of rm) c.res.destroy();
  return steps;
}
(async () => { const r = await Promise.all(Array.from({ length: +n }, game)); console.log(`OK: ${n * 2} partidas, ${r.reduce((a, b) => a + b, 0)} lances idênticos nos dois servidores`); process.exit(0); })().catch((e) => { console.error('FALHOU', e.message.slice(0, 1500)); process.exit(1); });
