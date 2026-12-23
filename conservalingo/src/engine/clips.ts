import { Asset } from 'expo-asset';
import { Directory, File, FileMode, Paths } from 'expo-file-system';
import type { Pack } from '../audio/packs';

/**
 * As falas de cada nível vêm juntas em um arquivo só (packs/L001.bin). Este módulo copia o pacote do app para a pasta
 * temporária (uma vez) e recorta dali a fala pedida, em um arquivo pequeno que o player abre na hora.
 */
const KEEP = 60; // recortes guardados; os mais antigos são apagados
const packs = new Map<number, File>();
const opening = new Map<number, Promise<void>>();
const cuts = new Map<string, File>();
let dir: Directory | null = null;

function folder(): Directory {
  if (!dir) {
    dir = new Directory(Paths.cache, 'falas');
    if (dir.exists) dir.delete(); // sobras da última vez
    dir.create({ intermediates: true });
  }
  return dir;
}

/** Deixa o pacote pronto para uso. Pode ser chamada à vontade: copia só na primeira vez. */
export function openPack({ file }: Pack): Promise<void> {
  if (packs.has(file)) return Promise.resolve();
  let job = opening.get(file);
  if (!job) {
    job = Asset.fromModule(file).downloadAsync().then((a) => { if (a.localUri) packs.set(file, new File(a.localUri)); }).finally(() => opening.delete(file));
    opening.set(file, job);
  }
  return job;
}

/** Endereço da fala que está em `at` (com `size` bytes), ou null se o pacote ainda não foi aberto. */
export function clipUri(pack: Pack, at: number, size: number): string | null {
  const from = packs.get(pack.file);
  if (!from) return null;
  const key = `${pack.file}-${at}`;
  const have = cuts.get(key);
  try {
    if (have?.exists) return have.uri;
    const h = from.open(FileMode.ReadOnly);
    let bytes: Uint8Array;
    try { h.offset = at; bytes = h.readBytesSync(size); } finally { h.close(); }
    const out = new File(folder(), `${key}.${pack.ext}`);
    out.writeSync(bytes);
    cuts.delete(key); cuts.set(key, out);
    if (cuts.size > KEEP) { const [old, f] = cuts.entries().next().value!; cuts.delete(old); try { f.delete(); } catch { /* já não existe */ } }
    return out.uri;
  } catch {
    // O sistema pode limpar a pasta temporária com o app aberto: esquece o que havia e copia de novo.
    packs.delete(pack.file); cuts.clear(); dir = null; Asset.fromModule(pack.file).downloaded = false;
    return null;
  }
}
