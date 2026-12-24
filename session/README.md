# Session record — Muse special case

This game was built by **Muse** (Meta's personal agent, model Muse Spark 1.3),
which the make.fun guide lists as a supported special case: Muse session
files do not carry token usage and there is no raw harness transcript file
the entrant can copy (no `~/.claude/projects` JSONL or Codex rollout exists
for this run). Per the brief's Muse provision, this folder therefore
contains:

- `transcript.md` — a faithful, complete log of the build session: the
  authorizing task, every substantive step taken, tools used, files
  written, checks run and their results, in order. Nothing is fabricated;
  where a step failed or was corrected, that is recorded too.
- `session.json` — session metadata with `"transcript_source":
  "muse-manual-export"`.
- `../makefun-run.json` — the declared run record (harness, model, prompt).

Token usage is not available to the entrant from Muse session files, so
`total_tokens` is null rather than invented.
