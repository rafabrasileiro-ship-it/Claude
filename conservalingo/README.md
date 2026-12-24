# True Lingo

App móvel gamificado que ensina o inglês dos Estados Unidos a quem fala português (React Native + Expo),
com personagens próprios, histórias curtas e valores de família, fé, trabalho e pátria.
Segue os documentos de handoff (versão atual: **v4, 130 níveis / 1.300 lições**).

## Rodar

```bash
cd conservalingo
npm install
npm start          # Expo (dev build para usar o microfone) ou `npm run web`
npm test           # valida o conteúdo contra o handoff e testa o motor pedagógico
npm run typecheck
```

O APK é compilado no GitHub Actions (`.github/workflows/build-conservalingo-apk.yml`) a cada push que mexe nesta pasta.
Em seguida um robô (`.github/android/robo.py`) instala uma versão de teste em dois emuladores (Android 11 e 16), usa o app com
toques reais e guarda as telas, o log e o som. A compilação só fica verde se o app não fechar, se as 155 coletâneas de voz abrirem,
se a 🐢 sair mais lenta **e no mesmo tom** desde o primeiro toque, se o teclado não cobrir os botões,
se nenhuma palavra de botão ou de nome aparecer partida ao meio e se o lembrete chegar.

## O que o app tem

| Recurso | Onde |
|---|---|
| Trilha vertical com 5 Eras, 130 níveis e cenários por Era | `src/screens/Home.tsx`, `src/components/Trail.tsx` |
| Nível com 10 lições na cadência oficial e Arcas de Talentos | `src/screens/Level.tsx` |
| Exercícios: aprender, escolher, ouvir, montar a frase, ditado, escrever, falar, ligar os pares, conversa guiada em 3 turnos | `src/components/ExerciseView.tsx`, `src/engine/exercises.ts` |
| Diálogos e crônicas em que cada palavra aparece no instante em que é falada | `src/components/Dialogue.tsx`, `src/screens/Chronicle.tsx` |
| Fala com correção por cores e micro-dicas de brasileiro para inglês | `src/engine/pron.ts`, `WordFeedback.tsx` |
| Rádio True Lingo (21 programas), Biblioteca Clássica (16 leituras), Ouvido Afiado (pares mínimos), Desafio Relâmpago, Ligue os Pares | `src/screens/Radio.tsx`, `Reading.tsx`, `Ear.tsx`, `Flash.tsx`, `Praticar.tsx` |
| Teste de nivelamento adaptativo | `src/screens/Placement.tsx` |
| Caderno de Campo: blocos com a força da memória, fonemas e provérbios | `src/screens/Caderno.tsx` |
| No meio de uma lição, ✕ e o botão voltar do celular perguntam antes de sair | `src/components/Leave.tsx` |
| Repetição espaçada FSRS v4.5 | `src/engine/srs.ts` |
| Ofensiva, missões, Cofre Diário, Ligas, Talentos de Ouro, Escudos (sem eles, a lição oferece um treino curto que devolve um), Diploma por Era | `src/engine/game.ts`, `Honra.tsx`, `Diploma.tsx` |
| Lembrete diário opcional (avisa só nos dias sem estudo) | `src/components/Reminder.tsx`, `src/engine/reminder.ts`, `notify.ts` |
| Diploma como imagem para compartilhar (em perfil infantil, só com o PIN da família) | `src/screens/Diploma.tsx` |
| Painel Familiar: PIN, perfis, metas, microfone por perfil, cópia do progresso em texto | `src/screens/Family.tsx`, `src/engine/backup.ts` |
| 24 personagens e o Tio Bento em vetor, com boca que acompanha a fala, trajes e 17 cenários | `src/art/` |
| Esquema PostgreSQL/Supabase com RLS e carga inicial (opcional, o app funciona sem servidor) | `db/schema.sql`, `npm run seed:sql` |

## Currículo

- **5 Eras × 26 níveis**, do A1 ao C1. Cada nível tem 10 lições:
  1 Fundamento & Vocabulário · 2 Construção & Gramática · 3 Escuta Ativa · 4 Diálogo Familiar ·
  5 Fala & Precisão Fonética · 6 Produção Escrita & Tradução · 7 Intercalação · 8 Crônica Interativa ·
  9 Revisão Cirúrgica (FSRS) · 10 Checkpoint de Honra.
- Os 21 blocos ficam em `src/data/curriculum.json`: `title` é o nome curto que aparece na trilha (até 36 letras) e `theme`, o tema
  completo da página do nível.
- Os níveis são escritos à mão em roteiros curtos (`conteudo/*.txt`) e compilados para `src/data/levels/LXXX.json`.
  Regras editoriais e formato: `docs/GUIA_DE_CONTEUDO.md`. Formato do JSON: `docs/level.schema.json`.
- `npm test` falha se nomes, profissões, famílias, elenco dos blocos, cadência das lições, referências, grafia americana
  ou cobertura de áudio divergirem do handoff.

