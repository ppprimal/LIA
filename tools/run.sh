#!/usr/bin/env bash
# Wrapper per tools/instagram_session.py: attiva il venv del progetto e lancia lo script.
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(dirname "$ROOT")"
# shellcheck disable=SC1090
source "$PROJECT_ROOT/.venv/bin/activate"
exec python "$ROOT/instagram_session.py" "$@"
