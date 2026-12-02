// Dicas na hora certa (puro, testado em Node). Regras: UMA dica por vez; só depois de o app MEDIR o problema por alguns
// segundos seguidos; com intervalo mínimo entre dicas; sem cobrir outro aviso que ainda está na tela; cada dica aparece
// poucas vezes por sessão (as de "descoberta" só uma vez na vida do app, guardadas em `store`).

const ARTIGO = { wall: 'uma parede', ceiling: 'o teto', floor: 'o piso' };

/** "uma parede", "uma parede ou o teto", "uma parede, o teto ou o piso": só o que está marcado em "Pintar". */
export function targetsText(surfaces = { wall: true }) {
  const list = ['wall', 'ceiling', 'floor'].filter((k) => surfaces[k]).map((k) => ARTIGO[k]);
  if (!list.length) return ARTIGO.wall;
  return list.length === 1 ? list[0] : `${list.slice(0, -1).join(', ')} ou ${list[list.length - 1]}`;
}

/** Fração dos valores de uma máscara/observação (0..1) acima de `thr`: quanto do quadro é pintável. */
export function coverageOf(obs, thr = 0.5) {
  let n = 0;
  for (let i = 0; i < obs.length; i++) if (obs[i] > thr) n++;
  return obs.length ? n / obs.length : 0;
}

/**
 * Brilho médio e fração "estourada" de uma miniatura RGBA (amostra a cada `stride` pixels: custo desprezível).
 * @returns {{luma:number, clipped:number}} luma linear aproximada 0..1; clipped = fração de pixels com algum canal >= 250
 */
export function frameStats(rgba, stride = 8) {
  const px = rgba.length >> 2;
  let sum = 0, clip = 0, n = 0;
  for (let i = 0; i < px; i += stride) {
    const o = i << 2;
    const r = rgba[o], g = rgba[o + 1], b = rgba[o + 2];
    const y = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
    sum += y * y;                                   // gama 2 ~ linearização: dispensa a tabela sRGB
    if (r >= 250 || g >= 250 || b >= 250) clip++;
    n++;
  }
  return n ? { luma: sum / n, clipped: clip / n } : { luma: 0.3, clipped: 0 };
}

/** Limiares (medidos só em imagens sintéticas: ajuste com aparelhos reais). */
export const TIP_LIMITS = {
  noWall: 0.02,          // menos de 2% do quadro é pintável
  dark: { wall: 0.12, frame: 0.10 },   // parede E quadro escuros (uma parede já pintada de escuro, com o resto claro, não conta)
  bright: { wall: 0.85, clipped: 0.30 },
  shake: 0.6,
};

const RULES = [
  {
    id: 'noWall', sustainMs: 5000, maxShows: 2, rearmMs: 45000, ms: 8000,
    when: (s) => s.coverage !== null && s.coverage !== undefined && s.coverage < TIP_LIMITS.noWall,
    text: (s) => `Não achei ${targetsText(s.surfaces)} no quadro. Aponte para ${targetsText(s.surfaces)} e chegue mais perto, sem móveis na frente.`,
  },
  {
    id: 'dark', sustainMs: 4000, maxShows: 2, rearmMs: 60000, ms: 8000,
    when: (s) => !!s.frame && !!s.lumaOk && s.wallLuma < TIP_LIMITS.dark.wall && s.frame.luma < TIP_LIMITS.dark.frame,
    text: () => 'Pouca luz aqui: acenda a luz do cômodo ou abra a cortina. No escuro a cor simulada perde a fidelidade.',
  },
  {
    id: 'bright', sustainMs: 5000, maxShows: 2, rearmMs: 60000, ms: 8000,
    when: (s) => !!s.frame && ((!!s.lumaOk && s.wallLuma > TIP_LIMITS.bright.wall) || s.frame.clipped > TIP_LIMITS.bright.clipped),
    text: () => 'Luz demais: a imagem está estourada. Afaste-se da luz direta (sol ou lâmpada forte) para ver a cor com fidelidade.',
  },
  {
    id: 'shake', sustainMs: 3000, maxShows: 2, rearmMs: 45000, ms: 7000,
    when: (s) => s.shake > TIP_LIMITS.shake,
    text: () => 'Segure o celular firme por um instante: a tinta acompanha melhor com movimentos lentos.',
  },
  {
    id: 'descobrir-cores', sustainMs: 0, maxShows: 1, rearmMs: 0, ms: 9000, persist: true,
    when: (s) => s.picks >= 4 && !s.usedAll && !s.usedFavorites,
    text: () => 'Dica: o botão de grade mostra todas as cores por tom, com busca pelo nome, e a estrela guarda as suas favoritas.',
  },
  {
    id: 'descobrir-gota', sustainMs: 0, maxShows: 1, rearmMs: 0, ms: 9000, persist: true,
    when: (s) => s.picks >= 8 && !s.usedPick,
    text: () => 'Dica: o conta-gotas mostra a cor Vivacril mais parecida com qualquer ponto da imagem (uma almofada, um quadro…).',
  },
];

