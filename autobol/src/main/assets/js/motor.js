// Motor de desenho: tela, qualidade que se ajusta sozinha ao aparelho e troca de estádio.
import * as THREE from './lib/three.module.min.js';
import { carregaModelo } from './modelo.js';
import { alivia } from './sombra.js';
import { CHAPA, carregaChapa } from './mundo/chapa.js';
import { prendeCarro } from './lata3d.js';
import { Ritmo } from './ritmo.js';
import { carregaEstadio } from './estadio3d.js';
import { criaTorcida } from './torcida.js';
import { estadioDe } from './dados.js';

// [nitidez (1 = 2 pontos por pixel de tela), parte da torcida, lado da imagem de sombra, capricho no piso visto de lado] em cada nível de qualidade
const NIVEIS = [[1, 1, 1536, 8], [0.85, 1, 1536, 6], [0.72, 0.9, 1024, 4], [0.62, 0.75, 1024, 4], [0.53, 0.6, 1024, 2], [0.45, 0.45, 768, 2], [0.38, 0.3, 768, 1]];
/** Níveis que cada opção de imagem pode usar: [melhor, pior, por onde começa]. Todas baixam sozinhas para segurar os 60 quadros por segundo. */
const FAIXA = { auto: [0, 6], alta: [0, 3, 0], leve: [4, 6, 4] };
const PONTOS = 3.7e6;                                       // teto de pontos na tela inteira (telas enormes)
/** Devolve a memória de vídeo das peças de um modelo que saiu de uso. */
const solta = m => { for (const k in m.pecas) m.pecas[k].geo && m.pecas[k].geo.dispose(); };
const movel = matchMedia('(pointer: coarse)').matches;

/** Revelação de foto: a curva de filme, com as cores muito vivas desbotando um pouco no claro (e mais barata que a do three.js). */
THREE.ShaderChunk.tonemapping_pars_fragment = THREE.ShaderChunk.tonemapping_pars_fragment.replace('vec3 CustomToneMapping( vec3 color ) { return color; }', `vec3 CustomToneMapping( vec3 color ) {
  vec3 c = color * toneMappingExposure * 0.92; c = vec3( dot( c, vec3( 0.880, 0.080, 0.040 ) ), dot( c, vec3( 0.055, 0.895, 0.050 ) ), dot( c, vec3( 0.045, 0.095, 0.860 ) ) );
  return clamp( c * ( 2.51 * c + 0.03 ) / ( c * ( 2.43 * c + 0.59 ) + 0.14 ), 0.0, 1.0 ); }`);

