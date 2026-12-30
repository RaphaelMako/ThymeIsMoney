#!/bin/bash
# Sets up and runs the two copies of Thyme. See docs/private-setup.md.
#
#   scripts/thyme.sh setup-demo      a copy with made-up data, for development
#   scripts/thyme.sh load-demo       fill it, after signing up in the browser
#   scripts/thyme.sh setup-private   your own copy, with your real bank data
#   scripts/thyme.sh start           open the private copy
#   scripts/thyme.sh update          bring the private copy up to date
set -euo pipefail
umask 077
cd "$(dirname "$0")/.."

# Docker Desktop's own location, for accounts that haven't added it to PATH
export PATH="$PATH:$HOME/.docker/bin:/Applications/Docker.app/Contents/Resources/bin"

PRIVATE_PORT=3100

fail() { echo "$1" >&2; exit 1; }

need_tools() {
  command -v npm >/dev/null || fail "Install Node first: https://nodejs.org"
  command -v docker >/dev/null || fail "Install Docker Desktop first: https://docker.com"
  docker info >/dev/null 2>&1 || fail "Open Docker Desktop, wait until it's running, then try again."
}

# Real bank data and keys: not something for Claude to run
not_claude() {
  [ -z "${CLAUDECODE:-}" ] || fail "This is for the private copy. Run it yourself, in your own Terminal."
}

# False when an earlier setup already saved its settings, so it can carry on
is_new() {
  [ -e .env ] || return 0
  grep -q "^THYME_COPY=\"$1\"" .env || fail "This folder already holds a different copy of Thyme."
  return 1
}

only_private() {
  not_claude
  grep -q '^THYME_COPY="private"' .env 2>/dev/null || fail "This folder isn't your private copy."
}

ask_key() {
  local value
  read -rsp "$1: " value
  echo >&2
  [[ "$value" =~ ^[A-Za-z0-9]+$ ]] || fail "That doesn't look like a Plaid key. Nothing was saved."
  echo "$value"
}

start_db() {
  docker compose up -d
  for _ in $(seq 1 60); do
    # Over the network, because the first start briefly runs without it
    docker compose exec -T db pg_isready -q -h 127.0.0.1 -U thyme && return
    sleep 1
  done
  fail "The database didn't start. Check Docker Desktop."
}

# name, database port, Plaid client id, Plaid secret, Plaid environment
write_env() {
  local password
  password="$(openssl rand -hex 24)"
  cat > .env <<EOF
THYME_COPY="$1"
COMPOSE_PROJECT_NAME="thyme-$1"
DB_CONTAINER="thyme-$1-db"
DB_PORT="$2"
POSTGRES_PASSWORD="$password"
DATABASE_URL="postgresql://thyme:$password@localhost:$2/thyme"
AUTH_SECRET="$(openssl rand -base64 32)"
AUTH_TRUST_HOST="true"
TOKEN_ENCRYPTION_KEY="$(openssl rand -base64 32)"
PLAID_CLIENT_ID="$3"
PLAID_SECRET="$4"
PLAID_ENV="$5"
EOF
}

case "${1:-}" in
  setup-demo)
    need_tools
    if is_new demo; then write_env demo 5432 "" "" sandbox; fi
    npm ci
    start_db
    npx prisma migrate deploy
    echo
    echo "Ready. Run 'npm run dev', sign up at http://localhost:3000 with any made-up"
    echo "email, then run 'scripts/thyme.sh load-demo' in a second Terminal window."
    ;;

  load-demo)
    grep -q '^THYME_COPY="demo"' .env 2>/dev/null || fail "This folder isn't a demo copy."
    demo="$(mktemp -d)/demo.json"
    npm run --silent data:generate -- "$demo"
    npm run --silent data:import -- "$demo"
    ;;

  setup-private)
    not_claude
    need_tools
    # Other accounts on this Mac can't open the folder
    chmod 700 .
    if is_new private; then
      echo "From https://dashboard.plaid.com/team/keys. What you paste stays hidden."
      client_id="$(ask_key "Plaid client ID")"
      secret="$(ask_key "Plaid production secret")"
      write_env private 5433 "$client_id" "$secret" production
    fi
    npm ci
    npm run build
    start_db
    npx prisma migrate deploy
    git rev-parse HEAD > .next/thyme-built
    echo
    echo "Ready. Run 'scripts/thyme.sh start'."
    echo "Save a copy of the .env file in your password manager: without its"
    echo "TOKEN_ENCRYPTION_KEY, every bank has to be linked again."
    ;;

  start)
    only_private
    need_tools
    start_db
    echo "Thyme is at http://localhost:$PRIVATE_PORT. Keep this window open."
    # This Mac only, not the rest of the network
    exec npx next start -H 127.0.0.1 -p "$PRIVATE_PORT"
    ;;

  update)
    only_private
    need_tools
    ! lsof -nP -iTCP:"$PRIVATE_PORT" -sTCP:LISTEN >/dev/null || fail "Stop Thyme first: press Control-C in its window."
    [ -z "$(git status --porcelain)" ] || fail "Files here were changed by hand, so nothing was updated."
    git fetch --quiet
    if [ -z "$(git log --oneline 'HEAD..@{u}')" ] && [ "$(git rev-parse HEAD)" = "$(cat .next/thyme-built 2>/dev/null)" ]; then
      echo "Already up to date."
      exit
    fi
    echo "New in this update:"
    git --no-pager log --format='  %s' 'HEAD..@{u}'
    git --no-pager diff --stat 'HEAD..@{u}'
    echo "To read every change first: git diff 'HEAD..@{u}'"
    read -rp "Install it? (y/n) " answer
    [ "$answer" = y ] || fail "Nothing was changed."
    start_db
    mkdir -p backups
    backup="backups/before-update-$(date +%Y-%m-%d-%H%M%S).dump"
    docker compose exec -T db pg_dump -U thyme -Fc thyme > "$backup"
    echo "Your data is backed up in $backup"
    git merge --ff-only --quiet '@{u}'
    npm ci
    npm run build
    # Last, so a failed build leaves the data as it was
    npx prisma migrate deploy
    git rev-parse HEAD > .next/thyme-built
    echo "Updated. Run 'scripts/thyme.sh start'."
    ;;

  *)
    sed -n '4,8p' "$0" | cut -c3-
    exit 1
    ;;
esac
