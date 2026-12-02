// Transformações afins 3x3 (linha a linha, Float64Array(9)) em coordenadas normalizadas do quadro: (0,0) canto
// superior esquerdo, (1,1) inferior direito. Usadas para levar a máscara de um quadro antigo ao quadro atual.

export const identity = () => new Float64Array([1, 0, 0, 0, 1, 0, 0, 0, 1]);

/** A·B (aplica B primeiro). */
export function mul(A, B, out = new Float64Array(9)) {
  const a0 = A[0], a1 = A[1], a2 = A[2], a3 = A[3], a4 = A[4], a5 = A[5];
  const b0 = B[0], b1 = B[1], b2 = B[2], b3 = B[3], b4 = B[4], b5 = B[5];
  out[0] = a0 * b0 + a1 * b3; out[1] = a0 * b1 + a1 * b4; out[2] = a0 * b2 + a1 * b5 + a2;
  out[3] = a3 * b0 + a4 * b3; out[4] = a3 * b1 + a4 * b4; out[5] = a3 * b2 + a4 * b5 + a5;
  out[6] = 0; out[7] = 0; out[8] = 1;
  return out;
}

/** Inversa de uma transformação afim (última linha 0 0 1). Devolve null se singular. */
export function inv(A, out = new Float64Array(9)) {
  const a = A[0], b = A[1], c = A[2], d = A[3], e = A[4], f = A[5];
  const det = a * e - b * d;
  if (!(Math.abs(det) > 1e-12)) return null;
  const id = 1 / det;
  out[0] = e * id; out[1] = -b * id; out[2] = (b * f - c * e) * id;
  out[3] = -d * id; out[4] = a * id; out[5] = (c * d - a * f) * id;
  out[6] = 0; out[7] = 0; out[8] = 1;
  return out;
}

export function apply(A, x, y) { return [A[0] * x + A[1] * y + A[2], A[3] * x + A[4] * y + A[5]]; }

export function isFinite3(A) { for (let i = 0; i < 6; i++) if (!Number.isFinite(A[i])) return false; return true; }

/** Matriz que leva coordenadas normalizadas (0..1) a pixels centrados no quadro w x h: x=(u-.5)w, y=(v-.5)h. */
export function normToCentered(w, h) { return new Float64Array([w, 0, -0.5 * w, 0, h, -0.5 * h, 0, 0, 1]); }

/**
 * Semelhança (escala/rotação/translação) em pixels centrados -> matriz em coordenadas normalizadas.
 * Em pixels centrados: x' = (1+a)x - b y + tx ; y' = b x + (1+a) y + ty.
 */
export function similarityToNormalized(a, b, tx, ty, w, h) {
  const A = new Float64Array([1 + a, -b, tx, b, 1 + a, ty, 0, 0, 1]);
  const N = normToCentered(w, h);
  return mul(inv(N), mul(A, N));
}

/** Deslocamento RMS (em larguras do quadro) de 5 pontos de referência sob M: mede "quanto o quadro andou".
 *  hOverW = altura/largura do quadro (converte o deslocamento vertical, normalizado pela altura, em larguras). */
export function motionMagnitude(M, hOverW = 4 / 3) {
  const pts = [[0.5, 0.5], [0.15, 0.15], [0.85, 0.15], [0.15, 0.85], [0.85, 0.85]];
  let s = 0;
  for (const [u, v] of pts) {
    const [x, y] = apply(M, u, v);
    const dx = x - u, dy = (y - v) * hOverW;
    s += dx * dx + dy * dy;
  }
  return Math.sqrt(s / pts.length);
}

/**
 * Histórico de movimento: guarda a transformação acumulada C_t de cada quadro (leva o quadro t ao quadro 0).
 * A transformação do quadro t para o quadro k é então M(k<-t) = C_k^-1 · C_t.
 */
export class MotionLog {
  constructor(capacity = 180) {
    this.capacity = capacity;
    this.buf = Array.from({ length: capacity }, () => new Float64Array(9));
    this.reset();
  }

  reset() {
    this.id = 0;
    this.buf[0].set([1, 0, 0, 0, 1, 0, 0, 0, 1]);
    this._tmp = new Float64Array(9);
  }

  /** @param D leva coordenadas do quadro novo às do quadro anterior. Devolve o id do quadro novo. */
  push(D) {
    const prev = this.buf[this.id % this.capacity];
    this.id++;
    mul(prev, D, this.buf[this.id % this.capacity]);
    return this.id;
  }

  has(k) { return k >= 0 && k <= this.id && this.id - k < this.capacity; }

  /** M(k<-t): leva pontos do quadro t (padrão: o atual) para o referencial do quadro k. null se k saiu do histórico. */
  relative(k, t = this.id, out = new Float64Array(9)) {
    if (!this.has(k) || !this.has(t)) return null;
    const Ck = this.buf[k % this.capacity], Ct = this.buf[t % this.capacity];
    const ik = inv(Ck);
    if (!ik) return null;
    return mul(ik, Ct, out);
  }
}
