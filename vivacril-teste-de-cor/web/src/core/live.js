// Controlador da segmentação ao vivo (puro, testado em Node): junta o rastreador de movimento, a observação por superfície
// (parede/piso/teto + veto de objetos) e o estado de máscara com fusão no tempo.
//
// Fluxo por quadro da câmera:  onFrame(cinza) -> rastreia o movimento e guarda no histórico (ids de quadro);
//   begin() -> anota o id do quadro que vai para o modelo;  ...atraso do modelo...;  onProbs(id, probs) -> funde a nova
//   observação ao estado levando-a do quadro `id` ao referencial do estado;  render() -> máscara vista do quadro ATUAL.
import { MotionTracker } from './motion.js';
import { MotionLog, apply, identity, isFinite3, mul } from './transform.js';
import { MaskPipeline } from './mask.js';
import { Observer, OBS_DEFAULTS } from './surfaces.js';

export const MASK_SIZE = 128;
const HISTORY = 240;                     // ~8 s a 30 quadros/s: quanto atraso o modelo pode ter sem perder o referencial
const STALE_FRAMES = 24;                 // estado mais velho que isto (~0,8 s) ganha margem de segurança

export class LiveSegmentation {
  constructor({ size = MASK_SIZE } = {}) {
    this.size = size;
    this.tracker = new MotionTracker();
    this.log = new MotionLog(HISTORY);
    this.pipe = new MaskPipeline(size);
    this.observer = new Observer(size);
    this.enabled = { wall: true, floor: false, ceiling: false };
    this.params = OBS_DEFAULTS;
    this._lost = new Int32Array(HISTORY);    // contagem acumulada de quadros em que o rastreio falhou
    this.probs = null;                       // últimas probabilidades 32x32x32 (cópia própria)
    this.probsFrame = -1;
    this.lastTrack = null;
    this.busy = false;                       // há uma inferência em andamento
    this.extMotion = 0;                      // 0..1: movimento medido por outro sensor (giroscópio), p/ cenas sem textura
    this.shake = 0;                          // 0..1: movimento recente da câmera medido pelo rastreador
    this.integrations = 0;
    this._M = new Float64Array(9);
    this._scene = null; this._sceneId = -1;  // pose acumulada da textura e o quadro em que ela vale
  }

  reset() {
    this.tracker.reset(); this.log.reset(); this.pipe.reset();
    this._lost.fill(0);
    this.probs = null; this.probsFrame = -1; this.lastTrack = null; this.busy = false; this.shake = 0; this.integrations = 0;
    this._scene = null; this._sceneId = -1;
  }

  /** Id do quadro atual (aumenta a cada onFrame). */
  get frameId() { return this.log.id; }

  /** @param gray imagem em tons de cinza (w*h) do quadro novo. @returns resultado do rastreador */
  onFrame(gray, w, h) {
    const res = this.tracker.track(gray, w, h);
    const id = this.log.push(res.D);
    this._lost[id % HISTORY] = this._lost[(id - 1 + HISTORY) % HISTORY] * (id > 0 ? 1 : 0) + (res.ok ? 0 : 1);
    this.lastTrack = res;
    this.shake = 0.8 * this.shake + 0.2 * Math.min(1, res.motion / 0.012);
    return res;
  }

  /** Marca o início de uma inferência sobre o quadro atual. @returns id do quadro. */
  begin() { this.busy = true; return this.log.id; }
  /** Inferência terminou sem resultado utilizável (erro). */
  abort() { this.busy = false; }

  /** Quantos quadros com rastreio perdido há entre a e b? (>0: a transformação entre eles não é confiável) */
  _lostBetween(a, b) {
    if (a > b) { const t = a; a = b; b = t; }
    if (b - a >= HISTORY) return HISTORY;
    return this._lost[b % HISTORY] - this._lost[a % HISTORY];
  }

  /** Volta ao vivo depois de uma pausa (revisão da foto): o rastreador recomeça e o próximo resultado substitui o estado. */
  resume() {
    this.tracker.reset();
    const id = this.log.push(identity());
    this._lost[id % HISTORY] = this._lost[(id - 1 + HISTORY) % HISTORY] + 1;
    this.busy = false; this.lastTrack = null; this.shake = 0;
  }

  /**
   * Resultado do modelo para o quadro `frameId`.
   * @param probs Float32Array(32*32*32) com as probabilidades por classe (célula-major)
   * @returns {Float32Array} a observação (n*n) — buffer reutilizado, copie se for guardar
   */
  onProbs(frameId, probs) {
    this.busy = false;
    if (!this.probs || this.probs.length !== probs.length) this.probs = new Float32Array(probs.length);
    this.probs.set(probs);
    this.probsFrame = frameId;
    const obs = this.observer.observe(this.probs, this.enabled, this.params);
    this._integrate(obs, frameId, { shares: this.observer.shares(this.probs, this.enabled) });
    return obs;
  }

