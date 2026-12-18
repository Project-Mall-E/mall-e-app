#!/usr/bin/env bash
# Pre-commit CodeRabbit review of your local changes.
#
# Blocks the commit when CodeRabbit reports a finding at or above
# CODERABBIT_GATE (default: major). Never blocks when the review could not
# run (CLI missing, signed out, offline): it warns and lets the commit go.
#
# Skip once:      LEFTHOOK_EXCLUDE=coderabbit git commit ...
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

# --uncommitted = staged changes plus edits to tracked files (not untracked files).
coderabbit review --uncommitted --gate "$gate" </dev/null
status=$?

case "$status" in
  0) exit 0 ;;
  2) warn "finding at or above '$gate'. Fix it, or skip once with LEFTHOOK_EXCLUDE=coderabbit."
     exit 1 ;;
  *) warn "review did not complete (exit $status), not blocking the commit."
     exit 0 ;;
esac
