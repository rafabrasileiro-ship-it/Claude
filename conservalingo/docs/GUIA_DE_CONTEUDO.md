# Guia de conteúdo do True Lingo

Os níveis são escritos à mão em roteiros curtos (`conteudo/*.txt`) e compilados para o JSON oficial, já na cadência das 10 lições.

```
npx tsx scripts/build-levels.ts    # roteiros → src/data/levels/L*.json (aponta erros com arquivo e linha)
npx tsx scripts/build-index.ts     # atualiza o índice e o status no currículo
npx tsx scripts/build-radio.ts     # conteudo/radio.txt → programas da Rádio
npx tsx scripts/build-library.ts   # conteudo/biblioteca.txt → leituras da Biblioteca
npm run lint:content               # revisão: pontuação, tamanho por CEFR, repetição, reciclagem dos blocos
scripts/record.sh                  # grava só as vozes que faltam (ver "Vozes" no README)
npm test                           # validador + testes do motor
```

## Regras editoriais
- Inglês dos EUA, moderno e natural (nada de grafia britânica nem de inglês arcaico, salvo citação).
- Português do Brasil correto e natural. A tradução diz o que uma pessoa diria, não palavra por palavra.
- Só falam no nível os personagens do bloco, as famílias deles e o Tio Bento. Cada um age conforme a Bíblia de Personagens (profissão, humor, idade).
- Valores: família, fé cristã, trabalho, liberdade, ordem, respeito, gratidão. Mostre pela situação; sem sermão a cada linha e sem partido político.
- Cada nível conta algo novo: cena, conflito pequeno, solução. Evite repetir enredo e frases de outros níveis.
- Frases: A1 até 9 palavras; A2 até 12; B1 até 15; B2 até 18; C1 até 22. Pelo menos 6 frases com 12 palavras ou menos.
- Cada bloco lexical (chunk) reaparece em frase, diálogo, escuta ou crônica.
- Microcopy de PNL: identidade ("Você é o tipo de pessoa que…"), pressuposição ("Quando…") e ponte ao futuro em 3 passos curtos.

## Formato do roteiro
| Linha | Conteúdo |
|---|---|
| `=== 3 \| w02 \| r_sound short_i` | número do nível, provérbio, dicas de pronúncia |
| `G …` | gramática do nível (resumo) |
| `c EN \| PT \| nota` | bloco lexical (8–12; os 7 primeiros são ensinados nas lições 1 e 2, os demais na 4) |
| `s quem EN \| PT \| alt1 ; alt2` | frase (9+), com outras traduções aceitas |
| `N título \| corpo` | nota de gramática (`//` = quebra de linha) |
| `f 4 am / are / is \| explicação` | lacuna na frase 4; a primeira opção é a certa (4 lacunas; a 4ª vai para o checkpoint) |
| `x pergunta \| *certa \| b \| c \| explicação \| fala?` | contexto com opções em inglês (3; a 3ª vai para o checkpoint). `X` = opções em português |
| `P texto \| dica` | micro-dica de pronúncia e o id dela |
| `T1` / `T2 título \| objetivo \| intro` | cabeçalho das lições 1 e 2 |
| `D título` + `quem: EN \| PT` | diálogo (5+ falas) |
| `L título` + falas + 3 × `? pergunta \| *certa \| b \| c` | escuta |
| `H 🕰️ título \| introdução` + 4 × (falas + parada) | crônica; paradas `!d` deduzir, `!m` moral, `!c` completar (`e` no fim = opções em inglês): `pergunta \| *certa \| b \| c \| por quê` |
| `R quem EN \| PT`, `> resposta \| PT \| alt ; alt`, `+ EN \| PT` | conversa guiada em 2–3 turnos |
| `I` / `J` / `F a \| b \| c` | identidade, pressuposição, ponte ao futuro |

## Ao mudar um nível que já foi publicado
Os cartões de revisão do aluno apontam para blocos e frases pela posição (`L012:c3`). Se itens forem trocados ou removidos,
aumente `version` em `src/data/curriculum.json`: na próxima abertura o app descarta só os cartões que não existem mais.
