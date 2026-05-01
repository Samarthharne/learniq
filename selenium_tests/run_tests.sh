#!/usr/bin/env bash
# ─────────────────────────────────────────────────────────────────────────────
# run_tests.sh  —  Bootstrap & run the learnIQ Selenium test suite
#
# Usage:
#   ./run_tests.sh                   # all tests, headed Chrome
#   ./run_tests.sh --headless        # headless Chrome
#   ./run_tests.sh -m smoke          # only smoke tests
#   ./run_tests.sh -m "auth"         # only auth tests
#   ./run_tests.sh -k test_login     # tests matching keyword
#   ./run_tests.sh --co              # collect only (dry-run)
# ─────────────────────────────────────────────────────────────────────────────
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
cd "$SCRIPT_DIR"

# ── Colour helpers ────────────────────────────────────────────────────────────
GREEN='\033[0;32m'; YELLOW='\033[1;33m'; RED='\033[0;31m'; NC='\033[0m'
info()  { echo -e "${GREEN}[INFO]${NC}  $*"; }
warn()  { echo -e "${YELLOW}[WARN]${NC}  $*"; }
error() { echo -e "${RED}[ERROR]${NC} $*"; }

# ── Python virtual-environment (single project-root venv) ─────────────────────
VENV_DIR="$ROOT_DIR/venv"
if [[ ! -d "$VENV_DIR" ]]; then
    info "Creating virtual environment at $VENV_DIR …"
    python3 -m venv "$VENV_DIR"
fi
# shellcheck disable=SC1091
source "$VENV_DIR/bin/activate"

# ── Ensure Chrome is installed (runtime) ─────────────────────────────────────
if ! command -v google-chrome &>/dev/null && ! command -v chromium-browser &>/dev/null; then
    warn "Chrome not found — attempting to install Google Chrome …"
    if command -v apt-get &>/dev/null; then
        wget -q -O /tmp/google-chrome.deb \
            "https://dl.google.com/linux/direct/google-chrome-stable_current_amd64.deb"
        apt-get install -y /tmp/google-chrome.deb 2>/dev/null || \
        dpkg -i /tmp/google-chrome.deb || apt-get install -f -y
        info "Chrome installed."
    else
        error "Cannot auto-install Chrome on this OS. Please install manually."
        exit 1
    fi
else
    info "Chrome found: $(command -v google-chrome 2>/dev/null || command -v chromium-browser)"
fi

# ── Install Python dependencies ───────────────────────────────────────────────
info "Installing Python dependencies …"
pip install -q --upgrade pip
pip install -q -r "$ROOT_DIR/requirements.txt"

# ── Create reports directory ──────────────────────────────────────────────────
mkdir -p reports/screenshots

# ── Load environment ──────────────────────────────────────────────────────────
if [[ -f ".env" ]]; then
    info "Loading .env …"
    set -a; source .env; set +a
fi

# ── Run pytest ────────────────────────────────────────────────────────────────
info "Starting Selenium tests …"
info "Frontend: ${FRONTEND_URL:-http://localhost:3000}"
info "Backend:  ${BACKEND_URL:-http://localhost:8001}"

pytest "$@" || {
    error "Some tests failed — screenshots saved in reports/screenshots/"
    exit 1
}

info "All tests passed ✓  Report: reports/test_report.html"
