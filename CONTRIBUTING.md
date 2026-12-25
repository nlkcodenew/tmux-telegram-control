# Contributing

Thanks for helping improve tmux-telegram-control.

## Ground rules

- This bot is remote shell access. Changes that widen who can run
  commands, weaken the user-ID allowlist, log secrets, or send pane
  output anywhere new need explicit discussion in an issue first.
- Never include real bot tokens, Telegram user/chat IDs, API keys, or
  pane output containing secrets in issues, PRs, tests, or fixtures.
- Keep dependencies minimal. New runtime dependencies need a clear
  justification in the PR description.

## Development setup

Requirements: Node.js 18+, tmux (for manual testing).

```bash
git clone https://github.com/nlkcodenew/tmux-telegram-control.git
cd tmux-telegram-control
npm install --ignore-scripts
npm test
```

Unit tests use Node's built-in test runner and mocked HTTP. Tests must
not make live Telegram, xAI, or other network calls, and must not
require real credentials.

Syntax-check entry points before submitting:

```bash
node --check src/index.js
node --check bin/tmux-telegram.js
```

## Pull requests

- One logical change per PR; describe behavior changes and security
  impact explicitly.
- Add or update tests for logic changes, especially anything touching
  authorization, command execution, config/secret handling, or output
  redaction.
- Update README/docs when commands, config, or security properties
  change. Do not document features that are not implemented.
- Manual test notes are welcome (OS, Node version, tmux version), with
  tokens and IDs redacted.

## Issues

Use the issue templates. For security problems, follow
[SECURITY.md](SECURITY.md) instead of opening a public issue.
