export type Sex = 'M' | 'F';
/** Id do elenco de vozes: o próprio personagem ('ayrton', 'liz'…) ou um narrador ('nf' / 'nm'). */
export type Voice = string;

export interface DialogueLine { who: string; en: string; pt: string }

// ─────────────────────── Currículo v4: 5 Eras × 26 níveis × 10 lições ───────────────────────
export type SlotType = 'fundamento' | 'construcao' | 'escuta' | 'dialogo' | 'fala' | 'escrita' | 'intercalacao' | 'cronica' | 'revisao' | 'checkpoint';
export interface EraDef { era: number; cefr: string; title: string; from: number; to: number }
export interface SlotDef { slot: number; type: SlotType; title: string; icon: string; desc: string }
export interface BlockDef { from: number; to: number; label: string; title: string; theme: string; grammar: string; cast: string[] }
export interface LevelDef { n: number; id: string; era: number; cefr: string; block: number; title: string; status: 'available' | 'planned' }
export interface Curriculum { version: number; lessonsPerLevel: number; eras: EraDef[]; slots: SlotDef[]; blocks: BlockDef[]; levels: LevelDef[] }

/** Referência a um item de conteúdo do nível: "c3" (bloco lexical), "s2" (frase), "d1.4" (fala de diálogo), "l.2" (fala da escuta). */
export type Ref = string;
export interface Chunk { id: string; en: string; pt: string; note?: string }
export interface Sentence { id: string; who: string; en: string; pt: string; alt?: string[] }
export interface Dialogue { id: string; title: string; vocab?: string[]; lines: DialogueLine[] }
export interface Question { q: string; options: string[]; answer: string; lang?: 'en' | 'pt' }
export interface Listening { title: string; lines: DialogueLine[]; questions: Question[] }
export interface ChronicleStop extends Question { kind: 'deduce' | 'moral' | 'complete'; why: string }
export interface ChronicleData { title: string; icon: string; intro: string; cast: string[]; segments: { lines: DialogueLine[]; stop: ChronicleStop }[] }
export interface Turn { ask: string; askPt: string; model: string; modelPt: string; accept: string[] }
/** Conversa guiada: a primeira pergunta e, nos níveis novos, mais duas falas que continuam o assunto. */
export interface Roleplay extends Turn { who: string; turns?: Turn[] }
/** Rádio True Lingo: um episódio por bloco de níveis (diálogo de ~1 minuto e 3 perguntas). */
/** Biblioteca Clássica: cada linha é uma gravação, dividida em trechos [inglês, português]. */
export interface ReadingText { id: string; icon: string; title: string; author: string; reader: Voice; level: number; cost: number; note: string; intro: string; lines: [string, string][][]; questions: { q: string; options: string[]; answer: string }[] }
export interface RadioEpisode { id: string; block: number; title: string; icon: string; intro: string; lines: DialogueLine[]; questions: Question[] }

export type Step =
  | { kind: 'learn'; ref: Ref }
  | { kind: 'note'; title: string; body: string; examples?: Ref[]; tip?: string }
  | { kind: 'choose'; ref: Ref; dir: 'en-pt' | 'pt-en' }
  | { kind: 'context'; q: string; options: string[]; answer: string; explain?: string; speak?: string }
  | { kind: 'listen'; ref: Ref }
  | { kind: 'fill'; ref: Ref; blank: string; options: string[]; explain?: string }
  | { kind: 'bank'; ref: Ref; dir: 'pt-en' | 'en-pt' }
  | { kind: 'next'; ref: Ref }
  | { kind: 'dictation'; ref: Ref }
  | { kind: 'speak'; ref: Ref }
  | { kind: 'write'; ref: Ref; hint: 'first' | 'none' }
  | { kind: 'roleplay' }
  /** Ligue os pares: referências de blocos (vazio = sorteia do nível). */
  | { kind: 'match'; refs: Ref[] }
  | { kind: 'questions' }
  | { kind: 'question'; index: number }
  | { kind: 'interleave'; count: number }
  | { kind: 'review'; count: number };

export interface LessonSpec { slot: number; type: SlotType; title: string; objective: string; intro: string; dialogue?: string; steps: Step[] }
export interface LevelContent {
  id: string; number: number; title: string; grammar: string; origin: 'autoral' | 'adaptado';
  chunks: Chunk[]; sentences: Sentence[]; dialogues: Dialogue[];
  listening: Listening; chronicle: ChronicleData; roleplay: Roleplay;
  wisdom: string; tips: string[];
  pnl: { identity: string; presupposition: string; futurePacing: string[] };
  lessons: LessonSpec[];
}

