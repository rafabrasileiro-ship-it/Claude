import { Asset } from 'expo-asset';
import type { Pack } from '../audio/packs';

/** Versão do navegador: guarda o pacote na memória e entrega cada fala como um endereço blob. */
const packs = new Map<number, ArrayBuffer>();
const opening = new Map<number, Promise<void>>();
const cuts = new Map<string, string>();

export function openPack({ file }: Pack): Promise<void> {
  if (packs.has(file)) return Promise.resolve();
  let job = opening.get(file);
  if (!job) {
    job = fetch(Asset.fromModule(file).uri).then((r) => r.arrayBuffer()).then((b) => { packs.set(file, b); }).finally(() => opening.delete(file));
    opening.set(file, job);
  }
  return job;
}

export function clipUri(pack: Pack, at: number, size: number): string | null {
  const from = packs.get(pack.file);
  if (!from) return null;
  const key = `${pack.file}-${at}`;
  let url = cuts.get(key);
  if (!url) { url = URL.createObjectURL(new Blob([from.slice(at, at + size)], { type: pack.ext === 'ogg' ? 'audio/ogg' : 'audio/mp4' })); cuts.set(key, url); }
  return url;
}
