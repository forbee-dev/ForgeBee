# Review rules

Rules for code review on this repo. Claude reads this file when it reviews a change.

## What to report

- Report real bugs, security problems, and broken behavior first.
- Skip style nits that a linter or formatter already covers.
- Say what is wrong, where (`file:line`), and how to fix it.
- Style and naming findings are Low, at most five per review.

## Always check

- Tests and checks ran, and the output is in the PR description.
- Every new input from a user, network, or file is validated.
- No secrets, keys, or personal data in the diff.
- No change to guard files (`.claude/`, `scripts/check.sh`, CODEOWNERS) unless the PR says why.

## Failure that cost us

<One line: the worst past failure on this repo, and what check would have caught it. The owner fills this in.>

## When X changes, check Y

- When `<X>` changes, check `<Y>`.
- When `<X>` changes, check `<Y>`.
