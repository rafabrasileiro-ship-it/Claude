# Teste de interface (sem celular)

Roda o `GameView` **real** do jogo numa JVM comum: o Android, o áudio e a rede são simulados (`stub/`) e o `Canvas`
é trocado por Java2D (`shim/`). O teste clica nos botões de verdade, passa por menu → fases → herói → briefing → jogo →
pausa/game over/continuar/reiniciar, em várias proporções de tela, na vertical e na horizontal; qualquer exceção
aparece como `FAIL` com a linha do erro e as últimas ações.

```
tools/ui-test/run.sh            # smoke: ~1 min (proteção contra erros, briefing do jet-ski, campanha inteira nas 2 orientações)
tools/ui-test/run.sh campaign   # campanha inteira em 7 proporções x 2 orientações
tools/ui-test/run.sh stages     # cada fase com toques aleatórios, derrota, continuar, reiniciar, pausa
tools/ui-test/run.sh monkey     # passeio aleatório por todas as telas; mais voltas/outra sequência: run.sh -Druns=14 -Dnf=500 -Dseed=7 monkey
tools/ui-test/run.sh coop       # dois celulares simulados ligados em memória (modo dupla) jogando a campanha
tools/ui-test/run.sh shots /tmp/capturas 8   # capturas (PNG) das telas da fase 8 (jet-ski) vertical e horizontal
```

Foi criado depois que o briefing da "Travessia do Lago" fechou o app (a fase do jet-ski não tem segmentos e o código
lia `segs.get(0)`): rode o `smoke` antes de publicar qualquer mudança de interface.
Se o `GameView` passar a usar outra API do Android, acrescente-a em `stub/`.
