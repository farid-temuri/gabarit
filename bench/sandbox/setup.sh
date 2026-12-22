#!/bin/sh
# Builds the toolchain every proof run uses, outside the user's home: /private/tmp/gabarit-bench.
# Same for every arm. Rerun after a reboot (tmp is wiped) or when a pin changes.
set -e
R=/private/tmp/gabarit-bench
REPO="$(cd "$(dirname "$0")/../.." && pwd)"
CLAUDE_VERSION=2.1.352
ANTHROPIC_SKILLS_COMMIT=c82f95bc9d46711013adb11f692bcd915f559ce0
mkdir -p "$R/bin" "$R/jobs"
cp "$HOME/.local/share/claude/versions/$CLAUDE_VERSION" "$R/bin/claude"
cp "$(command -v bun)" "$R/bin/bun"
[ -x "$R/py/bin/python" ] || /usr/bin/python3 -m venv "$R/py"
"$R/py/bin/pip" install -q --disable-pip-version-check pypdf==5.9.0 pdfplumber pypdfium2 reportlab pdf2image pillow pytesseract pandas
if [ ! -d "$R/anthropic-skills" ]; then git clone -q https://github.com/anthropics/skills "$R/anthropic-skills"; fi
git -C "$R/anthropic-skills" fetch -q origin && git -C "$R/anthropic-skills" checkout -q "$ANTHROPIC_SKILLS_COMMIT"
rm -rf "$R/gabarit" && mkdir -p "$R/gabarit"
cp -R "$REPO/src" "$REPO/skills" "$REPO/package.json" "$REPO/bun.lock" "$R/gabarit/"
(cd "$R/gabarit" && "$R/bin/bun" install --production --frozen-lockfile >/dev/null)
cp "$REPO/bench/sandbox/run.sh" "$REPO/bench/sandbox/profile.sb" "$R/"
cat > "$R/gabarit.json" <<JSON
{ "mcpServers": { "gabarit": { "command": "$R/bin/bun", "args": ["$R/gabarit/src/index.ts"], "env": { "GABARIT_SKILLS": "$R/gabarit/skills" } } } }
JSON
echo '{ "mcpServers": {} }' > "$R/none.json"
"$R/py/bin/pip" freeze --disable-pip-version-check > "$R/pip-freeze.txt"
echo "ready: $R ($("$R/bin/claude" --version))"
