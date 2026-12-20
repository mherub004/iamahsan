#!/usr/bin/env bash
set -euo pipefail

# High-entropy secret patterns (industry-standard, like gitleaks/trufflehog):
#   - AWS access key IDs
#   - Google API keys
#   - GitHub personal access tokens
#   - Slack tokens
#   - Stripe live/test keys
#   - Private key blocks (RSA/OpenSSH/EC/DSA/PGP)
#   - Inline assignments of secrets to env-like names (catches accidental hardcoding)
# This deliberately does NOT match plain words like "token"/"secret" in comments,
# CSS theme variables, GitHub Actions `secrets.*` references, or HTTP header names,
# which produced false positives that broke CI.
PATTERNS='AKIA[0-9A-Z]{16}|AIza[0-9A-Za-z\-_]{35}|ghp_[A-Za-z0-9]{36}|gho_[A-Za-z0-9]{36}|ghu_[A-Za-z0-9]{36}|ghs_[A-Za-z0-9]{36}|xox[baprs]-[0-9A-Za-z-]{10,}|sk_live_[0-9a-zA-Z]{24,}|sk_test_[0-9a-zA-Z]{24,}|-----BEGIN (RSA|OPENSSH|EC|DSA|PGP) PRIVATE KEY|(password|passwd|secret|api[_-]?key|access[_-]?key|client[_-]?secret|token)[[:space:]]*[=:][[:space:]]*["'"'"']?[A-Za-z0-9_\-]{12,}["'"'"']?'

# Find files that may contain hardcoded secrets, excluding node_modules, .git,
# and the known safe worker file. The Gatsby cache (.cache) and build output
# (public) are scanned too so secrets baked into build artifacts are caught.
# We use find to filter out symbolic links (avoiding symlink traversal attacks),
# and pass `--` to grep to stop option parsing (preventing injection via filenames).
# We do not print matching file paths by default (prevents info disclosure in
# CI logs); only a count is shown unless SECURITY_DEBUG=1.
matches=$(find . -type f -not -type l \
    -not -path './node_modules/*' \
    -not -path './.git/*' \
    -not -path './worker/index.js' \
    -exec grep -lI -E -- "$PATTERNS" {} + 2>/dev/null | sort -u || true)

if [[ -n "$matches" ]]; then
  count=$(echo "$matches" | wc -l)
  echo "⚠️ Potential hardcoded secret detected in $count file(s)."
  if [[ "${SECURITY_DEBUG:-0}" == "1" ]]; then
    echo "Matching files (debug only):"
    echo "$matches"
  fi
  exit 1
fi

echo "✅ No hardcoded secrets found."
