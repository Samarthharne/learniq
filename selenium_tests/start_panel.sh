#!/usr/bin/env bash
# ─────────────────────────────────────────────────────────────────────────────
# start_panel.sh  —  Launch the LearnIQ Selenium Test Control Panel
#
# Usage:
#   ./selenium_tests/start_panel.sh           # panel on :5050
#   ./selenium_tests/start_panel.sh --port 8888
# ─────────────────────────────────────────────────────────────────────────────
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
VENV_DIR="$ROOT_DIR/venv"

GREEN='\033[0;32m'; YELLOW='\033[1;33m'; RED='\033[0;31m'; NC='\033[0m'
info()  { echo -e "${GREEN}[INFO]${NC}  $*"; }
warn()  { echo -e "${YELLOW}[WARN]${NC}  $*"; }
error() { echo -e "${RED}[ERROR]${NC} $*"; }

# ── Virtual environment (single project-root venv) ────────────────────────────
if [[ ! -d "$VENV_DIR" ]]; then
  info "Creating virtual environment at $VENV_DIR …"
  python3 -m venv "$VENV_DIR"
fi
# shellcheck disable=SC1091
source "$VENV_DIR/bin/activate"

# ── Dependencies ───────────────────────────────────────────────────────────────
info "Installing / verifying dependencies …"
pip install -q --upgrade pip
pip install -q -r "$ROOT_DIR/requirements.txt"

# ── Environment ────────────────────────────────────────────────────────────────
if [[ -f "$SCRIPT_DIR/.env" ]]; then
  info "Loading .env …"
  set -a; source "$SCRIPT_DIR/.env"; set +a
fi

PORT="${PANEL_PORT:-5050}"

info "Starting Selenium Panel API on http://localhost:${PORT}/api/"
info "Open the frontend at /tests to access the UI."
info "Press Ctrl+C to stop."
echo ""

cd "$SCRIPT_DIR"
python panel.py --port "$PORT" "$@"
