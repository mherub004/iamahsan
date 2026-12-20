#!/usr/bin/env bash
set -euo pipefail

# High-entropy secret patterns (industry-standard, like gitleaks/trufflehog):
#   - AWS access key IDs
#   - Google API keys
#   - GitHub personal access tokens
#   - Slack tokens
#   - Stripe live/test keys
#   - Private key blocks (RSA/OpenSSH/EC/DSA)
#   - Inline assignments of secrets to env-like names (catches accidental hardcoding)
# This deliberately does NOT match plain words like "token"/"secret" in comments,
# CSS theme variables, GitHub Actions `secrets.*` references, or HTTP header names.
PATTERNS='AKIA[0-9A-Z]{16}|AIza[0-9A-Za-z\-_]{35}|ghp_[A-Za-z0-9]{36}|gho_[A-Za-z0-9]{36}|ghu_[A-Za-z0-9]{36}|ghs_[A-Za-z0-9]{36}|xox[baprs]-[0-9A-Za-z-]{10,}|sk_live_[0-9a-zA-Z]{24,}|sk_test_[0-9a-zA-Z]{24,}|-----BEGIN (RSA|OPENSSH|EC|DSA|PGP) PRIVATE KEY|(password|passwd|secret|api[_-]?key|access[_-]?key|client[_-]?secret|token)[[:space:]]*[=:][[:space:]]*["'"'"'][A-Za-z0-9_\-]{16,}["'"'"']'

# Find files that may contain hardcoded secrets, excluding node_modules, .git,
# build artifacts, and the known safe worker file.
# We use find to filter out symbolic links (avoiding symlink traversal attacks),
# and pass `--` to grep to stop option parsing (preventing injection via filenames).
# We list only file names to avoid leaking potential secret values.
matches=$(find . -type f -not -type l \
    -not -path './node_modules/*' \
    -not -path './.git/*' \
    -not -path './.cache/*' \
    -not -path './public/*' \
    -not -path './worker/index.js' \
    -exec grep -lI -E -- "$PATTERNS" {} + 2>/dev/null | sort -u || true)

if [[ -n "$matches" ]]; then
  count=$(echo "$matches" | wc -l)
  echo "⚠️ Potential hardcoded secret detected in $count file(s):"
  echo "$matches"
  exit 1
fi

echo "✅ No hardcoded secrets found."