export class Motor {
  constructor(canvas, prefs) {
    this.prefs = prefs; this.canvas = canvas;
    const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', stencil: false });
    r.toneMapping = THREE.CustomToneMapping; r.info.autoReset = false; r.setClearColor(0xffffff, 1); this.presos = new Set();
    this.E = null; this.ritmo = new Ritmo({ pesos: NIVEIS.map(n => n[0] * n[0]) }); this.escolhe();
    canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); this.perdido = true; }); canvas.addEventListener('webglcontextrestored', () => location.reload());
  }

  /** Aplica a opção de imagem do jogador. No automático, começa pelo nível em que o aparelho ficou da última vez. */
  escolhe() { const [melhor, pior, um] = FAIXA[this.prefs.qualidade] || FAIXA.auto; this.ritmo.faixa(melhor, pior, um ?? (this.prefs.imagem >= 0 ? this.prefs.imagem : movel ? 1 : 0)); this.muda = true; }
  get nivel() { return this.ritmo.nivel; }
  get leve() { return this.nivel >= 4; }
  async modelos() {
    const [carros, goleiros] = await Promise.all([carregaModelo('modelos/carros.json'), carregaModelo('modelos/goleiros.json'), carregaChapa()]); for (const id in carros.extras) prendeCarro(carros, id);
    for (const { pecas } of [carros, goleiros]) for (const k in pecas) if (!k.endsWith('_vidro')) alivia(pecas[k].geo, pecas[k].esc); return { carros, goleiros };
  }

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

  /** Joga fora o cenário de agora. */
  despeja() { const velho = this.E; this.E = null; if (velho) { if (velho.texTorcida) velho.texTorcida.dispose(); velho.descarta(); } }
  /** Carrega o mundo aberto no lugar do estádio. */
  async mundo(hora, avanca = () => {}) {
    if (this.E && this.E.mundo) return this.E; const { carregaMundo } = await import('./mundo/mundo.js'); this.despeja(); const E = await carregaMundo(this.r, { hora, avanca, aniso: this.nivel < 3 ? 4 : 2 }); this.E = E; this.aplica(); this.zera(); return E;
  }

  /** Carrega um estádio (joga fora o anterior). avanca(0 a 1) informa o progresso. */
  async estadio(id, cores, avanca = () => {}) {
    if (this.E && this.E.id === id) return this.E;
    this.despeja();
    const [E, tex] = await Promise.all([carregaEstadio(estadioDe(id), this.r, { cores, avanca }), new THREE.TextureLoader().loadAsync(`tex/torcida_${id === 'coliseu' ? 'romanos' : { maracana: 'brasil', toquio: 'toquio', antartida: 'pinguins', lua: 'lua' }[id]}.png`)]);
    tex.colorSpace = THREE.NoColorSpace; tex.anisotropy = 2; E.texTorcida = tex;
    if (E.modelo.pecas.torcida) { E.torcida = criaTorcida(E.modelo.pecas.torcida, tex, E.vis.torcida, E.u); E.cena.add(E.torcida); }
    this.E = E; this.aplica(); this.zera(); return E;
  }

  aplica() {
    const [, parte, sombra, lado] = NIVEIS[this.nivel]; this.muda = false; this.tela(); if (CHAPA.value) this.filtra(CHAPA.value, Math.max(1, lado / 2));
    const E = this.E; if (!E) return; if (E.mundo) { E.qualidade(this.nivel, sombra); if (this.aoMudar) this.aoMudar(); return; } if (E.torcida) { const n = E.torcida.geometry.instanceCount = Math.round(E.torcida.userData.total * parte); if (E.torcida.userData.luzes) E.torcida.userData.luzes.geometry.instanceCount = n; }
    E.sombra.tamanho(sombra); this.filtra(E.u.uPiso.value, lado); this.filtra(E.u.uPlacas.value, lado);
  }

  /** Muda a filtragem de uma textura que já está na placa de vídeo, sem mandar a imagem de novo. */
  filtra(t, lado) {
    const r = this.r, gl = r.getContext(), x = r.extensions.get('EXT_texture_filter_anisotropic'); t.anisotropy = lado; const w = r.properties.get(t).__webglTexture; if (!x || !w) return;
    r.state.activeTexture(gl.TEXTURE0); r.state.bindTexture(gl.TEXTURE_2D, w); gl.texParameterf(gl.TEXTURE_2D, x.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(lado, r.capabilities.getMaxAnisotropy())); r.state.unbindTexture();
  }

  /** Contador de quadros por segundo no canto da tela (opção do jogador). */
  conta_fps(b) { if (b && !this.fps) { this.fps = document.createElement('p'); this.fps.id = 'fps'; document.body.append(this.fps); this.fn = this.ft = 0; } else if (!b && this.fps) { this.fps.remove(); this.fps = null; } }

  tela() { const w = innerWidth, h = innerHeight; this.r.setPixelRatio(Math.min(devicePixelRatio || 1, 2, Math.sqrt(PONTOS / (w * h))) * NIVEIS[this.nivel][0]); this.r.setSize(w, h, false); this.w = w; this.h = h; }
  zera() { this.ritmo.zera(1.2); }

  /** Tempo do último quadro: o regente decide se muda a qualidade. livre = ninguém está jogando agora. A mudança vale a partir do próximo desenho. */
  mede(dt, livre) {
    if (this.fps) { this.fn++; this.ft += dt; if (this.ft > 0.5) { this.fps.textContent = `${Math.round(this.fn / this.ft)} fps`; this.fn = this.ft = 0; } }
    if (document.hidden || !this.ritmo.quadro(dt, livre)) return; this.muda = true; if (this.prefs.qualidade === 'auto') { this.prefs.imagem = this.nivel; this.prefs.salva(); }
  }

  /** Prepara tudo o que está na cena, até o que ainda está escondido (confete, rastro, chamas), para nada engasgar no meio do jogo. */
  async aquece(cam) {
    const { r, E } = this, some = []; if (this.muda) this.aplica(); E.cena.updateMatrixWorld(); await Promise.race([r.compileAsync(E.cena, cam), new Promise(ok => setTimeout(ok, 5000))]); if (this.E !== E) return;
    E.cena.traverse(o => { if (!o.visible) { some.push(o); o.visible = true; } }); this.desenha(E.cena, cam); for (const o of some) o.visible = false; this.desenha(E.cena, cam);
    // guarda um exemplar de cada programa: a próxima partida usa os mesmos em vez de montar tudo de novo
    const guarda = m => { const q = r.properties.get(m), p = q.currentProgram; if (!p || this.presos.has(p)) return; this.presos.add(p); if (m.isShaderMaterial) m.dispose = () => { m.uniforms = q.uniforms = {}; q.uniformsList = null; }; else p.usedTimes++; };
    guarda(E.sombra.mat); E.cena.traverse(o => { if (o.material) guarda(o.material); });
  }

  desenha(cena, cam) {
    if (this.perdido) return; if (this.muda) this.aplica(); const { r, E } = this; r.toneMappingExposure = E ? E.vis.exposicao : 1; r.info.reset();
    cena.updateMatrixWorld(); if (E && E.mundo) E.prepara(cam); if (E) E.sombra.desenha(r, cena); r.render(cena, cam);
  }
}
