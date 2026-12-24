// Preferências, moedas, peças da oficina e progresso da copa, guardados no aparelho. Se o navegador não deixar guardar, o jogo segue sem.
const CHAVE = 'autobol-1';
const PADRAO = { carro: 'flecha', moedas: 800, oficina: {}, estadio: 'coliseu', modo: 1, dif: 1, tempo: 120, camera: 'tv', som: true, musica: true, torcida: true, vibra: true, qualidade: 'auto', imagem: -1, replay: true, canhoto: false, jogos: 0, vitorias: 0, copas: 0, copa: null, fps: false };

export const prefs = { ...PADRAO, salva() { try { const { salva, ...d } = this; localStorage.setItem(CHAVE, JSON.stringify(d)); } catch {} } };
try { const d = JSON.parse(localStorage.getItem(CHAVE)); if (d) for (const k in PADRAO) if (k in d && (PADRAO[k] === null || (d[k] !== null && typeof d[k] === typeof PADRAO[k]))) prefs[k] = d[k]; } catch {}
prefs.moedas = Math.max(0, Math.round(prefs.moedas) || 0);
