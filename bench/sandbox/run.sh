#!/bin/sh
# One proof run, inside the macOS sandbox: no access to /Users or to other runs. Args: job-dir arm model tools budget competitor-path
set -e
R=/private/tmp/gabarit-bench
job="$1"; arm="$2"; model="$3"; tools="$4"; budget="$5"; competitor="$6"
mcp="$R/none.json"
case "$arm" in
  gabarit) mcp="$R/gabarit.json" ;;
  competitor) mkdir -p "$job/work/.claude/skills" && cp -R "$R/anthropic-skills/$competitor" "$job/work/.claude/skills/" ;;
  plain) ;;
  *) echo "unknown arm: $arm" >&2; exit 2 ;;
esac
mkdir -p "$job/home" "$job/tmp"
cd "$job/work"
exec /usr/bin/env -i HOME="$job/home" TMPDIR="$job/tmp" USER=bench LANG=en_US.UTF-8 \
  PATH="$R/py/bin:$R/bin:/opt/homebrew/bin:/opt/local/bin:/usr/local/bin:/usr/bin:/bin" \
  CLAUDE_CODE_OAUTH_TOKEN="$CLAUDE_CODE_OAUTH_TOKEN" \
  /usr/bin/sandbox-exec -f "$R/profile.sb" -D JOB="$job" \
  "$R/bin/claude" -p --setting-sources project --strict-mcp-config --mcp-config "$mcp" \
  --model "$model" --allowedTools "$tools" --max-budget-usd "$budget" \
  --output-format stream-json --verbose < "$job/work/TASK.md"
