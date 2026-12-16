"""Unit tests for Antigravity agent-kit hooks, scripts, and workspace config."""

from __future__ import annotations

import json
import os
import subprocess
from pathlib import Path
from unittest.mock import MagicMock, patch

import pytest
from scripts import agy_pre_tool, agy_stop_check

REPO_ROOT = Path(__file__).resolve().parents[2]
AGENTS_DIR = REPO_ROOT / ".agents"


@pytest.mark.parametrize(
    "cmd",
    [
        "git push --force",
        "git push --force-with-lease origin feat",
        "git push -f origin feat",
        "git push origin +main",
        "git push origin HEAD:+main",
        "git push --delete origin old",
        "git push -d origin old",
        "git push --mirror",
        "git reset --hard",
        "git -C subdir reset --hard HEAD~1",
        "git clean -fd",
        "cd /tmp && sbatch job.sh",
        "scancel 12345",
        "sacctmgr show user",
        "bash -c 'sbatch job.sh'",
        "env VAR=1 sbatch job.sh",
    ],
)
def test_pre_tool_denies_forbidden_commands(cmd: str) -> None:
    payload = {
        "toolCall": {"name": "run_command", "args": {"CommandLine": cmd}},
        "workspacePaths": [str(REPO_ROOT)],
    }
    res = agy_pre_tool.evaluate_payload(payload)
    assert res["decision"] == "deny"
    assert res["reason"]


@pytest.mark.parametrize(
    "cmd",
    [
        "git status",
        "git grep sbatch",
        'git commit -s -m "docs: never run git push --force"',
        "uv run pytest -k sbatch -q",
        "git push -u origin task/P0-01-scaffold",
        "git reset --soft HEAD~1",
        "make check",
    ],
)
def test_pre_tool_allows_safe_commands(cmd: str) -> None:
    payload = {
        "toolCall": {"name": "run_command", "args": {"CommandLine": cmd}},
        "workspacePaths": [str(REPO_ROOT)],
    }
    assert agy_pre_tool.evaluate_payload(payload) == {}


@pytest.mark.parametrize(
    ("tool_name", "path"),
    [
        ("read_file", ".env"),
        ("read_file", str(REPO_ROOT / ".env")),
        ("read_file", str(REPO_ROOT / ".env.local")),
        ("read_file", str(REPO_ROOT / "deploy" / "postgres" / ".env")),
        ("read_file", str(REPO_ROOT / "deploy" / "postgres" / "secrets" / "db.key")),
        ("view_file", "deploy/secrets/token.txt"),
        ("edit_file", str(REPO_ROOT / ".env.prod")),
        ("write_file", str(REPO_ROOT / "deploy" / "meta" / "secrets" / "cert.pem")),
    ],
)
def test_pre_tool_denies_sensitive_paths(tool_name: str, path: str) -> None:
    payload = {
        "toolCall": {"name": tool_name, "args": {"Path": path}},
        "workspacePaths": [str(REPO_ROOT)],
    }
    res = agy_pre_tool.evaluate_payload(payload)
    assert res["decision"] == "deny"
    assert res["reason"]


@pytest.mark.parametrize(
    "path",
    [
        str(REPO_ROOT / "deploy" / "postgres" / "env.example"),
        str(REPO_ROOT / "src" / "ebs" / "core" / "digest.py"),
        "/tmp/unrelated_dir/.env",
    ],
)
def test_pre_tool_allows_non_sensitive_paths(path: str) -> None:
    payload = {
        "toolCall": {"name": "read_file", "args": {"Path": path}},
        "workspacePaths": [str(REPO_ROOT)],
    }
    assert agy_pre_tool.evaluate_payload(payload) == {}


def test_stop_check_allows_on_non_normal_termination() -> None:
    res = agy_stop_check.evaluate_stop({"terminationReason": "USER_CANCELED"})
    assert res == {"decision": "allow"}


def test_stop_check_allows_after_retry_limit() -> None:
    res = agy_stop_check.evaluate_stop(
        {
            "terminationReason": "NO_TOOL_CALL",
            "continuationActive": True,
            "executionNum": 2,
        }
    )
    assert res == {"decision": "allow"}


