// Motor de desenho: tela, qualidade que se ajusta sozinha ao aparelho e troca de estádio.
import * as THREE from './lib/three.module.min.js';
import { carregaModelo } from './modelo.js';
import { carregaEstadio } from './estadio3d.js';
import { criaTorcida } from './torcida.js';
import { estadioDe } from './dados.js';

// [pontos por pixel de tela (no máximo), parte da torcida, lado do mapa de sombra]
const NIVEIS = [[2, 1, 1536], [1.6, 1, 1536], [1.3, 0.8, 1024], [1.1, 0.6, 1024], [0.9, 0.45, 1024], [0.72, 0.3, 768]];
/** Devolve a memória de vídeo das peças de um modelo que saiu de uso. */
const solta = m => { for (const k in m.pecas) m.pecas[k].geo && m.pecas[k].geo.dispose(); };
const movel = matchMedia('(pointer: coarse)').matches;

export class Motor {
  constructor(canvas, prefs) {
    this.prefs = prefs; this.canvas = canvas;
    const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', stencil: false });
    r.toneMapping = THREE.ACESFilmicToneMapping; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap; r.info.autoReset = false;
    this.E = null; this.soma = 0; this.conta = 0; this.calma = 0; this.folga = 0; this.teste = 0; this.nivel = this.inicial();
    canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); this.perdido = true; }); canvas.addEventListener('webglcontextrestored', () => location.reload());
  }

  inicial() { const q = this.prefs.qualidade; return q === 'alta' ? 0 : q === 'leve' ? 4 : Math.min(5, Math.max(movel ? 1 : 0, (this.prefs.nivel || 0) - 1)); }      // a cada abertura tenta um nível acima do que ficou da última vez
  get leve() { return this.nivel >= 3; }
  async modelos() { const [carros, goleiros] = await Promise.all([carregaModelo('modelos/carros.json'), carregaModelo('modelos/goleiros.json')]); return { carros, goleiros }; }

  /** Carro completo (motor à mostra, capô que abre) para a garagem. Guarda os três últimos. */
  detalhe(id) {
    const g = this.garagem || (this.garagem = new Map()); let p = g.get(id); if (p) g.delete(id); else { p = carregaModelo(`modelos/garagem_${id}.json`); p.catch(() => g.delete(id)); }
    g.set(id, p); if (g.size > 3) { const [velho, m] = g.entries().next().value; g.delete(velho); m.then(solta).catch(() => {}); } return p;
  }

  /** Os cinco motores de um carro, para a oficina. Guarda os três últimos. */
  motores(id) {
    const g = this.oficina || (this.oficina = new Map()); let p = g.get(id); if (p) g.delete(id); else { p = carregaModelo(`modelos/motor_${id}.json`); p.catch(() => g.delete(id)); }
    g.set(id, p); if (g.size > 3) { const [velho, m] = g.entries().next().value; g.delete(velho); m.then(solta).catch(() => {}); } return p;
  }

  /** Carrega um estádio (joga fora o anterior). avanca(0 a 1) informa o progresso. */
  async estadio(id, cores, avanca = () => {}) {
    if (this.E && this.E.id === id) return this.E;
    const velho = this.E; this.E = null; if (velho) { velho.texTorcida.dispose(); velho.descarta(); }
    const [E, tex] = await Promise.all([carregaEstadio(estadioDe(id), this.r, { cores, avanca }), new THREE.TextureLoader().loadAsync(`tex/torcida_${id === 'coliseu' ? 'romanos' : { maracana: 'brasil', toquio: 'toquio', antartida: 'pinguins', lua: 'lua' }[id]}.png`)]);
    tex.colorSpace = THREE.NoColorSpace; tex.anisotropy = 2; E.texTorcida = tex;
    if (E.modelo.pecas.torcida) { E.torcida = criaTorcida(E.modelo.pecas.torcida, tex, E.vis.torcida, E.u); E.cena.add(E.torcida); }
    this.E = E; this.aplica(); this.zera(); return E;
  }

  aplica() {
    const [pr, parte, sombra] = NIVEIS[this.nivel], r = this.r; r.setPixelRatio(Math.min(devicePixelRatio || 1, pr) * (this.nivel > 3 && !movel ? 1 : 1)); this.tela();
    const E = this.E; if (!E) return; if (E.torcida) { const n = E.torcida.geometry.instanceCount = Math.round(E.torcida.userData.total * parte); if (E.torcida.userData.luzes) E.torcida.userData.luzes.geometry.instanceCount = n; }
    const s = E.sol.shadow; if (s.mapSize.x !== sombra) { s.mapSize.set(sombra, sombra); if (s.map) { s.map.dispose(); s.map = null; } }
  }

  /** Contador de quadros por segundo no canto da tela (opção do jogador). */
  conta_fps(b) { if (b && !this.fps) { this.fps = document.createElement('p'); this.fps.id = 'fps'; document.body.append(this.fps); this.fn = this.ft = 0; } else if (!b && this.fps) { this.fps.remove(); this.fps = null; } }

  tela() { const w = innerWidth, h = innerHeight; this.r.setSize(w, h, false); this.w = w; this.h = h; }
  zera() { this.soma = this.conta = 0; this.calma = 1.5; }

  /** Média do tempo entre quadros: se o aparelho não acompanha, baixa um nível; se sobra folga no celular, experimenta a imagem mais nítida uma vez. */
  mede(dt) {
    if (this.fps) { this.fn++; this.ft += dt; if (this.ft > 0.5) { this.fps.textContent = `${Math.round(this.fn / this.ft)} fps`; this.fn = this.ft = 0; } }
    if (this.prefs.qualidade !== 'auto' || document.hidden) return; if (this.calma > 0) { this.calma -= dt; return; } if (dt > 0.25) return;
    this.soma += dt; if (++this.conta < 50) return; const m = this.soma / this.conta; this.soma = this.conta = 0;
    if (this.teste) { const caiu = m > this.teste; this.teste = --this.voltas > 0 && !caiu ? this.teste : 0; if (caiu) { this.nivel = 1; this.aplica(); this.calma = 1.2; } return; }
    if (movel && this.nivel === 1 && !this.tentou && m < 1 / 57) { if (++this.folga > 3) { this.tentou = true; this.teste = m < 1 / 75 ? m * 1.12 : 1 / 55; this.voltas = 6; this.nivel = 0; this.aplica(); this.calma = 1.2; } return; } this.folga = 0;
    if (m > 1 / 48 && this.nivel < NIVEIS.length - 1) { this.nivel += m > 1 / 30 ? 2 : 1; this.nivel = Math.min(this.nivel, NIVEIS.length - 1); this.prefs.nivel = this.nivel; this.aplica(); this.calma = 1.2; this.aoMudar && this.aoMudar(); }
  }

  desenha(cena, cam) { if (this.perdido) return; this.r.toneMappingExposure = this.E ? this.E.vis.exposicao : 1; this.r.info.reset(); this.r.render(cena, cam); }
}
