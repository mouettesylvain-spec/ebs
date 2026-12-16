"""PreToolUse hook for Antigravity: enforce repository deny guardrails.

Mirrors the deny rules from ``.claude/settings.json``:
- Block destructive git commands (force push, push --delete/--mirror, reset --hard, clean).
- Block direct SLURM CLI commands (sbatch, scancel, sacctmgr) outside tests/FakeSlurm.
- Block reading/editing/writing ``.env``, ``.env.*``, and ``deploy/**/secrets/**`` in the repo.
"""

from __future__ import annotations

import json
import os
import shlex
import sys
from pathlib import Path
from typing import Any

_FILE_TOOLS = {
    "read_file",
    "edit_file",
    "write_file",
    "view_file",
    "write_to_file",
    "replace_file_content",
    "multi_replace_file_content",
}

_DENIED_SLURM_COMMANDS = {"sbatch", "scancel", "sacctmgr"}
_SHELL_EXECUTABLES = {"sh", "bash", "dash", "zsh", "ksh"}
_WRAPPER_COMMANDS = {"env", "sudo", "command", "nohup", "time", "nice", "xargs"}

_GIT_OPTS_WITH_VALUE = {
    "-C",
    "-c",
    "--git-dir",
    "--work-tree",
    "--namespace",
    "--super-prefix",
    "--config-env",
    "--exec-path",
    "--list-cmds",
}


def _deny(reason: str) -> dict[str, str]:
    return {"decision": "deny", "reason": reason}


def _split_shell_segments(command_line: str) -> list[str]:
    """Split a shell command line into simple command segments outside quotes."""
    segments: list[str] = []
    current: list[str] = []
    in_single = False
    in_double = False
    escaped = False
    i = 0
    n = len(command_line)

    while i < n:
        ch = command_line[i]
        if escaped:
            current.append(ch)
            escaped = False
            i += 1
            continue

        if ch == "\\" and not in_single:
            current.append(ch)
            escaped = True
            i += 1
            continue

        if ch == "'" and not in_double:
            in_single = not in_single
            current.append(ch)
            i += 1
            continue

        if ch == '"' and not in_single:
            in_double = not in_double
            current.append(ch)
            i += 1
            continue

        if not in_single and not in_double:
            two = command_line[i : i + 2]
            if two in {"&&", "||", "$("}:
                seg = "".join(current).strip()
                if seg:
                    segments.append(seg)
                current.clear()
                i += 2
                continue
            if ch in {";", "|", "\n", "&", "(", ")", "`"}:
                seg = "".join(current).strip()
                if seg:
                    segments.append(seg)
                current.clear()
                i += 1
                continue

        current.append(ch)
        i += 1

    seg = "".join(current).strip()
    if seg:
        segments.append(seg)
    return segments


def _tokenize(segment: str) -> list[str]:
    try:
        return shlex.split(segment)
    except ValueError:
        return segment.split()


def _strip_wrappers(tokens: list[str]) -> list[str]:
    idx = 0
    while idx < len(tokens):
        tok = tokens[idx]
        # Leading env assignment like FOO=bar
        if "=" in tok and not tok.startswith("-") and tok.split("=", 1)[0].isidentifier():
            idx += 1
            continue
        base = os.path.basename(tok)
        if base in _WRAPPER_COMMANDS:
            idx += 1
            # Skip simple wrapper flags
            while idx < len(tokens) and tokens[idx].startswith("-"):
                idx += 1
            continue
        if base == "timeout":
            idx += 1
            while idx < len(tokens) and tokens[idx].startswith("-"):
                idx += 1
            if idx < len(tokens):
                idx += 1  # duration argument
            continue
        break
    return tokens[idx:]


def _git_subcommand(args: list[str]) -> tuple[str | None, list[str]]:
    i = 0
    while i < len(args):
        tok = args[i]
        if tok == "--":
            i += 1
            break
        if tok in _GIT_OPTS_WITH_VALUE:
            i += 2
            continue
        if tok.startswith("-"):
            i += 1
            continue
        return tok, args[i + 1 :]
    if i < len(args):
        return args[i], args[i + 1 :]
    return None, []


