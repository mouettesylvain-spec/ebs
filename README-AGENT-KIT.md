# EBS agent kit

Drop the contents of this folder at the root of the new `ebs` repository (empty repo is fine) and commit
it before the first task. It turns the architecture plan into work **Antigravity** or **Claude Code**
agents can execute one task at a time, test-first.

## Antigravity layout

```text
AGENTS.md                     always-loaded project memory (commands, workflow, conventions, invariants)
.agents/hooks.json            PreToolUse deny guardrails, PostToolUse auto-format, Stop check (`make check`)
.agents/rules/*.md            glob-scoped rules, loaded only when touching matching files (`trigger: glob`)
.agents/agents/               task-reviewer (diff vs task spec), test-critic (mutation-style test gaps)
.agents/skills/               /implement-task <ID>, /review-task <ID>
scripts/agy_pre_tool.py       PreToolUse guardrail script (git/SLURM/secrets deny rules)
scripts/agy-format.sh         PostToolUse ruff format/fix hook
scripts/agy_stop_check.py     Stop hook enforcing `make check` on uncommitted Python changes
```

## Claude Code layout

```text
CLAUDE.md                     always-loaded project memory (commands, workflow, conventions, invariants) — 69 lines
.claude/settings.json         permission allowlist/denylist + hooks (auto-format on edit, tests must pass on stop)
.claude/rules/*.md            path-scoped rules, loaded only when an agent touches matching files
.claude/agents/               task-reviewer (diff vs task spec), test-critic (mutation-style test gaps)
.claude/skills/               /implement-task <ID>, /review-task <ID>
scripts/claude-*.sh           the hook scripts
```

## Shared plan & contracts

```text
docs/architecture.md          the full architecture plan
docs/design/                  contracts agents build against: overview, interfaces, invariants, data model, testing
docs/tasks/                   task files (phases 0–4), index with dependency waves
```

## How to run it

1. **Bootstrap.** Start an agent session in the repo (`agy` in Antigravity CLI, or Antigravity IDE / 2.0,
   or `claude` in Claude Code), then run `/implement-task P0-01`. Review and merge. From here on
   `make check` exists and the `Stop` hook enforces it.
2. **Parallel waves.** `docs/tasks/README.md` groups tasks into waves whose members touch disjoint packages.
   Run one session per task, each in its own git worktree:
   - Antigravity: create a worktree (`git worktree add ../ebs-task-P0-02 -b task/P0-02-<slug>`) and open `agy`
     there, or invoke subagents with `Workspace: "branch"` / `"share"`, then run `/implement-task P0-02`.
   - Claude Code: `claude --worktree task/P0-02`, `/implement-task P0-02`.
   Start a task only when everything in its "Depends on" line is merged.
3. **Review.** When a task is in `review`, start a fresh session and run `/review-task <ID>`, then do your own
   human review of the MR. You set `done` after merging.
4. **Between tasks** start a new session (`/new` in Antigravity, `/clear` in Claude Code). One task per context
   keeps agents accurate.
5. **Open decisions D1–D7** (`docs/tasks/README.md`) have defaults so work isn't blocked; confirm each before the
   task listed next to it.

## Why it is shaped this way

- `AGENTS.md` / `CLAUDE.md` stay short and generic; detail lives in files loaded on demand (design docs,
  path/glob-scoped rules, skills), so always-on instructions stay focused and within context budgets.
- Every task has numbered requirements, and every requirement maps to a named test. The `task-reviewer` subagent
  checks that mapping in a fresh context, and `test-critic` hunts for tests that would miss a bug in the parts
  where a bug means a wrong cache hit.
- Deterministic guardrails (hooks, deny rules, `import-linter` layering, the no-`shell=True` scan,
  golden action keys) cover what must never be left to judgment.
  In Antigravity, the repository's `.claude/settings.json` `deny` rules are enforced by `.agents/hooks.json`
  (`PreToolUse` -> `scripts/agy_pre_tool.py`), while command allowlists are managed in Antigravity's own
  `/permissions` or sandbox settings.
- Interfaces are fixed up front in `docs/design/interfaces.md` so parallel agents can build against each other's
  contracts using the shared fakes (in-memory metadata store, FakeSlurm, fake Questa tools, tmp CAS).