// ─────────────────────── Exercícios (gerados pelo motor a partir dos passos) ───────────────────────
export type ExerciseKind = 'learn' | 'note' | 'choose' | 'listen' | 'bank_en' | 'bank_pt' | 'speak' | 'dictation' | 'roleplay' | 'write' | 'match';
export interface PairItem { en: string; pt: string; voice: Voice; key: string }
export interface Exercise {
  id: string;            // único dentro da sessão
  kind: ExerciseKind;
  prompt: string;        // instrução curta em PT
  question: string;      // texto exibido (ou frase de áudio)
  speak?: string;        // texto em inglês a ser falado (clipe pré-gravado)
  voice?: Voice;         // voz de quem fala (personagem ou narrador)
  options?: string[];    // 'choose' / 'listen'
  bank?: string[];       // palavras embaralhadas (inclui distratores)
  answer: string;        // resposta correta
  hint?: string;         // dica (nota do bloco lexical, primeiras letras na escrita…)
  accept?: string[];     // respostas aceitas ('roleplay' / 'write')
  explain?: string;      // "Ajuste de Rota": explicação gramatical/fonética
  srsKey?: string;       // item do Caderno/FSRS (ex.: "L001:c3", "L001@2.5")
  note?: { title: string; body: string; examples: { en: string; pt: string; voice: Voice }[]; tip?: string };
  word?: boolean;        // fala de palavra isolada (Registro de Fonemas)
  who?: string;          // personagem que fala (mostra o retrato animado)
  cue?: { en: string; voice: Voice }; // fala que abre a pergunta (ex.: a fala anterior do diálogo)
  meaning?: string;      // tradução mostrada depois do acerto
  pairs?: PairItem[];    // 'match'
  history?: { who: string; en: string; pt: string }[]; // 'roleplay': o que já foi dito na conversa
  turn?: [number, number]; // 'roleplay': turno atual e total
}

/** Cartão FSRS (Free Spaced Repetition Scheduler, v4.5). */
export interface SrsCard { s: number; d: number; last: number; due: number; reps: number; lapses: number }
export interface PhonEntry { w: string; g: number; n: number; b: number; last: 'good' | 'near' | 'bad'; at: number }

export interface Profile {
  id: string; name: string; isChild: boolean; sex: Sex; age?: number;
  streak: { count: number; last: string | null };
  talents: number;
  gold: number;                      // Talentos de Ouro (Checkpoints de Honra)
  guards: number;                    // Escudos de Guarda (protegem a ofensiva)
  shields: { count: number; updatedAt: number };
  xp: number;
  weekXp: { week: string; xp: number };
  completed: Record<string, number>; // lessonId (L001-01…) -> estrelas (1..3)
  srs: Record<string, SrsCard>;
  phon: Record<string, PhonEntry>;   // Registro de Fonemas: histórico por palavra
  proverbs: Record<string, { seen: number; memorized?: boolean }>;
  unlocked: string[];                // itens da loja / leituras
  anchor?: string;                   // Frase-Âncora (PNL)
  bestStreak: number;                // maior ofensiva (Mural de Honra)
  league: { tier: number; week: string; last?: { from: number; to: number; pos: number } };
  daily: { day: string; picked: string[]; c: Record<string, number>; claimed: string[] };
  chests: string[];                  // Arcas de Talentos já abertas
  vault: string;                     // dia do último Cofre Diário resgatado
  goal: number;                      // meta diária de lições (definida pelos pais)
  asr: boolean;                      // microfone / reconhecimento de fala liberado
  content?: number;                  // versão do conteúdo a que os cartões correspondem (ver pruneCards)
  placed: number;                    // nível liberado pelo Teste de Nivelamento (0 = não fez)
  days: Record<string, number>;      // sessões concluídas por dia (calendário da Constância)
  radio: Record<string, number>;     // episódios ouvidos -> estrelas
  books: Record<string, number>;     // textos lidos na Biblioteca -> estrelas
  best: { flash: number; ear: number }; // recordes do Desafio Relâmpago e do Ouvido Afiado
  avatar?: string;                   // retrato escolhido (id de personagem)
  outfit?: string;                   // traje da Loja em uso
}

export interface AppState {
  version: 1;
  activeProfileId: string;
  profiles: Profile[];
  parentPin: string | null;
  reminder?: number | null;          // hora do lembrete diário (null = não quer; ausente = ainda não foi perguntado)
}
