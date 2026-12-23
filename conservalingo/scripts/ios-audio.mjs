#!/usr/bin/env node
/**
 * Vozes para iPhone/iPad. O iOS não toca Ogg/Opus: este script converte cada fala para AAC e cria, ao lado dos pacotes
 * de src/audio/packs, as versões *.ios.bin e *.ios.ts, que o Metro escolhe sozinho ao compilar para iOS.
 * Nada disso vai para o Git nem para o APK.
 *
 *   npm run audio:ios                  converte o que mudou (precisa do ffmpeg)
 *   node scripts/ios-audio.mjs --eas   usado pelo EAS Build: só age quando a compilação é para iOS
 */
import { execFileSync, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, unlinkSync, writeFileSync } from 'node:fs';
import { cpus, tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

if (process.argv.includes('--eas') && process.env.EAS_BUILD_PLATFORM !== 'ios') process.exit(0);
const dir = process.env.PACKS ?? join(dirname(fileURLToPath(import.meta.url)), '../src/audio/packs');
const has = (cmd) => { try { execFileSync(cmd, ['-version'], { stdio: 'ignore' }); return true; } catch { return false; } };
if (!has('ffmpeg')) {
  if (process.argv.includes('--eas')) execFileSync('brew', ['install', 'ffmpeg'], { stdio: 'inherit' });
  else { console.error('Instale o ffmpeg (no Mac: brew install ffmpeg) e rode de novo.'); process.exit(1); }
}
let serial = 0;
/** Uma fala Ogg/Opus → AAC em MP4 (o índice do MP4 só pode ser gravado em arquivo, não em pipe). */
const convert = (ogg) => new Promise((ok, fail) => {
  const tmp = join(tmpdir(), `falas-${process.pid}-${serial++}.m4a`);
  const p = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-i', 'pipe:0', '-ar', '24000', '-ac', '1', '-c:a', 'aac', '-b:a', '40k', '-map_metadata', '-1', '-fflags', '+bitexact', '-movflags', '+faststart', tmp], { stdio: ['pipe', 'inherit', 'inherit'] });
  p.on('error', fail); p.stdin.on('error', () => {});
  p.on('close', (code) => { if (code) { fail(new Error(`ffmpeg saiu com ${code}`)); return; } const out = readFileSync(tmp); unlinkSync(tmp); ok(out); });
  p.stdin.end(ogg);
});
const ids = readdirSync(dir).filter((f) => /^\w+\.bin$/.test(f)).map((f) => f.slice(0, -4));
readdirSync(dir).filter((f) => /\.ios\.(bin|ts)$/.test(f) && !ids.includes(f.split('.')[0])).forEach((f) => unlinkSync(join(dir, f)));
let clips = 0; let made = 0;
for (const id of ids) {
  const [ts, bin] = [readFileSync(join(dir, `${id}.ts`), 'utf8'), readFileSync(join(dir, `${id}.bin`))];
  const stamp = createHash('sha1').update(ts).update(bin).digest('hex').slice(0, 16);
  const out = join(dir, `${id}.ios.ts`);
  const rows = [...ts.matchAll(/^( {2}"(?:[^"\\]|\\.)*": \[)(\d+), (\d+), /gm)]; clips += rows.length;
  if (existsSync(out) && existsSync(join(dir, `${id}.ios.bin`)) && readFileSync(out, 'utf8').includes(stamp)) continue;
  const want = [...new Map(rows.map((m) => [m[2], Number(m[3])]))]; const done = new Map();
  await Promise.all(Array.from({ length: cpus().length }, async () => { for (let x = want.pop(); x; x = want.pop()) done.set(x[0], await convert(bin.subarray(Number(x[0]), Number(x[0]) + x[1]))); }));
  let at = 0; const pos = new Map(); const parts = [];
  for (const [k, b] of [...done].sort((a, b) => a[0] - b[0])) { pos.set(k, [at, b.length]); parts.push(b); at += b.length; }
  writeFileSync(join(dir, `${id}.ios.bin`), Buffer.concat(parts));
  writeFileSync(out, `// ${stamp} · gerado por scripts/ios-audio.mjs\n` + ts.replace(/^( {2}"(?:[^"\\]|\\.)*": \[)(\d+), (\d+), /gm, (_, head, k) => `${head}${pos.get(k).join(', ')}, `).replace(`./${id}.bin`, `./${id}.ios.bin`).replace("ext: 'ogg'", "ext: 'm4a'"));
  made++;
  if (made % 20 === 0) console.log(`${made} pacotes convertidos`);
}
console.log(`✔ vozes prontas para iOS: ${clips} falas em ${ids.length} pacotes (${made} convertidos agora)`);