def _check_git_push(rest: list[str]) -> str | None:
    skip_next = False
    end_of_opts = False
    for tok in rest:
        if skip_next:
            skip_next = False
            continue
        if not end_of_opts and tok == "--":
            end_of_opts = True
            continue
        if not end_of_opts and tok.startswith("-"):
            if tok in {"--repo", "--receive-pack", "--exec", "-o", "--push-option"}:
                skip_next = True
                continue
            if (
                tok.startswith("--force")
                or tok in {"--delete", "--mirror"}
                or (not tok.startswith("--") and ("f" in tok[1:] or "d" in tok[1:]))
            ):
                return f"Destructive git push option '{tok}' is denied by repository policy."
            continue
        # Positional argument (remote or refspec)
        if tok.startswith("+") or ":+" in tok:
            return f"Force-push refspec '{tok}' is denied by repository policy."
    return None


def check_command_line(command_line: str) -> str | None:
    """Return a deny reason if *command_line* violates repository command policy."""
    for segment in _split_shell_segments(command_line):
        tokens = _strip_wrappers(_tokenize(segment))
        if not tokens:
            continue
        exe = os.path.basename(tokens[0])
        if exe in _DENIED_SLURM_COMMANDS:
            return (
                f"Direct SLURM command '{exe}' is denied by repository policy; "
                "use FakeSlurm in tests."
            )
        if exe in _SHELL_EXECUTABLES:
            for i, tok in enumerate(tokens[1:], start=1):
                if tok == "-c" and i + 1 < len(tokens):
                    nested = check_command_line(tokens[i + 1])
                    if nested is not None:
                        return nested
        if exe == "git":
            subcmd, rest = _git_subcommand(tokens[1:])
            if subcmd == "clean":
                return "git clean is denied by repository policy."
            if subcmd == "reset" and "--hard" in rest:
                return "git reset --hard is denied by repository policy."
            if subcmd == "push":
                reason = _check_git_push(rest)
                if reason is not None:
                    return reason
    return None


def _is_sensitive_relative_path(rel: Path) -> bool:
    name = rel.name
    if name == ".env" or name.startswith(".env."):
        return True
    parts = rel.parts
    return len(parts) >= 2 and parts[0] == "deploy" and "secrets" in parts[1:]


def check_file_path(raw_path: str, workspace_root: Path) -> str | None:
    """Return a deny reason if *raw_path* points to a denied sensitive file."""
    if not raw_path:
        return None

    candidate = Path(raw_path).expanduser()
    abs_candidate = candidate if candidate.is_absolute() else workspace_root / candidate

    candidates_to_check: list[tuple[Path, Path]] = [
        (Path(os.path.normpath(str(abs_candidate))), Path(os.path.normpath(str(workspace_root)))),
        (abs_candidate.resolve(), workspace_root.resolve()),
    ]
    for target, root in candidates_to_check:
        try:
            rel = target.relative_to(root)
        except ValueError:
            continue
        if _is_sensitive_relative_path(rel):
            return f"Access to sensitive path '{rel.as_posix()}' is denied by repository policy."
    return None


def _extract_workspace_root(payload: dict[str, Any]) -> Path:
    workspace_paths = payload.get("workspacePaths")
    if isinstance(workspace_paths, list) and workspace_paths:
        first = workspace_paths[0]
        if isinstance(first, str) and first:
            return Path(first)
    cwd = payload.get("cwd")
    if isinstance(cwd, str) and cwd:
        return Path(cwd)
    return Path(__file__).resolve().parents[1]


def evaluate_payload(payload: dict[str, Any]) -> dict[str, str]:
    """Evaluate a PreToolUse hook payload and return the response object."""
    tool_call = payload.get("toolCall")
    if not isinstance(tool_call, dict):
        return {}
    name = tool_call.get("name")
    args = tool_call.get("args")
    if not isinstance(name, str) or not isinstance(args, dict):
        return {}

    if name == "run_command":
        cmd = args.get("CommandLine") or args.get("command") or ""
        if isinstance(cmd, str):
            reason = check_command_line(cmd)
            if reason is not None:
                return _deny(reason)
        return {}

    if name in _FILE_TOOLS:
        raw_path = (
            args.get("Path")
            or args.get("TargetFile")
            or args.get("AbsolutePath")
            or args.get("file_path")
            or ""
        )
        if isinstance(raw_path, str):
            reason = check_file_path(raw_path, _extract_workspace_root(payload))
            if reason is not None:
                return _deny(reason)
        return {}

    return {}


def main() -> int:
    try:
        raw = sys.stdin.read()
        loaded: object = json.loads(raw) if raw.strip() else {}
        payload: dict[str, Any] = loaded if isinstance(loaded, dict) else {}
    except Exception:
        payload = {}

    result = evaluate_payload(payload)
    sys.stdout.write(json.dumps(result))
    sys.stdout.write("\n")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
