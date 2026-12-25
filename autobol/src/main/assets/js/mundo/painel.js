// Painel do passeio: velocímetro de época, bússola com o mapa, trabalho em andamento, placas de cidade, avisos e destino na tela.
import * as THREE from '../lib/three.module.min.js';
import { COR_TIPO, NOME_TIPO, VEZES, relogio } from './trabalhos.js';
import { Bussola } from './mapa.js';
import { MOEDA, milhar } from '../oficina.js';

const TAU = Math.PI * 2, ABRE = 76, lim = (v, a, b) => v < a ? a : v > b ? b : v;
/** Mostrador em leque, como nos sedãs americanos: marcas a cada 10 km/h, números a cada 20 ou 40. */
function mostrador(max) {
  const p = (a, r) => { const q = (a - 90) * Math.PI / 180; return `${(Math.cos(q) * r).toFixed(1)} ${(Math.sin(q) * r).toFixed(1)}`; }, a = v => -ABRE + v / max * ABRE * 2; let m = '', n = ''; for (let v = 0; v <= max; v += 10) { const g = v % 20 === 0; m += `M${p(a(v), 50)}L${p(a(v), g ? 42 : 46)}`; }
  for (let v = 0; v <= max; v += max > 140 ? 40 : 20) { const [x, y] = p(a(v), 34.5).split(' '); n += `<text x="${x}" y="${y}">${v}</text>`; } const f = [p(-ABRE - 7, 57), p(ABRE + 7, 57)], g = [p(-ABRE - 7, 53.5), p(ABRE + 7, 53.5)];
  return `<svg viewBox="-60 -60 120 92" aria-hidden="true"><path class="aro" d="M${f[0]}A57 57 0 0 1 ${f[1]}L22 15H-22Z"/><path class="aro" d="M-31 11H31L26 32H-26Z"/><path class="face" d="M${g[0]}A53.5 53.5 0 0 1 ${g[1]}L20 12.5H-20Z"/><path class="perigo" d="M${p(a(max * 0.86), 50)}A50 50 0 0 1 ${p(a(max), 50)}"/><path class="marcas" d="${m}"/>${n}<g class="ponteiro"><path d="M0 5L-1.9 0L-.6 -44H.6L1.9 0Z"/><circle r="5.5"/></g></svg>`;
}
/** Cartões que não são trabalho: rótulo, título, texto e botão. */
const FIXOS = { oficina: ['Oficina da família', 'Consertar o carro', 'Martelinho, tinta e capricho. Para quem é da família, não custa nada.', 'Consertar'], preso: ['Preso?', 'Chamar o guincho', 'Ele deixa você na estrada mais perto, com o carro virado para o caminho.', 'Voltar à estrada'] };
export const medalha = n => n ? `<svg class="medalha m${n}" viewBox="-12 -14 24 28" role="img" aria-label="${['', 'Bronze', 'Prata', 'Ouro'][n]}"><path d="M-7-13h5l3 9h-5zM7-13H2l-3 9h5z" class="fita"/><circle cy="4" r="8.5"/><circle cy="4" r="5.6" class="miolo"/></svg>` : '';

export class Painel {
  /** acoes: { mapa(), aceita() }. */
  constructor(raiz, acoes) {
    this.raiz = raiz; this.v = new THREE.Vector3(); this.antes = {}; this.t = 0;
    raiz.innerHTML = `<button class="bussola" type="button" aria-label="Abrir o mapa"><canvas width="10" height="10"></canvas></button><div class="velocimetro"><div class="leque"></div><p><b>0</b><span>km/h</span></p><i class="marcha">1</i></div>
      <div class="tarefa" role="status" hidden><p class="nome"></p><p class="tempo"></p><p class="linha"></p><div class="medidor"><span></span><i></i></div></div>
      <div class="destino" aria-hidden="true"><i></i><b></b></div><div class="letreiro" aria-live="polite"><p></p><h2></h2><small></small></div><div class="avisos" aria-live="polite"></div><div class="ganho" aria-live="polite"></div><div class="dica"></div>
      <div class="cartao" hidden><p class="tipo"></p><h3></h3><p class="fala"></p><p class="paga"></p><button type="button" class="b forte"><span></span><kbd>Enter</kbd></button></div><div class="cortina"></div>`;
    const $ = s => raiz.querySelector(s); this.bus = new Bussola($('.bussola canvas')); this.leque = $('.leque'); this.kmh = $('.velocimetro b'); this.mar = $('.marcha'); this.tar = $('.tarefa'); this.des = $('.destino'); this.desI = $('.destino i'); this.desT = $('.destino b'); this.let = $('.letreiro'); this.avisos = $('.avisos'); this.gan = $('.ganho'); this.car = $('.cartao'); this.cor = $('.cortina'); this.dicaEl = $('.dica');
    const T = s => this.tar.querySelector(s); this.tn = T('.nome'); this.tt = T('.tempo'); this.tl = T('.linha'); this.tm = T('.medidor'); this.tms = T('.medidor span'); this.tmi = T('.medidor i'); $('.bussola').addEventListener('click', () => acoes.mapa()); this.car.querySelector('button').addEventListener('click', () => acoes.aceita());
  }
  mostra(b) { this.raiz.classList.toggle('ver', b); if (b) { this.bus.mede(); this.cartao(null); } }
  /** Troca o mostrador para o carro de agora. */
  carro(f) { const max = Math.ceil((f.pronta.vmax * 1.10) / 20) * 20; if (max !== this.max) { this.max = max; this.leque.innerHTML = mostrador(max); this.pont = this.leque.querySelector('.ponteiro'); } this.antes.a = null; }

