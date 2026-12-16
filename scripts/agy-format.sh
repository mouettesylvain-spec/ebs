#!/usr/bin/env bash
# Antigravity PostToolUse hook: format and auto-fix the Python file just edited/written.
# Reads the hook JSON on stdin; never blocks (always exits 0 and emits {}).
set -uo pipefail

read -r file workdir < <(
  python3 -c '
import json, sys
try:
    d = json.load(sys.stdin)
except Exception:
    d = {}
args = (d.get("toolCall") or {}).get("args") or {}
path = (
    args.get("Path")
    or args.get("TargetFile")
    or args.get("AbsolutePath")
    or args.get("file_path")
    or ""
)
ws = d.get("workspacePaths") or []
cwd = d.get("cwd") or (ws[0] if ws else "") or ".."
print(f"{path}\t{cwd}")
' 2>/dev/null
) || {
  echo "{}"
  exit 0
}

case "${file:-}" in
  *.py)
    if cd "${workdir:-..}" 2>/dev/null && [ -f pyproject.toml ]; then
      if [ -x .venv/bin/ruff ]; then
        .venv/bin/ruff format --quiet "$file" >/dev/null 2>&1 || true
        .venv/bin/ruff check --fix --quiet "$file" >/dev/null 2>&1 || true
      elif command -v uv >/dev/null 2>&1; then
        uv run --no-sync --quiet ruff format --quiet "$file" >/dev/null 2>&1 || true
        uv run --no-sync --quiet ruff check --fix --quiet "$file" >/dev/null 2>&1 || true
      fi
    fi
    ;;
esac

echo "{}"
exit 0
