// "Meus testes": cada foto com a máscara, os retoques e as cores, guardada SÓ no aparelho (IndexedDB) para reabrir e continuar.
// Se o navegador não deixar gravar (janela privada, sem espaço), o app segue normal e a lista fica vazia.
const DB = 'vtdc-testes', STORE = 'testes';
export const MAX_PROJECTS = 24;

const req = (r) => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });

async function pipe(bytes, stream) {
  return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());
}
/** As máscaras têm grandes áreas iguais: comprimidas ocupam uma fração. Sem CompressionStream, vão como estão. */
export async function pack(bytes) {
  const raw = new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (typeof CompressionStream !== 'function') return { z: false, data: raw.slice() };
  return { z: true, data: await pipe(raw, new CompressionStream('deflate')) };
}
export async function unpack(p) { return p.z ? pipe(p.data, new DecompressionStream('deflate')) : p.data; }

export class ProjectStore {
  constructor() { this._db = null; }

  _open() {
    if (!this._db) {
      this._db = new Promise((ok, no) => {
        const r = indexedDB.open(DB, 1);
        r.onupgradeneeded = () => r.result.createObjectStore(STORE, { keyPath: 'id' });
        r.onsuccess = () => ok(r.result);
        r.onerror = () => no(r.error);
      });
      this._db.catch(() => { this._db = null; });
    }
    return this._db;
  }

  async _run(mode, fn) {
    const tx = (await this._open()).transaction(STORE, mode), out = await fn(tx.objectStore(STORE));
    await new Promise((ok, no) => { tx.oncomplete = ok; tx.onerror = tx.onabort = () => no(tx.error); if (mode === 'readonly') ok(); });
    return out;
  }

  /** Resumo de todos, o mais novo primeiro (sem as fotos grandes na memória). */
  async list() {
    try {
      const out = [];
      await this._run('readonly', (s) => new Promise((ok, no) => {
        const r = s.openCursor();
        r.onerror = () => no(r.error);
        r.onsuccess = () => { const c = r.result; if (!c) { ok(); return; } const { id, date, thumb, label } = c.value; out.push({ id, date, thumb, label }); c.continue(); };
      }));
      return out.sort((a, b) => b.date - a.date);
    } catch (e) { console.warn('[testes]', e && e.message); return []; }
  }

  get(id) { return this._run('readonly', (s) => req(s.get(id))); }
  remove(id) { return this._run('readwrite', (s) => req(s.delete(id))); }

  /** Grava (ou regrava) e apaga os mais antigos além do limite. @returns true se gravou */
  async save(rec) {
    try {
      await this._run('readwrite', (s) => req(s.put(rec)));
      for (const old of (await this.list()).slice(MAX_PROJECTS)) await this.remove(old.id);
      return true;
    } catch (e) { console.warn('[testes]', e && e.message); return false; }
  }
}
