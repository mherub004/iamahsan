#!/usr/bin/env bash
set -euo pipefail

# Patterns that may indicate hard‑coded secrets or credentials.
PATTERNS="AKIA|AIza|secret|password|token|Bearer|Authorization"

# Find files containing potential secret patterns, excluding node_modules, .git, and the known safe worker file.
# We use find to filter out symbolic links and avoid symlink traversal attacks.
# We list only file names to avoid leaking potential secret values.
matches=$(find . -type f -not -type l \
    -not -path './node_modules/*' \
    -not -path './.git/*' \
    -not -name 'worker/index.js' \
    -exec grep -lI -E "$PATTERNS" {} + 2>/dev/null | sort -u || true)

if [[ -n "$matches" ]]; then
  count=$(echo "$matches" | wc -l)
  echo "⚠️ Potential secret pattern detected in $count file(s)."
  exit 1
fi

echo "✅ No secret patterns found."
