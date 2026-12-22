#!/bin/bash
# .claude/hooks/on-stop.sh

# Hooks run outside the sandbox, so run the checks in cloud sessions, or locally when opted in.
[ "$CLAUDE_CODE_REMOTE" = "true" ] || [ "$FORGEBEE_STOP_CHECK" = "1" ] || exit 0
cd "$CLAUDE_PROJECT_DIR" || { echo "on-stop: cannot open the project folder" >&2; exit 1; }

# Tries and log live outside the project, one pair per project dir, in a folder only you
# can read: a fixed name in a shared /tmp lets another user plant or read the files.
dir="${TMPDIR:-$HOME/.cache}/forgebee"
mkdir -p "$dir" || { echo "on-stop: cannot create the private folder $dir" >&2; exit 1; }
# A planted symlink or another user's folder would receive the log.
[ ! -L "$dir" ] && [ -O "$dir" ] || { echo "on-stop: $dir is a symlink or not yours" >&2; exit 1; }
chmod 700 "$dir" || { echo "on-stop: cannot make $dir private" >&2; exit 1; }
key=$(printf '%s' "$CLAUDE_PROJECT_DIR" | cksum | cut -d' ' -f1)
tries="$dir/forgebee-check-$key.tries"
log="$dir/forgebee-check-$key.log"

# Your checks pass, so Claude can stop
if bash scripts/check.sh > "$log" 2>&1 < /dev/null; then
  rm -f "$tries"; exit 0
fi

# Still failing after three tries, so let Claude stop
echo try >> "$tries"
if [ "$(wc -l < "$tries")" -gt 3 ]; then
  rm -f "$tries"
  echo '{"systemMessage": "scripts/check.sh is still failing after three tries"}'
  exit 0
fi

# Show Claude what failed, and send it back
echo "scripts/check.sh failed:" >&2
tail -n 80 "$log" | tail -c 8000 >&2
echo "If a check is wrong or you can't reach something, don't work around it. Say what's blocking you." >&2
# Keep this echo: with empty stdout and "No such file" on stderr, Claude Code reads the hook as missing.
echo "Checks failed"
exit 2
