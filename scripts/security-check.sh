#!/usr/bin/env bash
set -euo pipefail

# Patterns that may indicate hard‑coded secrets or credentials.
PATTERNS="AKIA|AIza|secret|password|token|Bearer|Authorization"

# Find files containing potential secret patterns, excluding node_modules, .git, and the known safe worker file.
# We list only file names to avoid leaking potential secret values.
matches=$(grep -rIlE "$PATTERNS" . \
    --exclude-dir=node_modules \
    --exclude-dir=.git \
    --exclude=worker/index.js \
    --no-follow-symlinks || true)

if [[ -n "$matches" ]]; then
  count=$(echo "$matches" | wc -l)
  echo "⚠️ Potential secret pattern detected in $count file(s)."
  exit 1
fi

echo "✅ No secret patterns found."
