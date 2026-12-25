// Leitor dos pacotes de assets/mundo (feitos por arte/mundo/exporta.py): vetores inteiros, comprimidos, um componente de cada vez.
const deBase64 = t => { if (Uint8Array.fromBase64) return Uint8Array.fromBase64(t); const s = atob(t), n = s.length, b = new Uint8Array(n); for (let i = 0; i < n; i++) b[i] = s.charCodeAt(i); return b; };
const abreGzip = async b => new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());

/** Desfaz a compressão. Devolve { extra (o que veio junto), v: { nome: { a: Int32Array, c: colunas, q: linhas, e: escala } } }. */
export async function lePacote(g) {
  const cru = await abreGzip(deBase64(g.dados)), v = {}; let p = 0;
  for (const m of g.v) {
    const { c, q, e } = m, n = c * q, nb = m.b >> 3, a = new Int32Array(n), p1 = p + n, p2 = p1 + n, p3 = p2 + n;
    const le = nb === 1 ? i => cru[p + i] : nb === 2 ? i => cru[p + i] | cru[p1 + i] << 8 : i => cru[p + i] | cru[p1 + i] << 8 | cru[p2 + i] << 16 | cru[p3 + i] << 24;
    if (m.g) {                                              // grade: diferença para o vizinho de cima e o da esquerda
      for (let i = 0, k = 0; i < q; i++) for (let j = 0, x = 0; j < c; j++, k++) { const z = le(k); x += (z >>> 1) ^ -(z & 1); a[k] = x + (i ? a[k - c] : 0); }
    } else if (m.s) for (let k = 0, i = 0; k < c; k++) for (let j = 0; j < q; j++, i++) { const z = le(i); a[j * c + k] = (z >>> 1) ^ -(z & 1); }
    else for (let k = 0, i = 0; k < c; k++) for (let j = 0, x = 0, o = k; j < q; j++, i++, o += c) { const z = le(i); x += (z >>> 1) ^ -(z & 1); a[o] = x; }
    p += n * nb; v[m.n] = { a, c, q, e };
  }
  return { extra: g, v };
}

export async function pacote(url) { const r = await fetch(url); if (!r.ok) throw new Error(url + ': ' + r.status); const g = await r.json(), p = await lePacote(g); g.dados = g.v = null; return p; }

/** Vetor já na medida certa. */
export function medida({ a, e }, T = Float32Array) { const n = a.length, b = new T(n); for (let i = 0; i < n; i++) b[i] = a[i] * e; return b; }
