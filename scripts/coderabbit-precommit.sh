#!/usr/bin/env bash
# Pre-commit CodeRabbit review of your local changes.
#
# Blocks the commit when CodeRabbit reports a finding at or above
# CODERABBIT_GATE (default: major), and when the review starts but does not
# finish. Skips (warns, lets the commit go) only when it cannot start:
# CLI missing or signed out.
#
# Do not skip (LEFTHOOK_EXCLUDE=coderabbit) past a Major finding: fix it or list it in the PR.
# Change the bar: CODERABBIT_GATE=critical git commit ...
set -u

export PATH="$HOME/.local/bin:$PATH"
gate="${CODERABBIT_GATE:-major}"

warn() { printf 'coderabbit: %s\n' "$1" >&2; }

if ! command -v coderabbit >/dev/null 2>&1; then
  warn "CLI not installed, skipping review. Install: https://docs.coderabbit.ai/cli"
  exit 0
fi

if ! coderabbit auth status --agent 2>/dev/null | grep -q '"authenticated":true'; then
  warn "not signed in, skipping review. Run: coderabbit auth login"
  exit 0
fi

# --agent is required: plain-text mode leaked memory to 28 GB and was OOM-killed.
# --uncommitted = staged changes plus edits to tracked files (not untracked files).
out="$(mktemp)"
trap 'rm -f "$out"' EXIT
# Cap the review (CODERABBIT_MEM_MAX, default 4G, no swap; CODERABBIT_TIMEOUT, default 15m) so a
# leak kills only the review, not the desktop session. Needs systemd-run; without it, no cap.
cmd=(coderabbit review --agent --uncommitted --gate "$gate")
if command -v systemd-run >/dev/null 2>&1 && systemd-run --user --scope --quiet true 2>/dev/null; then
  cmd=(systemd-run --user --scope --quiet -p "MemoryMax=${CODERABBIT_MEM_MAX:-4G}" -p MemorySwapMax=0 "${cmd[@]}")
fi
timeout "${CODERABBIT_TIMEOUT:-15m}" "${cmd[@]}" </dev/null >"$out" 2>&1
status=$?

# A pass needs exit 0 AND a "complete" line. A run cut off without one is not a pass.
if [ "$status" -eq 0 ] && grep -q '"type":"complete".*"outcome":"completed"' "$out"; then
  exit 0
fi

grep '"type":"complete"' "$out" >&2 || tail -n 20 "$out" >&2
if [ "$status" -eq 2 ]; then
  warn "finding at or above '$gate'. Fix it, or open the PR with the finding listed."
else
  warn "review did not complete (exit $status). Re-run it; an unfinished review is not a pass."
fi
exit 1
