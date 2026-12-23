import type { ChronicleData } from '../types';

/** Em que lugar se passa uma cena? O cenário sai do próprio texto da história. */
export type SceneId = 'sala' | 'cozinha' | 'escola' | 'rua' | 'estrada' | 'fazenda' | 'igreja' | 'escritorio' | 'hospital' | 'mercado' | 'noite' | 'parque' | 'biblioteca' | 'palco' | 'tribunal' | 'obra' | 'mar';

/** Palavras que denunciam o lugar: nas falas (inglês) e na apresentação da história (português). Em ordem de prioridade para desempate. */
const CLUES: [SceneId, RegExp, RegExp][] = [
  ['tribunal', /\b(court|judge|trial|jury|witness|verdict|lawsuit|testimony|courtroom|council|town hall|hearing|senate|parliament)\b/g, /\b(tribunal|juiz|júri|audiência|câmara|fórum|prefeitura)\b/g],
  ['palco', /\b(piano|concert|stage|audience|music|orchestra|recital|podium|microphone|speech)\b/g, /\b(palco|recital|concerto|plateia|auditório|teatro|microfone|coreto|discurso|ensaio)\b/g],
  ['hospital', /\b(hospital|patient|nurse|clinic|fever|medicine|doctor|surgery|emergency room)\b/g, /\b(hospital|consultório|clínica|pronto-socorro|posto médico)\b/g],
  ['igreja', /\b(church|psalm|prayer|pray|chapel|choir|pilgrim|worship|sermon|bells?)\b/g, /\b(igreja|capela|culto|missa|coral|sino)\b/g],
  ['obra', /\b(crane|concrete|construction|beam|steel|foundation|blueprint|builders?|bricks?|scaffold|structure)\b/g, /\b(obra|canteiro|guindaste|viga|laudo)\b/g],
  ['fazenda', /\b(farm|barn|crops?|harvest|sheep|hens?|cows?|horses?|field|fields|tractor|seeds?|soil|drought|corn|soy|rooster|cattle)\b/g, /\b(fazenda|sítio|lavoura|curral|celeiro|colheita|roça|pasto|horta|pomar|estábulo|rebanho|milho|vacas?)\b/g],
  ['mar', /\b(ship|sea|ocean|harbor|port|sail|sailed|sailors?|lighthouse|island|cargo|voyage)\b/g, /\b(porto|navio|mar|praia|farol|barco|ilha)\b/g],
  ['escola', /\b(school|class|classroom|teacher|students?|homework|lesson|professor|exam)\b/g, /\b(escola|sala de aula|colégio|prova|professora|recreio)\b/g],
  ['biblioteca', /\b(library|book|books|novel|author|essay|chapter|page|pages|poem|archive|manuscript|fable)\b/g, /\b(biblioteca|livraria|arquivo|escritório de casa)\b/g],
  ['cozinha', /\b(kitchen|soup|cake|bread|cook|cooked|cooking|dinner|lunch|breakfast|recipe|oven|pie|sauce|restaurant|chef|dish|table)\b/g, /\b(cozinha|restaurante|jantar|almoço|café da manhã|forno|padaria)\b/g],
  ['mercado', /\b(market|store|shop|price|buy|bought|cashier|sale|customer|customers|groceries)\b/g, /\b(mercado|loja|feira|caixa|balcão|mercearia)\b/g],
  ['escritorio', /\b(office|contract|company|meeting|client|clients|partner|partners|investors?|board|deal|budget|profit|business|merger|negotiat\w+|signature|proposal|employees?)\b/g, /\b(empresa|sala de reunião|reunião|escritório|conselho|cliente|galpão|diretoria|oficina|marcenaria|fábrica|banco)\b/g],
  ['noite', /\b(night|dark|moon|stars|bed|asleep|sleep|midnight|storm|candle)\b/g, /\b(noite|madrugada|meia-noite|hora de dormir|tempestade|temporal)\b/g],
  ['estrada', /\b(road|bridge|car|drive|driving|drove|trip|bus|train|traffic|shortcut|map|travel)\b/g, /\b(estrada|viagem|carro|caminhão|ônibus|trem|rodovia|aeroporto|ponte)\b/g],
  ['parque', /\b(park|garden|trees?|flowers?|ball|bird|birds|river|lake|bench|bicycle|soccer|picnic|shade)\b/g, /\b(parque|jardim|quintal|rio|riacho|lago|piquenique|campinho)\b/g],
  ['rua', /\b(street|neighbors?|neighborhood|sidewalk|door|gate|fence|town|city)\b/g, /\b(rua|praça|calçada|vizinhos?|vizinha|bairro|portão)\b/g],
  ['sala', /\b(home|house|living room|sofa|family|photo|album|toy|toys|grandma|grandpa)\b/g, /\b(em casa|na sala|sala de casa|sofá|família)\b/g],
];
const count = (t: string, rx: RegExp) => (t.match(rx) ?? []).length;
const memo = new Map<string, SceneId>();
/**
 * Escolhe o cenário: o que se diz na própria cena pesa mais; o lugar citado na apresentação (`intro`, em português) vale
 * por duas pistas; o assunto da história inteira serve de desempate.
 */