  quadro(p, dt, pos, cam) {
    const c = p.carro, A = this.antes; this.t += dt; const vk = Math.abs(c.vf) * 3.6, treme = vk > 3 ? Math.sin(this.t * 31) * 0.25 + Math.sin(this.t * 17) * 0.2 : 0; this.vk = (this.vk || 0) + (vk - (this.vk || 0)) * Math.min(1, dt * 9); const a = Math.round((-ABRE + lim(this.vk + treme, 0, this.max) / this.max * ABRE * 2) * 5) / 5; if (a !== A.a) { A.a = a; this.pont.style.transform = `rotate(${a}deg)`; }
    if (this.t - (this.tk || 0) > 0.09) { this.tk = this.t; const k = Math.round(vk), m = c.marcha < 0 ? 'R' : vk < 1 && !c.com.gas ? 'N' : String(c.marcha); if (k !== A.k) this.kmh.textContent = A.k = k; if (m !== A.m) this.mar.textContent = A.m = m; if (p.trabalho) this.poeTarefa(p.trabalho.info); }
    this.bus.quadro(p, pos.x, pos.z, p.rumoMapa ?? c.h, dt); if ((this.tCaixa = (this.tCaixa || 0) - dt) < 0) { this.tCaixa = 0.4; const q = this.tar.hidden ? null : this.tar.getBoundingClientRect(); this.caixa = q && q.width ? [q.left - 36, q.right + 36, q.bottom] : null; this.placa = null; if (this.let.classList.contains('ver')) { const r = document.createRange(); r.selectNodeContents(this.let.children[1]); const n = r.getBoundingClientRect(); if (n.width) this.placa = [n.left - 32, n.right + 32, n.top - 18, n.bottom + 46]; } } this.destino(p, cam);
  }

  /** Marcador do destino: em cima do lugar ou na borda da tela, com a distância. */
  destino(p, cam) {
    const A = this.antes, a = p.alvo, c = p.carro, d = a ? Math.hypot(a.x - c.x, a.z - c.z) : 0, ver = !!a && !(a.rota && !a.nome) && d > 14; if (ver !== A.dv) { A.dv = ver; this.des.classList.toggle('ver', ver); } if (!ver) return; const v = this.v.set(a.x, a.y + 4.5, a.z).project(cam), W = innerWidth, H = innerHeight; let x = v.x, y = v.y; const atras = v.z > 1; if (atras) { x = -x; y = -y; } const fora = atras || Math.abs(x) > 0.90 || y > 0.66 || y < -0.5; if (fora) { const m = Math.max(Math.abs(x) / 0.86, y > 0 ? y / 0.60 : -y / 0.24, 1e-3); if (m > 1 || atras) { x /= m; y /= m; } }
    const px = (x + 1) / 2 * W, q = this.caixa; let py = (1 - y) / 2 * H; if (q && px > q[0] && px < q[1]) py = Math.max(py, q[2] + (fora ? 16 : 40));   // nunca por cima da caixa do trabalho
    const n = this.placa, some = !!n && px > n[0] && px < n[1] && py > n[2] && py < n[3]; if (some !== A.ds) { A.ds = some; this.des.classList.toggle('some', some); }   // o nome da cidade passa: a seta espera
    this.des.style.transform = `translate(${px.toFixed(1)}px,${py.toFixed(1)}px)`; if (fora !== A.df) { A.df = fora; this.des.classList.toggle('fora', fora); } const ang = fora ? Math.round(Math.atan2(-y * H, x * W) * 57.3) : 90; if (ang !== A.da) { A.da = ang; this.desI.style.transform = `rotate(${ang}deg)`; }
    const t = d > 950 ? `${(d / 1000).toFixed(1).replace('.', ',')} km` : `${Math.round(d / 10) * 10} m`; if (t !== A.dt) this.desT.textContent = A.dt = t; const k = a.cor || '#ffc81a'; if (k !== A.dk) { A.dk = k; this.des.style.setProperty('--k', k); }
  }

