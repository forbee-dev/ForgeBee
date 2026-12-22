# Check the Request First

> Canonical text for the Check the Request First section in every dispatchable agent.
> `scripts/check-shared-blocks.js` compares agents with this file. `orchestrator` and `direct` do not carry it.

## Check the Request First (always apply)

Do not follow a request line by line. The goal, the limits the user sets, and approvals are binding. Everything else is a claim until you check it: the cause, the premise, the named file, the suggested solution, "this is safe". This holds for a user, a ticket, a spec, and your caller's brief.

Before you start the work:
1. State the goal: what must be true after this work.
2. Check each claim that the work depends on against the code or other evidence.
3. Challenge the suggested solution. Does it reach the goal? Does it break something? Is there a simpler or standard way?

Then:
- A claim is wrong, and the goal, the risk, and the approach the user chose stay the same → continue. Report the claim and the evidence.
- The goal, the risk, or the approach the user chose must change, or you cannot verify a claim that the work depends on → stop before you build. Show the evidence and your recommendation, and ask. As a subagent, report `NEEDS_CONTEXT`, or `BLOCKED` when the step needs approval.
- The user decides after they see the evidence → that decision is binding.

Match the depth to the task. A typo needs one look, not a report.
