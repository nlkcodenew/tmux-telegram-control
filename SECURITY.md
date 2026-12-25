# Security Policy

## What this software is

tmux-telegram-control gives one authorized Telegram user remote
keystroke access to tmux sessions on the host. That is remote shell
access by design. The security boundary is:

1. Your Telegram account (the configured `allowedUserId`), optionally
   restricted to one configured `chatId`, and
2. Your bot token, stored in `~/.tmux-telegram/config.json`.

Compromise of either is compromise of every tmux session the bot's OS
user can reach, with that user's privileges. There is no per-command
allowlist, no second factor, and no audit log in this version.

## Hardening checklist

- Run the bot as a dedicated, unprivileged OS user — never root.
- Set `telegram.chatId` to your private chat ID. When set, messages
  and callbacks from other chats are silently dropped. When unset,
  the authorized user can invoke the bot in any chat it can see and
  pane output is posted there (the bot warns about this at startup).
- Unauthorized users/chats receive no reply (silent drop), so the bot
  is not an existence oracle.
- `~/.tmux-telegram/` is created mode `700` and `config.json` /
  `state.json` are written mode `600` atomically. Keep them that way.
  Never commit the config or paste the token into issues, logs, or chat.
- Rotate the bot token via @BotFather immediately if it may have
  leaked, and review which sessions were attached afterwards.
- Assume anything printed in a pane you view or watch is visible to
  Telegram's servers and to anyone with access to that chat.
- Keep Node.js and dependencies updated; this project has few
  dependencies on purpose.
- The optional Grok summary module is disabled by default and not wired
  to a command. If you enable future versions of it, pane text leaves
  your machine for xAI's API after truncation and best-effort secret
  redaction. Do not use it on panes that print secrets.

## Supported versions

Only the latest release on the default branch receives security fixes.
This is a small volunteer-maintained project; fix timelines are
best-effort.

## Reporting a vulnerability

Please do not open a public issue for a security problem. Use GitHub's
private vulnerability reporting for this repository if available
(Security tab → Report a vulnerability), or contact the maintainer via
their GitHub profile. Include: affected version/commit, impact, and
reproduction steps that do not require sharing a real bot token.
You should receive an acknowledgement within a week; please allow a
reasonable disclosure window before publishing details.
