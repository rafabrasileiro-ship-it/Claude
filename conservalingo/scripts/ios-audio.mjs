#!/usr/bin/env node
/**
 * Vozes para iPhone/iPad. O iOS não toca Ogg/Opus: este script converte os clipes para AAC (.m4a) e cria os índices
 * src/audio/packs/*.ios.ts, que o Metro escolhe sozinho ao compilar para iOS. Nada disso vai para o Git nem para o APK.
 *
 *   npm run audio:ios            converte o que falta (precisa do ffmpeg)
 *   node scripts/ios-audio.mjs --eas   usado pelo EAS Build: só age quando a compilação é para iOS
 */
import { execFile, execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, unlinkSync, writeFileSync } from 'node:fs';
import { cpus } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

if (process.argv.includes('--eas') && process.env.EAS_BUILD_PLATFORM !== 'ios') process.exit(0);
const root = join(dirname(fileURLToPath(import.meta.url)), '../src/audio');
const [from, to, packs] = ['clips', 'clips-ios', 'packs'].map((d) => join(root, d));
const has = (cmd) => { try { execFileSync(cmd, ['-version'], { stdio: 'ignore' }); return true; } catch { return false; } };
if (!has('ffmpeg')) {
  if (process.argv.includes('--eas')) execFileSync('brew', ['install', 'ffmpeg'], { stdio: 'inherit' });
  else { console.error('Instale o ffmpeg (no Mac: brew install ffmpeg) e rode de novo.'); process.exit(1); }
}
mkdirSync(to, { recursive: true });
const names = readdirSync(from).filter((f) => f.endsWith('.ogg')).map((f) => f.slice(0, -4));
const keep = new Set(names.map((n) => `${n}.m4a`));
readdirSync(to).filter((f) => !keep.has(f)).forEach((f) => unlinkSync(join(to, f)));
const todo = names.filter((n) => !existsSync(join(to, `${n}.m4a`)));
let done = 0;
const convert = () => new Promise((ok, fail) => {
  const n = todo.pop(); if (!n) { ok(); return; }
  const tmp = join(to, `.${n}.m4a`);
  execFile('ffmpeg', ['-y', '-loglevel', 'error', '-i', join(from, `${n}.ogg`), '-ar', '24000', '-ac', '1', '-c:a', 'aac', '-b:a', '40k', '-movflags', '+faststart', tmp], (e) => {
    if (e) { fail(e); return; }
    renameSync(tmp, join(to, `${n}.m4a`));
    if (++done % 1000 === 0) console.log(`${done} clipes convertidos`);
    convert().then(ok, fail);
  });
});
await Promise.all(Array.from({ length: cpus().length }, convert));
for (const f of readdirSync(packs)) {
  if (f.endsWith('.ios.ts')) unlinkSync(join(packs, f));
}
for (const f of readdirSync(packs)) {
  if (f === 'index.ts') continue;
  writeFileSync(join(packs, f.replace(/\.ts$/, '.ios.ts')), readFileSync(join(packs, f), 'utf8').replace(/\.\.\/clips\/([0-9a-f]+)\.ogg/g, '../clips-ios/$1.m4a'));
}
console.log(`✔ vozes prontas para iOS: ${names.length} clipes (${done} novos)`);
