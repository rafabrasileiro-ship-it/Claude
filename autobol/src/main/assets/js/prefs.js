// Preferências, moedas, peças da oficina e progresso da copa, guardados no aparelho. Se o navegador não deixar guardar, o jogo segue sem.
import { carroDe, estadioDe } from './dados.js';

const CHAVE = 'autobol-1';
const PADRAO = { carro: 'flecha', moedas: 800, oficina: {}, estadio: 'coliseu', modo: 1, dif: 1, tempo: 120, camera: 'tv', som: true, musica: true, torcida: true, vibra: true, qualidade: 'auto', imagem: -1, replay: true, canhoto: false, jogos: 0, vitorias: 0, copas: 0, copa: null, fps: false };

export const prefs = { ...PADRAO, salva() { try { const { salva, ...d } = this; localStorage.setItem(CHAVE, JSON.stringify(d)); } catch {} } };
try { const d = JSON.parse(localStorage.getItem(CHAVE)); if (d) for (const k in PADRAO) if (k in d && (PADRAO[k] === null || (d[k] !== null && typeof d[k] === typeof PADRAO[k]))) prefs[k] = d[k]; } catch {}
prefs.moedas = Math.max(0, Math.round(prefs.moedas) || 0);
// dado estragado não pode impedir o jogo de abrir: volta ao padrão
for (const [k, l] of Object.entries({ modo: [1, 2, 3], dif: [0, 1, 2], tempo: [60, 120, 240], camera: ['tv', 'atras'], qualidade: ['auto', 'alta', 'leve'] })) if (!l.includes(prefs[k])) prefs[k] = PADRAO[k];
{ const k = prefs.copa; if (k && !([0, 1, 2, 3, 4].includes(k.etapa) && Array.isArray(k.jogos) && k.jogos.length >= k.etapa && k.jogos.every(Array.isArray) && typeof k.carro === 'string')) prefs.copa = null; else if (k) k.carro = carroDe(k.carro).id; }
prefs.carro = carroDe(prefs.carro).id; prefs.estadio = estadioDe(prefs.estadio).id;