def test_stop_check_allows_when_no_python_changes(tmp_path: Path) -> None:
    (tmp_path / "pyproject.toml").write_text("[project]\nname='x'\n", encoding="utf-8")
    git_res = MagicMock(returncode=0, stdout=" M README.md\n")
    with patch("scripts.agy_stop_check.subprocess.run", return_value=git_res) as run_mock:
        res = agy_stop_check.evaluate_stop({"cwd": str(tmp_path)})
    assert res == {"decision": "allow"}
    assert run_mock.call_count == 1


def test_stop_check_blocks_when_make_check_fails(tmp_path: Path) -> None:
    (tmp_path / "pyproject.toml").write_text("[project]\nname='x'\n", encoding="utf-8")
    git_res = MagicMock(returncode=0, stdout=" M src/ebs/foo.py\n")
    check_res = MagicMock(returncode=2, stdout="lint failed\n", stderr="")
    with patch("scripts.agy_stop_check.subprocess.run", side_effect=[git_res, check_res]):
        res = agy_stop_check.evaluate_stop(
            {"terminationReason": "NO_TOOL_CALL", "cwd": str(tmp_path)}
        )
    assert res["decision"] == "continue"
    assert "lint failed" in res["reason"]


def test_stop_check_allows_when_make_check_passes(tmp_path: Path) -> None:
    (tmp_path / "pyproject.toml").write_text("[project]\nname='x'\n", encoding="utf-8")
    git_res = MagicMock(returncode=0, stdout=" M tests/unit/test_x.py\n")
    check_res = MagicMock(returncode=0, stdout="ok\n", stderr="")
    with patch("scripts.agy_stop_check.subprocess.run", side_effect=[git_res, check_res]):
        res = agy_stop_check.evaluate_stop(
            {"terminationReason": "NO_TOOL_CALL", "cwd": str(tmp_path)}
        )
    assert res == {"decision": "allow"}


def test_format_hook_returns_empty_json_for_non_python(tmp_path: Path) -> None:
    payload = json.dumps(
        {
            "toolCall": {"name": "write_file", "args": {"Path": str(tmp_path / "README.md")}},
            "workspacePaths": [str(REPO_ROOT)],
        }
    )
    proc = subprocess.run(
        [str(REPO_ROOT / "scripts" / "agy-format.sh")],
        input=payload,
        cwd=AGENTS_DIR,
        capture_output=True,
        text=True,
        check=False,
    )
    assert proc.returncode == 0
    assert json.loads(proc.stdout) == {}


def test_agents_kit_files_and_hooks_manifest_valid() -> None:
    assert (REPO_ROOT / "AGENTS.md").is_file()
    hooks_path = AGENTS_DIR / "hooks.json"
    hooks_data = json.loads(hooks_path.read_text(encoding="utf-8"))

    assert "PreToolUse" in hooks_data["ebs-guardrails"]
    assert "PostToolUse" in hooks_data["ebs-format"]
    assert "Stop" in hooks_data["ebs-stop-check"]

    for script_name in ("agy_pre_tool.py", "agy-format.sh", "agy_stop_check.py"):
        script_path = REPO_ROOT / "scripts" / script_name
        assert script_path.is_file()
        assert os.access(script_path, os.X_OK)

    for rule_name in ("hashing-and-keys.md", "slurm-and-runner.md", "tests.md"):
        text = (AGENTS_DIR / "rules" / rule_name).read_text(encoding="utf-8")
        assert text.startswith("---\ntrigger: glob\nglobs: ")

    for agent_name in ("task-reviewer", "test-critic"):
        text = (AGENTS_DIR / "agents" / f"{agent_name}.md").read_text(encoding="utf-8")
        assert f"name: {agent_name}\n" in text
        assert "subagent: true\n" in text

    for skill_name in ("implement-task", "review-task"):
        text = (AGENTS_DIR / "skills" / skill_name / "SKILL.md").read_text(encoding="utf-8")
        assert f"name: {skill_name}\n" in text
        assert "disable-model-invocation: true\n" in text
