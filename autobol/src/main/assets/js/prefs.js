// Preferências, moedas, peças da oficina e progresso da copa, guardados no aparelho. Se o navegador não deixar guardar, o jogo segue sem.
import { carroDe, estadioDe } from './dados.js';

const CHAVE = 'autobol-1';
const PADRAO = { carro: 'flecha', moedas: 800, oficina: {}, estadio: 'coliseu', modo: 1, dif: 1, tempo: 120, camera: 'tv', som: true, musica: true, torcida: true, vibra: true, qualidade: 'auto', imagem: -1, replay: true, canhoto: false, jogos: 0, vitorias: 0, copas: 0, copa: null, fps: false, pedais: false,
  mafia: 'padrino', coresM: {}, hora: 'dia', cameraM: 'perto', lugares: [], feitos: {}, passeios: 0 };   // esta linha é do mundo aberto

export const prefs = { ...PADRAO, salva() { try { const { salva, ...d } = this; localStorage.setItem(CHAVE, JSON.stringify(d)); } catch {} } };
try { const d = JSON.parse(localStorage.getItem(CHAVE)); if (d) for (const k in PADRAO) if (k in d && (PADRAO[k] === null || (d[k] !== null && typeof d[k] === typeof PADRAO[k]))) prefs[k] = d[k]; } catch {}
prefs.moedas = Math.max(0, Math.round(prefs.moedas) || 0);
// dado estragado não pode impedir o jogo de abrir: volta ao padrão
for (const [k, l] of Object.entries({ modo: [1, 2, 3], dif: [0, 1, 2], tempo: [60, 120, 240], camera: ['tv', 'atras'], qualidade: ['auto', 'alta', 'leve'], hora: ['dia', 'tarde', 'noite'], cameraM: ['perto', 'longe', 'capo'], mafia: ['padrino', 'bandito', 'contrabando', 'capo', 'diva', 'palermo'] })) if (!l.includes(prefs[k])) prefs[k] = PADRAO[k];
{ const k = prefs.copa; if (k && !([0, 1, 2, 3, 4].includes(k.etapa) && Array.isArray(k.jogos) && k.jogos.length >= k.etapa && k.jogos.every(Array.isArray) && typeof k.carro === 'string')) prefs.copa = null; else if (k) k.carro = carroDe(k.carro).id; }
if (!Array.isArray(prefs.lugares)) prefs.lugares = []; prefs.lugares = [...new Set(prefs.lugares.filter(l => typeof l === 'string'))].slice(0, 40);
for (const [k, max] of [['coresM', 4], ['feitos', 3]]) { const o = prefs[k], r = {}; if (o && !Array.isArray(o)) for (const q in o) if (Number.isInteger(o[q]) && o[q] >= 0 && o[q] <= max) r[q] = o[q]; prefs[k] = r; }
prefs.carro = carroDe(prefs.carro).id; prefs.estadio = estadioDe(prefs.estadio).id;