  /** Quadro do trabalho em andamento: { nome, tipo, tempo, linha, barra: { nome, v (0 a 100), neutra } }. */
  tarefa(info) { this.tar.hidden = !info; this.at = {}; if (info) { this.tar.style.setProperty('--k', COR_TIPO[info.tipo]); this.poeTarefa(info); } }
  poeTarefa(i) {
    const A = this.at || (this.at = {}), t = i.tempo === null ? '' : relogio(i.tempo); if (A.n !== i.nome) this.tn.textContent = A.n = i.nome; if (A.t !== t) this.tt.textContent = A.t = t; if (A.l !== i.linha) this.tl.textContent = A.l = i.linha; const b = i.barra; if (A.b !== !!b) { A.b = !!b; this.tm.hidden = !b; }
    if (b) { if (A.bn !== b.nome) this.tms.textContent = A.bn = b.nome; const v = Math.round(lim(b.v, 0, 100)); if (A.bv !== v) { this.tmi.style.setProperty('--v', v / 100); if (!b.neutra && A.bv !== undefined && v < A.bv - 1) { this.tm.classList.remove('cai'); void this.tm.offsetWidth; this.tm.classList.add('cai'); } A.bv = v; this.tm.classList.toggle('mal', !b.neutra && v < 40); } }
    const pressa = i.tempo !== null && i.tempo < 10 && ['carga', 'pessoa', 'deriva'].includes(i.tipo); if (pressa !== A.p) { A.p = pressa; this.tar.classList.toggle('pressa', pressa); }
  }

  /** Placa do lugar em que o carro entrou. */
  lugar(l, novo) { if (this.convite) return; const e = this.let; e.classList.toggle('baixo', !this.tar.hidden); e.classList.remove('ver'); void e.offsetWidth; e.children[0].textContent = novo ? 'Novo lugar' : ''; e.children[0].hidden = !novo; e.children[1].textContent = l.nome; e.children[2].textContent = l.sub; e.classList.add('ver'); this.tCaixa = 0; clearTimeout(this.tl1); this.tl1 = setTimeout(() => e.classList.remove('ver'), 4200); }
  /** Convite de trabalho (ou da oficina) quando o carro entra no anel. */
  cartao(d) {
    this.raiz.classList.toggle('convite', !!d);
    const e = this.car; if (!d) { e.hidden = true; this.convite = null; return; } if (this.convite === d) return; this.convite = d; e.hidden = false; const $ = s => e.querySelector(s), fixo = FIXOS[d]; e.style.setProperty('--k', fixo ? COR_TIPO[d] || '#f7f4ec' : COR_TIPO[d.tipo]); $('.tipo').innerHTML = fixo ? fixo[0] : `${NOME_TIPO[d.tipo]}${this.prefs && this.prefs.feitos[d.id] ? medalha(this.prefs.feitos[d.id]) : ''}`;
    $('h3').textContent = fixo ? fixo[1] : d.nome; $('.fala').textContent = fixo ? fixo[2] : d.texto; $('.paga').innerHTML = fixo ? '' : `${MOEDA}até ${milhar(Math.round(d.paga * VEZES[this.prefs ? this.prefs.dif : 1] / 5) * 5)}<small>${d.chefe}</small>`; $('.b span').textContent = fixo ? fixo[3] : 'Aceitar'; this.let.classList.remove('ver');
  }
  avisa(txt, tipo = '', dura = 1.2, sub = '') { const e = document.createElement('div'); e.className = 'aviso ' + tipo; e.textContent = txt; if (sub) { const s = document.createElement('small'); s.textContent = sub; tipo === 'fala' ? e.prepend(s) : e.append(s); } e.style.setProperty('--dura', dura + 's'); if (tipo === 'num') this.avisos.replaceChildren(); while (this.avisos.childElementCount > 1) this.avisos.firstChild.remove(); this.avisos.append(e); setTimeout(() => e.remove(), dura * 1000); }
  ganhou(n, motivo) { const e = this.gan; e.classList.remove('ver'); void e.offsetWidth; e.innerHTML = `<b>${MOEDA}+${milhar(n)}</b><span></span>`; e.lastChild.textContent = motivo; e.classList.add('ver'); clearTimeout(this.tg); this.tg = setTimeout(() => e.classList.remove('ver'), 3200); }
  dica(txt) { if (txt === this.antes.dica) return; this.antes.dica = txt; if (txt) this.dicaEl.textContent = txt; this.dicaEl.classList.toggle('ver', !!txt); }
  /** Cortina de tinta: fecha, faz e abre. */
  apaga(faz) { if (this.fechando) { this.fila = faz; return; } this.fechando = true; this.cor.classList.add('fecha'); setTimeout(() => { try { faz(); } finally { const f = this.fila; this.fila = null; if (f) f(); setTimeout(() => { this.cor.classList.remove('fecha'); this.fechando = false; }, 90); } }, 230); }
}
export { TAU };
