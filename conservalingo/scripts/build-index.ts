/** Refaz src/data/levels/index.ts e o status de cada nível no currículo a partir dos arquivos L*.json existentes. */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(__dirname, '..');
const dir = join(root, 'src/data/levels');
const ids = readdirSync(dir).filter((f) => /^L\d{3}\.json$/.test(f)).map((f) => f.slice(0, 4)).sort();
writeFileSync(join(dir, 'index.ts'), `// GERADO por scripts/build-index.ts — cada nível só é lido quando alguém o abre.
import type { LevelContent } from '../../types';

export const LEVEL_FILES: Record<string, () => LevelContent> = {
${ids.map((i) => `  ${i}: () => require('./${i}.json') as LevelContent,`).join('\n')}
};
`);
const cp = join(root, 'src/data/curriculum.json');
const cur = JSON.parse(readFileSync(cp, 'utf8'));
for (const l of cur.levels) l.status = ids.includes(l.id) ? 'available' : 'planned';
writeFileSync(cp, JSON.stringify(cur, null, 1) + '\n');
console.log(`${ids.length} níveis com conteúdo`);