export function sceneFor(text: string, whole = '', intro = ''): SceneId {
  const key = `${text}|${whole.length}|${intro}`;
  const have = memo.get(key); if (have) return have;
  const [t, w, i] = [text, whole, intro].map((x) => x.toLowerCase());
  let best: SceneId = 'sala'; let top = 0;
  CLUES.forEach(([id, en, pt], k) => {
    const n = Math.min(3, count(t, en)) + (count(i, pt) ? 2 : 0) + Math.min(4, count(w, en)) * 0.25;
    const score = n ? n + (CLUES.length - k) * 0.01 : 0;
    if (score > top) { top = score; best = id; }
  });
  memo.set(key, best);
  return best;
}

/** Crônicas em que as palavras enganam (a "mesa" do presidente não é a da cozinha): o lugar de cada cena, escolhido lendo a história. */
const CHOSEN: Record<number, SceneId | SceneId[]> = {
  5: 'sala', 16: ['rua', 'rua', 'noite', 'noite'], 20: 'sala', 21: 'sala', 31: ['sala', 'noite', 'noite', 'sala'], 35: 'sala',
  53: 'escritorio', 57: 'escritorio', 59: 'escritorio', 71: 'palco', 73: 'fazenda', 74: ['escola', 'escola', 'escola', 'fazenda'], 75: ['noite', 'noite', 'parque', 'fazenda'],
  76: ['noite', 'noite', 'noite', 'fazenda'], 87: 'palco', 90: ['escritorio', 'escritorio', 'obra', 'rua'], 96: 'fazenda', 99: ['sala', 'noite', 'rua', 'biblioteca'], 103: 'biblioteca',
  107: 'palco', 110: ['noite', 'noite', 'noite', 'escola'], 111: ['parque', 'biblioteca', 'parque', 'sala'], 115: 'escritorio', 117: ['palco', 'palco', 'parque', 'biblioteca'],
  120: ['sala', 'noite', 'tribunal', 'sala'], 122: 'escritorio', 126: ['igreja', 'parque', 'parque', 'mar'], 128: ['sala', 'parque', 'parque', 'sala'], 130: 'parque',
};
/** O cenário de cada uma das quatro cenas da crônica do nível `n`. */
export function chroniclePlaces(n: number, c: ChronicleData): SceneId[] {
  const chosen = CHOSEN[n]; const text = c.segments.map((g) => g.lines.map((l) => l.en).join(' '));
  return text.map((t, i) => (Array.isArray(chosen) ? chosen[i] : chosen) ?? sceneFor(t, text.join(' '), `${c.title}. ${c.intro}`));
}