/** Guarda em memória os ids das dicas de descoberta já mostradas (o app troca por um com localStorage). */
export class MemoryStore {
  constructor() { this.ids = new Set(); }
  has(id) { return this.ids.has(id); }
  add(id) { this.ids.add(id); }
}

export class TipEngine {
  /** @param opts.store {has(id), add(id)}; opts.firstDelayMs espera inicial; opts.cooldownMs intervalo entre dicas; opts.sustainScale multiplica os tempos de "seguidos" (testes) */
  constructor({ store = new MemoryStore(), firstDelayMs = 8000, cooldownMs = 15000, sustainScale = 1 } = {}) {
    this.store = store;
    this.firstDelayMs = firstDelayMs; this.cooldownMs = cooldownMs; this.sustainScale = sustainScale;
    this._activeSince = null;
    this._lastAt = -Infinity;
    this._since = new Map();          // regra -> desde quando a condição vale sem parar
    this._shows = new Map();          // regra -> quantas vezes já apareceu nesta sessão
    this._rearmAt = new Map();        // regra -> só pode aparecer de novo depois deste instante
  }

  /** Avisa que outra mensagem acabou de ser mostrada (ex.: a dica do brilho da tela ao abrir a câmera): conta para o intervalo. */
  noteShown(now) { this._lastAt = now; }

  /**
   * @param now milissegundos (relógio monotônico)
   * @param s sinais: {active, busy, wallLuma, lumaOk, frame:{luma,clipped}|null, shake, coverage:number|null, surfaces, picks, usedFavorites, usedAll, usedPick}
   *   `active` = câmera ao vivo e nada mais disputando a atenção (sem diálogo, sem modo de toque); `busy` = há um aviso na tela.
   * @returns {{id:string, text:string, ms:number}|null} a dica a mostrar agora
   */
  update(now, s) {
    if (!s || !s.active) { this._activeSince = null; this._since.clear(); return null; }
    if (this._activeSince === null) this._activeSince = now;
    for (const r of RULES) {
      if (r.when(s)) { if (!this._since.has(r.id)) this._since.set(r.id, now); }
      else this._since.delete(r.id);
    }
    if (s.busy) return null;                                        // o aviso atual segue na tela
    if (now - this._activeSince < this.firstDelayMs) return null;
    if (now - this._lastAt < this.cooldownMs) return null;
    for (const r of RULES) {
      const since = this._since.get(r.id);
      if (since === undefined || now - since < r.sustainMs * this.sustainScale) continue;
      if ((this._shows.get(r.id) || 0) >= r.maxShows) continue;
      if (now < (this._rearmAt.get(r.id) || 0)) continue;
      if (r.persist && this.store.has(r.id)) continue;
      this._lastAt = now;
      this._shows.set(r.id, (this._shows.get(r.id) || 0) + 1);
      this._rearmAt.set(r.id, now + r.rearmMs);
      this._since.delete(r.id);
      if (r.persist) this.store.add(r.id);
      return { id: r.id, text: r.text(s), ms: r.ms };
    }
    return null;
  }
}

/** Armazenamento das dicas de descoberta já vistas, no localStorage (se falhar, vale só para esta sessão). */
export function localTipStore(storage, key = 'vtdc-tips-v1') {
  const mem = new MemoryStore();
  try { for (const id of JSON.parse(storage.getItem(key) || '[]')) mem.add(String(id)); } catch (_) { /* sem armazenamento */ }
  return {
    has: (id) => mem.has(id),
    add: (id) => { mem.add(id); try { storage.setItem(key, JSON.stringify([...mem.ids])); } catch (_) { /* ok */ } },
  };
}
