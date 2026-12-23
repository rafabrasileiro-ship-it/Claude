#!/usr/bin/env bash
# Grava, em segundo plano, só as falas que ainda não têm clipe. Uso: PY=/caminho/venv/bin/python scripts/record.sh [processos]
set -euo pipefail
cd "$(dirname "$0")/.."
npx tsx scripts/audio-jobs.ts
export LRU_CACHE_CAPACITY=64 ONEDNN_PRIMITIVE_CACHE_CAPACITY=64 MALLOC_ARENA_MAX=2   # segura a memória do PyTorch
exec nice -n 10 "${PY:-python3}" scripts/generate-audio.py --workers "${1:-4}"
