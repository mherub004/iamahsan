#!/usr/bin/env bash
set -euo pipefail

# Patterns that may indicate hard‑coded secrets or credentials.
PATTERNS="AKIA|AIza|secret|password|token|Bearer|Authorization"

# Search all files except node_modules, .git, and known allowed file.
# Exclude the specific line where "Authorization" header is intentionally used (worker/index.js).
if grep -RInE "$PATTERNS" . \
    --exclude-dir=node_modules \
    --exclude-dir=.git \
    --exclude=worker/index.js; then
  echo "⚠️ Potential secret pattern detected. Review the above matches."
  exit 1
fi

echo "✅ No secret patterns found."
