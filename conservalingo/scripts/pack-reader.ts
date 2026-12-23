// Lê os pacotes de voz (src/audio/packs) nos scripts de validação e teste.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

export const PACK_DIR = join(__dirname, '../src/audio/packs');
export interface PackData { bytes: Buffer; clips: Map<string, { at: number; size: number; ts: number[]; dur: number } | string> }

export function readPack(id: string, dir = PACK_DIR): PackData | undefined {
  const [ts, bin] = [join(dir, `${id}.ts`), join(dir, `${id}.bin`)];
  if (!existsSync(ts) || !existsSync(bin)) return undefined;
  const clips: PackData['clips'] = new Map();
  for (const m of readFileSync(ts, 'utf8').matchAll(/^ {2}("(?:[^"\\]|\\.)*"): (?:\[(\d+), (\d+), (\[[\d,]*\]), (\d+)\]|"(\w+)"),$/gm))
    clips.set(JSON.parse(m[1]), m[6] ?? { at: Number(m[2]), size: Number(m[3]), ts: JSON.parse(m[4]), dur: Number(m[5]) });
  return { bytes: readFileSync(bin), clips };
}
