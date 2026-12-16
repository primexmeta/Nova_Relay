#!/usr/bin/env bash
# Installs Nova Relay on a Debian or Ubuntu server in one command: git, Node.js 22, the code, then
# `npm run deploy` (build, https with Caddy, a systemd service, checks). Safe to run again: it updates instead.
#
#   curl -fsSL https://raw.githubusercontent.com/primexmeta/marketing_ai_automation/main/scripts/install.sh \
#     | bash -s -- --domain relay.example.com --email you@example.com
#
# Options: --domain (required for https), --email (Let's Encrypt notices), --pm2 (pm2 instead of systemd),
#          --proxy nginx, --port 3000,
#          --dir /path (default ~/nova-relay), --dry-run (write config files only). Without --domain it installs and
#          builds the app and prints how to start it (on 127.0.0.1 only).
set -euo pipefail

# all in one function, called on the last line: with `curl | bash` nothing runs until the whole script has arrived
main() {
  REPO="https://github.com/primexmeta/marketing_ai_automation"
  DIR="${NOVA_DIR:-$HOME/nova-relay}"
  DOMAIN=""
  ARGS=()
  while [ $# -gt 0 ]; do
    case "$1" in
      --dir) DIR="$2"; shift 2 ;;
      --dir=*) DIR="${1#--dir=}"; shift ;;
      --domain) DOMAIN="$2"; ARGS+=("$1" "$2"); shift 2 ;;
      --domain=*) DOMAIN="${1#--domain=}"; ARGS+=("$1"); shift ;;
      *) ARGS+=("$1"); shift ;;
    esac
  done

  say() { printf '\n\033[36m==>\033[0m \033[1m%s\033[0m\n' "$1"; }
  die() { printf '\n\033[31m✗ %s\033[0m\n' "$1" >&2; exit 1; }

  SUDO=""
  if [ "$(id -u)" -ne 0 ]; then
    command -v sudo >/dev/null || die "Run this as root, or install sudo."
    SUDO="sudo"
  fi
  command -v apt-get >/dev/null || die "This installer needs Debian or Ubuntu (apt-get). Elsewhere follow the README: Quick start."

  say "System packages (git, curl)"
  need=()
  for p in git curl ca-certificates; do dpkg -s "$p" >/dev/null 2>&1 || need+=("$p"); done
  if [ ${#need[@]} -gt 0 ]; then
    $SUDO apt-get update -qq
    DEBIAN_FRONTEND=noninteractive $SUDO apt-get install -y -qq "${need[@]}"
  fi
  echo "ok"

  say "Node.js 22"
  node_ok() {
    command -v node >/dev/null || return 1
    node -e 'const [a,b]=process.versions.node.split(".").map(Number);process.exit(a>22||(a===22&&b>=13)?0:1)'
  }
  UPGRADED=0
  if node_ok; then
    echo "Node.js $(node -v)"
  else
    [ -n "$(command -v node || true)" ] && echo "Node.js $(node -v) is too old; installing Node.js 22 (NodeSource)."
    curl -fsSL https://deb.nodesource.com/setup_22.x | $SUDO -E bash -
    DEBIAN_FRONTEND=noninteractive $SUDO apt-get install -y -qq nodejs
    hash -r
    node_ok || die "Node.js 22 did not install. Install it by hand (https://nodejs.org), then run this again."
    echo "Node.js $(node -v)"
    UPGRADED=1
  fi

  say "The code ($DIR)"
  if [ -d "$DIR/.git" ]; then
    git -C "$DIR" pull --ff-only
  else
    [ -e "$DIR" ] && die "$DIR exists and is not a Nova Relay checkout. Move it away, or pass --dir /another/path."
    git clone --depth 1 "$REPO" "$DIR"
  fi
  cd "$DIR"
  # packages installed under an older Node can fail at start: install them again for this one
  if [ "$UPGRADED" -eq 1 ] && [ -d node_modules ]; then rm -rf node_modules; fi

  if [ -n "$DOMAIN" ]; then
    say "Deploy to https://$DOMAIN"
    npm run deploy -- "${ARGS[@]}" </dev/null
  else
    say "Setup (no --domain given: local install only)"
    npm run setup </dev/null
    echo
    echo "Installed in $DIR. Start it with:  cd $DIR && npm start"
    echo "It listens on 127.0.0.1:3000 only. For https on a domain, point the domain's DNS A record at this server, then run:"
    echo "  cd $DIR && npm run deploy -- --domain relay.example.com --email you@example.com"
  fi
}

main "$@"
