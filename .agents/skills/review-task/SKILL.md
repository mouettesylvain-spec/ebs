---
name: review-task
description: Independent review of a task branch before a human merges it. Use when the user runs /review-task <ID>.
disable-model-invocation: true
---
Review the task `<ID>` requested by the user (for example `/review-task P0-01`) without modifying code.

1. Run `make check` and, if integration tests exist for the task, `make check-all`. Record results.
2. Invoke the `task-reviewer` subagent (`invoke_subagent`) with task ID `<ID>`.
3. If the task touches `src/ebs/{core,plan,sources,cas,gc,driver}`, also invoke the `test-critic` subagent.
4. Produce a merge recommendation: APPROVE, APPROVE WITH FOLLOW-UPS (list them as new task notes), or
   CHANGES REQUESTED (list blockers), with the evidence from steps 1–3.
