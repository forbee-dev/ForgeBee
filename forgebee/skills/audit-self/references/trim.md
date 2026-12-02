# Trim Mode

Make one file smaller and lose no directive. The user approves the trimmed version before the file changes.

## Target

`<path>` is required: one file. With no path, stop and ask for one.

## Step 1: Record the start

- Run `wc -c <path>`. Record the bytes for each `##` section, so the report shows where the size is.
- Copy the original to the session scratch directory. Trim restores the file from this copy.

## Step 2: Number every directive

A directive is one of these:

- An imperative sentence ("Run …", "Do not …", "Stop when …").
- Each item under a `## Never` heading.
- Each table row that states a rule.

Write a ledger: `D<n> | line | directive text`. Add the approved `CUT` verdicts from a bitter-lesson proposal or from the user, by `D<n>`. A preference, a move guard, a safety gate, a tool contract, and an output-format contract are never `CUT` in this mode, even on request; report the request as declined.

## Step 3: Propose the trimmed text

Use three moves, safest first:

| Move | What it does | Keeps |
|------|--------------|-------|
| `MOVE` | Rarely used detail goes to an on-demand file; a one-line pointer stays | The detail, word for word, in the new file |
| `TIGHTEN` | A long rule becomes one sentence with the same directive | Every path, command, flag, identifier, and name |
| `MERGE` | Two rules that overlap become one rule | Each distinct directive from both |

Rank the candidates by bytes saved. Show each with its exact old and new text.

## Step 4: Map before approval

Map each `D<n>` to a line in the proposed text, or to an approved `CUT`. A `MOVE` maps to the line in the on-demand file. An unmapped directive blocks the proposal: fix the proposal, or drop that move.

Show the user the trimmed version and the map. Write nothing to the audited file until the user approves the trimmed version.

## Step 5: Edit, map again, abort on loss

After approval, write the file. Then map each `D<n>` to the file on disk again. One unmapped directive → abort: restore the file from the Step 1 copy, delete any on-demand file this run wrote, and report the unmapped `D<n>` with its text.

## Report

```markdown
<path>: <before> → <after> bytes (−N %), ~N tokens saved
| D<n> | Original line | New line or CUT (approved by) |
Declined: <candidates the gate stopped, with the reason>
```
