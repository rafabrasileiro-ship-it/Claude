# Cabra Macho — notas de projeto

Derivado do engine de Poeira Vermelha (scripts clássicos Three.js r128 compartilhando um único escopo global).

## Arquivos novos / reescritos
- `js/mundo.js` — terreno do sertão, paleta (Ocre #C68B59, Terracota #7A2E13, Areia #E6D2B5, Verde Caatinga #6B705C, Céu #4A7C9B), ferrovia, açude, tempestade de poeira (`ENV.storm`).
- `js/sertao.js` — cidades: Cococi, Quixadá, Missão Velha, Serra do Pereiro, Crato-Juazeiro, Grota Seca.
- `js/personagens.js` — chapéu de couro, bandoleira, looks (Altivo, cangaceiros, volantes, romeiros, Lampião, Maria).
- `js/armas.js` — Winchester 1892, Revólver .38, Mauser 1908, Cartucheira calibre 12, Peixeira (corpo a corpo).
- `js/jogador.js` — Sangue nos Olhos (Q, ≥25, 0,25x, marcar alvos, rajada automática 0,12 s sem erro), rastreador, cantil, calor, consumíveis, Pouso (C).
- `js/missoes.js` — framework, Respeito/Temor, volantes, lojas (desconto de Respeito), final.
- `js/campanha.js` / `js/campanha2.js` — Atos I–V (pistas, trem, fogo, procissão, Grota Seca, finais).
- `js/bodega.js` — Truco, Porrinha, Tiro ao alvo.
- `js/efeitos.js` — áudio procedural: baião/xaxado (zabumba, triângulo, sanfona), rabeca durante o SN, batimento.

## Testes
Verificação headless (Playwright) dos cinco atos de ponta a ponta com `?god`; boot sem erros de console.
Não validado em aparelho real: toque (botões POUSO/RASTRO), desempenho em celulares fracos.

## Versão 2.0

| Arquivo | Papel |
|---|---|
| `js/visual.js` | renderizador, texturas geradas na GPU, pós-processamento (AO, bloom, raios de sol, foco, FXAA) |
| `js/flora.js` | vegetação da caatinga, capim na GPU, matacões e monólitos |
| `js/corpos.js` | malhas contínuas de gente e bichos |
| `js/vivo.js` | rolamento, agachar, clima, encontros, procurados, onça, façanhas e câmera |

Níveis gráficos: 2 = tudo; 1 = sem AO, menos plantas (padrão no celular); 0 = sem pós-processamento. O modo automático baixa o nível abaixo de 38 quadros por segundo.
