# Modular Racer (Godot 4.3)

Protótipo original de corrida com combate, câmera isométrica e controles de toque, inspirado no gênero *survival racing*. Não usa nenhum ativo de outro jogo: todos os carros, pistas e árvores são geometria gerada por código.

## O que tem
- **Pistas modulares geradas por código** (`scripts/track_gen.gd`): uma grade de células 40 m, onde cada célula é uma peça `straight` (reta), `curve` (curva de 90°), `ramp` (rampa com vão de 10 m sobre a água) ou `bridge` (ponte em arco de 2 m). O algoritmo parte de um circuito 2×2 e o "estufa" empurrando arestas para fora, o que **garante circuito fechado e sem cruzamentos**. Cada seed gera uma pista diferente.
- **Construtor de pista** (`scripts/track_builder.gd`): reamostra a linha central em waypoints a cada 5 m e gera asfalto, faixa central, linha de largada, muros listrados com colisão, chão e árvores (MultiMesh).
- **Física vertical**: o carro segue o relevo (rampas e pontes), voa quando o chão acaba, leva dano ao aterrissar forte e, se cair na água, perde vida e volta parado para antes da rampa. É preciso ~25 m/s no lábio da rampa para cruzar o vão.
- **Carro arcade** (`scripts/car.gd`): aceleração automática, aderência lateral configurável, 4 perfis (buggy, equilibrado, pesado, hover derrapante), arma, minas, dano por batida, destruição e reaparição.
- **Oficina** (tela no menu): 4 categorias com 3 níveis cada (Motor, Escapamento, Rodas, Armadura), que multiplicam aceleração, velocidade, curva, aderência e vida de cada carro. Também dá para comprar o Pesado ($12000) e o Hover ($15000). Dinheiro, carros e níveis são salvos em `user://save.json`.
- **IA** dos rivais (`ai_drive`): segue waypoints, alivia em curva, atira e solta minas.
- **Corrida**: contagem, 3 voltas, 3 rivais, itens (munição, kit médico, dinheiro), resultados com prêmio e dinheiro salvo em `user://save.json`.
- **Controles**: teclado (setas/AWD, espaço = fogo, Shift = mina, ↓ = freio) e **toque multitoque** (`scripts/touch_controls.gd`).

## Rodar
Abra a pasta no Godot 4.3 e aperte F5. Linha de comando: `godot --path .`.

## Testes automáticos
```
godot --headless --path . --import
godot --headless --fixed-fps 60 --path . -- --selftest
```
Verifica 150 pistas (ciclo válido, rampas só entre retas), altura do chão e vão, salto na rampa (rápido cruza, lento cai e reaparece), ponte, compra e salvamento de upgrades, efeito dos upgrades na aceleração, multitoque e uma corrida completa de 4 carros. Termina com `RESULTADO FINAL: PASS`.
Teste de estresse (8 pistas com rampas e pontes, corrida completa em cada): `godot --headless --fixed-fps 60 --path . -- --stress`. No modo headless aparecem avisos `mesh_get_surface_count` do renderizador "dummy"; são inofensivos.

Capturas de tela (precisam de GL, por exemplo `xvfb-run`): `godot --rendering-driver opengl3 --path . -- --shot <pasta>`.

## Gerar o APK (Android)
O projeto já traz `export_presets.cfg` (preset "Android", arm64, assinado com chave de debug) e `icon.svg`. Com o SDK e os templates instalados:
```
godot --headless --path . --import
godot --headless --path . --export-debug "Android" build/modular-racer-debug.apk
```
Passos de instalação do ambiente:
1. Instale o Godot 4.3, o JDK 17 e o Android SDK (`cmdline-tools`, `platform-tools`, `build-tools;34.0.0`, `platforms;android-34`).
2. No Godot: **Editor → Gerenciar templates de exportação** e instale os de 4.3.
3. **Editor → Configurações do editor → Exportar → Android**: caminho do SDK e do keystore de debug.
4. **Projeto → Exportar → Adicionar → Android**, marque *Export with Debug* e exporte o `.apk`.
O projeto já usa o renderizador **Compatibility** e orientação **paisagem**.

## Próximos passos sugeridos
- Mais peças modulares: rampa/salto, ponte, cruzamento e túnel (basta ampliar `TrackGen` e `TrackBuilder`).
- Oficina: níveis de motor, armadura e rodas que alteram os `stats` do `Car`.
- Texturas e modelos próprios, e um tema por "planeta" (cores do chão, árvores e clima).
- Ajustar o toque (tamanho e posição dos botões) em um aparelho real.
