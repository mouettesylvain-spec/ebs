"""Antigravity Stop hook: enforce `make check` when src/ or tests/ Python files changed."""

from __future__ import annotations

import json
import os
import subprocess
import sys
from pathlib import Path
from typing import Any


def _allow() -> int:
    sys.stdout.write('{"decision": "allow"}\n')
    return 0


def _extract_workdir(payload: dict[str, Any]) -> Path:
    cwd = payload.get("cwd")
    if isinstance(cwd, str) and cwd:
        return Path(cwd)
    workspace_paths = payload.get("workspacePaths")
    if isinstance(workspace_paths, list) and workspace_paths:
        first = workspace_paths[0]
        if isinstance(first, str) and first:
            return Path(first)
    return Path(__file__).resolve().parents[1]


def evaluate_stop(payload: dict[str, Any]) -> dict[str, str]:
    """Evaluate a Stop hook payload and return an Antigravity StopHookResult."""
    termination_reason = payload.get("terminationReason")
    if isinstance(termination_reason, str) and termination_reason not in {"", "NO_TOOL_CALL"}:
        return {"decision": "allow"}

    continuation_active = bool(payload.get("continuationActive", False))
    try:
        execution_num = int(payload.get("executionNum", 0))
    except (TypeError, ValueError):
        execution_num = 0
    if continuation_active and execution_num >= 2:
        return {"decision": "allow"}

    workdir = _extract_workdir(payload)
    if not (workdir / "pyproject.toml").is_file():
        return {"decision": "allow"}

    status_proc = subprocess.run(
        ["git", "status", "--porcelain", "--", "src", "tests"],
        cwd=workdir,
        capture_output=True,
        text=True,
        check=False,
    )
    py_changed = any(line.rstrip().endswith(".py") for line in status_proc.stdout.splitlines())
    if not py_changed:
        return {"decision": "allow"}

    env = dict(os.environ)
    if (workdir / ".venv").is_dir() and "UV_NO_SYNC" not in env:
        env["UV_NO_SYNC"] = "1"

    check_proc = subprocess.run(
        ["make", "check"],
        cwd=workdir,
        env=env,
        capture_output=True,
        text=True,
        check=False,
    )
    if check_proc.returncode == 0:
        return {"decision": "allow"}

    combined = "\n".join(part for part in (check_proc.stdout, check_proc.stderr) if part)
    tail = "\n".join(combined.splitlines()[-60:])
    reason = (
        "make check failed with uncommitted Python changes in src/ or tests/. "
        "Fix it before finishing. If you are blocked on a question for the human, "
        "say so explicitly and leave the failing test in place; do not weaken or skip tests.\n"
        "--- last 60 lines ---\n"
        f"{tail}"
    )
    return {"decision": "continue", "reason": reason}


def main() -> int:
    try:
        raw = sys.stdin.read()
        loaded: object = json.loads(raw) if raw.strip() else {}
        payload: dict[str, Any] = loaded if isinstance(loaded, dict) else {}
    except Exception:
        return _allow()

    result = evaluate_stop(payload)
    sys.stdout.write(json.dumps(result))
    sys.stdout.write("\n")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