  _integrate(obs, frameId, opts) {
    const pipe = this.pipe;
    let Mso = null, lost = false, keepAux = true;
    if (pipe.hasState) {
      Mso = this.log.relative(pipe.frameId, frameId);
      const nLost = Mso ? this._lostBetween(pipe.frameId, frameId) : HISTORY;
      lost = !Mso || nLost > 0;
      keepAux = nLost <= 3;                                    // poucos quadros perdidos: exclusões/seleção ainda valem
    }
    pipe.integrate(obs, Mso, { frameId, lost, keepAux, ...opts });
    this.integrations++;
  }

  /** Muda as superfícies a pintar e refaz a máscara na hora com as últimas probabilidades. */
  setEnabled(enabled) {
    this.enabled = { wall: !!enabled.wall, floor: !!enabled.floor, ceiling: !!enabled.ceiling };
    this.pipe.clearSelection();
    if (this.probs) {
      const obs = this.observer.observe(this.probs, this.enabled, this.params);
      this._integrate(obs, this.probsFrame, { up: 1, down: 1, shares: this.observer.shares(this.probs, this.enabled) });
    }
  }

  /** Margem de segurança (px da máscara) retirada da borda: só quando a máscara não pode ser confiável. */
  erodeRadius() {
    const t = this.lastTrack;
    let r = 0;
    if (t && !t.ok) r = 2;                                          // rastreio perdido: sem compensação
    else if (t && t.flat && Math.max(this.extMotion, this.shake) > 0.5) r = 1;   // sem textura para rastrear e a mão mexe
    if (this.log.id - this.pipe.frameId > STALE_FRAMES) r = Math.max(r, 1);       // segmentação velha
    return r;
  }

  /** Máscara (R8, size*size) vista do quadro atual. Buffer reutilizado. */
  render() {
    const pipe = this.pipe;
    if (!pipe.hasState) return pipe.out.fill(0);
    const M = this.log.relative(pipe.frameId, this.log.id, this._M);
    if (!M) return pipe.out.fill(0);                                // estado saiu do histórico: aguarda a próxima segmentação
    return pipe.render(M, { erode: this.erodeRadius() });
  }

  /** Frações de teto/piso vistas do quadro atual, ou null se só há uma superfície. */
  renderShares() {
    const M = this.pipe.shares && this.log.relative(this.pipe.frameId, this.log.id, this._M);
    return M ? this.pipe.renderShares(M) : null;
  }

  /**
   * Quadro atual -> referencial fixo da cena: a textura do acabamento fica presa à parede quando a câmera se mexe. Se o rastreio se
   * perde ou a escala acumulada foge do razoável, a textura é ancorada de novo onde está (a posição do desenho é arbitrária).
   */
  sceneMatrix() {
    const t = this.lastTrack, step = this._scene ? this.log.relative(this._sceneId, this.log.id) : null;
    let M = step && !(t && !t.ok) ? mul(this._scene, step) : identity();
    const s = Math.sqrt(Math.abs(M[0] * M[4] - M[1] * M[3]));
    if (!isFinite3(M) || s < 0.4 || s > 2.5) M = identity();
    this._scene = M; this._sceneId = this.log.id;
    return M;
  }

  /** Coordenadas do quadro atual (0..1) -> referencial do estado. */
  toState(u, v) {
    const M = this.log.relative(this.pipe.frameId, this.log.id, this._M);
    return M ? apply(M, u, v) : [u, v];
  }

  /** Toque numa parede: pinta só ela. false se não há parede ali. */
  select(u, v) {
    const [su, sv] = this.toState(u, v);
    return this.pipe.selectAt(su, sv);
  }

  /** Exclui da pintura a região (Uint8 size*size, referencial do quadro atual). @returns pixels excluídos */
  exclude(region) {
    const M = this.log.relative(this.pipe.frameId, this.log.id, this._M);
    return this.pipe.addExclusion(region, M || this._identity());
  }

  _identity() { return new Float64Array([1, 0, 0, 0, 1, 0, 0, 0, 1]); }

  /** Classe mais provável sob (u,v) do quadro atual segundo o último resultado do modelo (-1 se não há). */
  classAt(u, v) {
    if (!this.probs) return -1;
    const M = this.log.relative(this.probsFrame, this.log.id, this._M);
    const [pu, pv] = M ? apply(M, u, v) : [u, v];
    return this.observer.classAt(this.probs, pu, pv);
  }

  /** Leva o estado ao referencial do quadro atual (para congelar na revisão: pincel e captura usam este quadro). */
  freezeToCurrent() {
    const pipe = this.pipe;
    if (!pipe.hasState) return;
    const M = this.log.relative(pipe.frameId, this.log.id, this._M);
    if (M) pipe.rebase(M, this.log.id);
  }

  /** Foto avulsa: uma única segmentação, sem rastreio. */
  loadStill(probs) {
    this.reset();
    this.probs = Float32Array.from(probs);
    this.probsFrame = 0;
    const obs = this.observer.observe(this.probs, this.enabled, this.params);
    this.pipe.integrate(obs, null, { frameId: 0, shares: this.observer.shares(this.probs, this.enabled) });
    return obs;
  }
}
