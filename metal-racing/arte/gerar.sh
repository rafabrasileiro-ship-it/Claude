#!/bin/bash
# gera malhas em paralelo: gerar.sh script id id id ...   (PY = python do Blender)
# veículos e equipamento vão para o jogo; cenários, objetos e efeitos, para o pacote: SAIDA=.../dados/src/main/assets/gl
D=$(cd "$(dirname "$0")" && pwd); O=${SAIDA:-$D/../app/src/main/assets/gl}; S=$1; shift
printf '%s\n' "$@" | xargs -P 4 -I{} timeout 175 ${PY:-python3} -I $D/$S $O {} 2>&1 | grep -v "^$"
