#!/bin/bash
# scripts/check.sh
# Fast tier only (about 2 minutes). Put slower checks in CI.
# Runs every check, lists the failures, exits 1 if any failed.

cd "$(dirname "$0")/.." || exit 1

failed=""
count=0

run() {
  name="$1"; shift
  count=$((count + 1))
  echo "== $name"
  if ! "$@"; then
    failed="$failed $name"
  fi
}

# Example lines: replace with this project's own commands.
# run lint npm run lint
# run unit npm test
# run php-lint composer lint
# run build make build

# An unfilled script must not pass, or the Stop hook guards nothing.
if [ "$count" -eq 0 ]; then
  echo "No checks defined in scripts/check.sh"
  exit 1
fi
if [ -n "$failed" ]; then
  echo "FAILED:$failed"
  exit 1
fi
echo "All checks passed"