## Vozes

As falas em inglês são sintéticas, gravadas com o modelo **Kokoro-82M** (licença Apache 2.0, uso comercial permitido),
uma voz por personagem (`scripts/voices.json`). Tocam sem internet. O 🐢 estica a mesma gravação sem mudar o tom.
O português usa a voz pt-BR do aparelho.

As palavras surgem na tela no instante em que são ditas: cada gravação traz o tempo de cada palavra, e `src/engine/beat.ts` diz em que
ponto a voz está. Quem marca o compasso é o relógio do celular; a posição informada pelo player só acerta a partida e denuncia paradas,
porque em alguns aparelhos ela se atrasa em relação à voz.

- `src/audio/packs/LXXX.bin` reúne as falas de cada nível (Ogg/Opus, 16 kbps) e `LXXX.ts` é o índice: posição de cada
  fala e o instante em que cada palavra começa. O app copia o pacote uma vez e recorta a fala pedida (`src/engine/clips.ts`).
- Gravar só o que falta: `scripts/record.sh` (precisa de Python com `kokoro`, `soundfile`, `scipy` e do ffmpeg).
- Conferir por reconhecimento de fala: `python scripts/verify-audio.py --new` (faster-whisper).
- **iPhone**: o iOS não toca Ogg/Opus. Antes de compilar para iOS rode `npm run audio:ios`, que converte as vozes para AAC
  (no EAS Build isso é automático). Sem esse passo o app usa a voz em inglês do próprio iPhone.
  As 8.857 falas levam uns dois minutos para converter e ocupam 92 MB (34 MB no Android).

## Letras

`assets/fonts/` traz Merriweather e Inter só com os caracteres usados (3,2 MB viraram 0,6 MB). Se um texto novo trouxer um
caractere inédito, rode `python scripts/subset-fonts.py` (precisa de `fonttools`); `npm test` avisa quando faltar algum.

A letra já nasce 50% maior que o padrão e segue o ajuste do celular até mais 15%; ela também acompanha a largura da tela
(até mais 10% nos celulares largos, menor abaixo de 360 pontos) (`src/theme.ts`). Por isso todo texto usa `src/components/Text.tsx`, nunca o `Text`
nativo, com tamanho em `fs()`; em lugares de espaço fixo (botões, abas, trilha), `fixed()`. O Android parte ao meio a palavra que não
cabe na linha; em balões, cartões e capas, `fit()` diminui a letra só quando a palavra mais comprida não caberia.

## Respostas digitadas

Escrita e ditado não cobram maiúscula, pontuação nem acento. Apóstrofo esquecido ("dont") e uma letra trocada
("neighxor") passam, com um aviso que mostra a grafia certa. Trocar a palavra, o plural ou a pessoa do verbo
("she work", "my wine" por "my wife") conta como erro: o app sabe a diferença pela lista `src/data/vocab.json`, que junta as
palavras do curso e as palavras comuns do inglês parecidas com elas.
Depois de mudar textos em inglês, rode `npx tsx scripts/build-vocab.ts`; `npm test` avisa quando a lista envelhece.

## Dialeto do inglês

Inglês padrão dos Estados Unidos (grafia e pronúncia). O validador barra grafia britânica e inglês arcaico, salvo em textos
históricos. O inglês britânico terá um capítulo próprio (`courses.dialect = 'en-GB'`).

## Limitações conhecidas

- **iPhone**: o código e a conversão das vozes estão prontos, mas o app ainda não foi testado em um iPhone de verdade.
- **Reconhecimento de fala**: usa o do aparelho. O Android informa a confiança da frase inteira, não de cada palavra; a cor
  de cada palavra vem da comparação com o que foi entendido. Sem reconhecedor, o app oferece autoavaliação ou digitação.
- **Ligas**: os competidores são simulados no aparelho (não há servidor de ranking).
- **Progresso**: fica só no aparelho; a cópia em texto do Painel Familiar serve para trocar de celular.
- **Assinatura do APK**: usa a chave de teste padrão do React Native, que é pública. Serve para instalar direto no celular e atualizar
  por cima; para a Play Store é preciso criar uma chave própria. Na troca de chave o Android exige desinstalar a versão anterior:
  guarde antes a cópia em texto do Painel Familiar, que leva o progresso.
- **Conteúdo**: escrito e revisado com apoio de IA. Os episódios históricos das crônicas foram conferidos em fontes públicas
  ([FONTES.md](FONTES.md) lista cada um); as anedotas sem documento aparecem como "conta-se". Uma leitura final por um editor humano continua recomendada.

## Licenças de terceiros

Kokoro-82M (Apache 2.0) · fontes Inter e Merriweather (SIL OFL 1.1) · World English Bible (domínio público) ·
lista de palavras comuns tirada do vocabulário do Whisper (MIT) e do dicionário misaki (Apache 2.0) ·
textos clássicos da Biblioteca em domínio público (a origem de cada um está no próprio app).
