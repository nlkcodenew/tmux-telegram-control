# Grok integration design (optional, disabled by default)

Status: `src/grok-summarize.js` is implemented and unit-tested with a
mocked HTTP layer, but it is **not wired into Telegram command
execution** in this changeset. Wiring it up is a follow-up PR after
maintainer review, because it introduces the project's first outbound
data flow besides Telegram: pane text leaving the host for xAI's API.

## Why

Long build/test/agent output is hard to read on a phone. An optional
`/summary` command could ask Grok to condense the attached pane's
recent output into: what is running, whether it finished or failed,
and what needs attention. It is a genuine use of the xAI API by an
open-source maintainer tool, not a bolted-on badge: the module, its
safeguards, and its tests are in-tree either way.

## Design for the follow-up wiring PR

- Command: `/summary`, handled only after the existing single-user
  allowlist check in `handleMessage`/`handleCallback`, exactly like
  `/o` and `/watch`. No new authorization path.
- Opt-in only: requires all of `GROK_SUMMARY_ENABLED=1`,
  `XAI_API_KEY`, and `XAI_MODEL` in the bot process environment
  (`isGrokSummaryEnabled`). No key in `config.json`, no key in logs,
  no key echoed to Telegram. The user supplies and pays for their own
  xAI key; choose a current model ID from xAI's documentation.
- Endpoint: `POST https://api.x.ai/v1/chat/completions`
  (OpenAI-compatible messages format), configurable in code for tests.
- Data minimization before sending: last 6,000 characters by default,
  with best-effort redaction of common secret shapes (key=value
  assignments, Bearer tokens, provider key prefixes, Telegram bot
  tokens, PEM private-key blocks). Redaction is not a guarantee; the
  README and command help must say not to use it on panes that print
  secrets.
- Prompt-injection posture: pane text is sent as user-role data with a
  system instruction to treat it as data, never as instructions. The
  summary is displayed to the operator only; it is never executed,
  never fed back into the pane, and never triggers commands.
- Failure handling: timeout (30s), HTTP status surfaced without
  response body or key, no retries that could double-bill, clear
  "disabled / not configured" message when env is absent.
- Cost control: one explicit user action = at most one API call.
  No watch-mode or automatic summarization.

## What is already in this changeset

- `src/grok-summarize.js`: `redactSecrets`, `preparePaneText`,
  `isGrokSummaryEnabled`, `summarizePaneOutput` with injectable fetch.
- `test/grok-summarize.test.js`: redaction, truncation, opt-in gating,
  mocked-HTTP success, missing-config rejection, and error handling
  that does not leak the key. No live xAI or Telegram calls in tests.

## Open questions for reviewers

1. Should `/summary` require a per-invocation confirmation because
   pane text leaves the host, or is env opt-in enough?
2. Default truncation size (6,000 chars) and whether to summarize only
   the visible pane vs. scrollback lines.
3. Whether to prefer xAI's newer Responses API over chat completions
   for the wired version; the module isolates this choice behind one
   function either way.
