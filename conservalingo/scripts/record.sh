#!/usr/bin/env bash
# Grava, em segundo plano, só as falas que ainda não têm clipe. Uso: PY=/caminho/venv/bin/python scripts/record.sh [processos]
set -euo pipefail
cd "$(dirname "$0")/.."
npx tsx scripts/audio-jobs.ts
exec nice -n 10 "${PY:-python3}" scripts/generate-audio.py --workers "${1:-4}"
