# tmux-telegram-control

Control tmux sessions on your own machine from Telegram: list sessions,
view pane output, watch output update, and send keystrokes or commands —
from your phone, without opening an SSH session.

> **Read the security model first.** This bot is remote shell access to
> the machine it runs on, gated by a single Telegram user ID. Anyone who
> can send messages as that user — or who obtains your bot token — can
> run arbitrary commands as the OS user running the bot. Run it only on
> machines and accounts where that trade-off is acceptable, and see
> [SECURITY.md](SECURITY.md).

## Features

- List, create, attach to, and kill tmux sessions from Telegram
- View the last N lines of pane output (`/o`, default 60 lines)
- Watch mode: one message auto-edited as output changes (`/watch`)
- Send text/commands to the attached session (`/s <text>`), plus
  Enter / Ctrl+C / Ctrl+D shortcuts
- Inline keyboards for session selection and quick actions
- Optional error-pattern highlighting and error notifications
- State persistence: attached session and watch mode survive bot restarts
- Single-user allowlist: messages and button callbacks from any other
  Telegram user ID are rejected

Not included: multi-user support, per-command allowlists, audit logging,
or end-to-end encryption beyond Telegram's own transport. Pane output
you request is sent to Telegram's servers, like any bot message.

## Requirements

- Linux or macOS with `tmux` installed (Windows: use WSL)
- Node.js 18 or newer
- A Telegram bot token from [@BotFather](https://t.me/botfather)
- Your numeric Telegram user ID (e.g. from
  [@userinfobot](https://t.me/userinfobot))

## Install

```bash
npm install -g tmux-telegram-control
tmux-telegram init     # prompts for bot token + your user ID
tmux-telegram start    # foreground; add -d for background daemon
```

Configuration is stored in `~/.tmux-telegram/config.json` (mode `600`).
It contains your bot token — treat it as a password.

Optional systemd service:

```bash
tmux-telegram install-service
sudo systemctl enable --now tmux-telegram
```

## Usage

| Command | Description |
|---|---|
| `/start`, `/help` | Show help |
| `/menu` | Quick actions for the attached session |
| `/ls` | List sessions (tap to attach) |
| `/new <name>` | Create a session (`A–Z a–z 0–9 _ -` only) |
| `/attach <name>` | Select a session and show its output |
| `/kill <name>` | Kill a session (no name: pick from a menu) |
| `/o` | Show current pane output |
| `/watch`, `/unwatch` | Start/stop auto-updating output |
| `/s <text>` | Send text + Enter to the attached session |
| `/e`, `/c`, `/d` | Enter, Ctrl+C, Ctrl+D |
| `/session` | Show the attached session |
| `/error_notify` | Toggle error notifications |

Send `/start` to your bot after starting it.

## Configuration

`~/.tmux-telegram/config.json`:

```json
{
  "telegram": {
    "botToken": "YOUR_BOT_TOKEN",
    "allowedUserId": 123456789,
    "chatId": null
  },
  "tmux": {
    "outputLines": 60,
    "watchInterval": 2000
  }
}
```

- `allowedUserId` must be a positive integer JSON number (a string is
  rejected at startup). Only this Telegram user can control the bot.
- `chatId` (recommended): when set to an integer chat ID (negative for
  group chats), messages and button callbacks from any other chat are
  silently dropped, so pane output cannot be pulled into a group.
  When `chatId` is `null`, the authorized user can invoke the bot in
  any chat it can see and output is posted there; the bot logs a
  startup warning in that case. Prefer your private chat ID.
- Unauthorized users and chats get no reply at all (silent drop), so
  the bot does not confirm its presence to strangers.

## Security model

- Authorization is a single numeric Telegram user ID, checked on both
  messages and inline-button callbacks, plus the configured `chatId`
  when set. Unauthorized attempts are dropped silently. There is no
  password, no second
  factor, and no per-command restriction: the authorized user gets a
  full shell in the attached tmux session, by design.
- The bot token is equivalent to control of the bot. Keep
  `~/.tmux-telegram/` private, never commit `config.json`, and rotate
  the token via @BotFather if it may have leaked.
- tmux is invoked with argument arrays (no shell string interpolation)
  for session operations; text sent with `/s` is typed into the pane
  exactly as if you typed it, including shell metacharacters.
- Local state (`~/.tmux-telegram/state.json`, mode `600`) stores session
  names, chat IDs, and message IDs so watch mode can resume. Logs may
  contain session names, commands you sent, and your user ID.
- Do not run the bot as root. Prefer a dedicated OS user whose tmux
  sessions contain only what you are willing to expose to Telegram.

See [SECURITY.md](SECURITY.md) for reporting and hardening notes.

## Optional: Grok pane summaries (experimental, not wired up yet)

`src/grok-summarize.js` contains an opt-in, disabled-by-default module
that can summarize pane output with xAI's Grok API. It is **not**
connected to any Telegram command in this version. Design, safeguards
(truncation, best-effort secret redaction, key from environment only),
and the planned allowlist-gated `/summary` command are documented in
[docs/grok-integration.md](docs/grok-integration.md). Do not enable it
on panes that print secrets; redaction is best-effort, not a guarantee.

## Development

```bash
npm test          # node --test (unit tests, mocked HTTP; no live calls)
node --check src/index.js
```

Contributions are welcome; see [CONTRIBUTING.md](CONTRIBUTING.md).
Please do not include real bot tokens, user IDs, or pane output with
secrets in issues or pull requests.

## License

MIT — see [LICENSE](LICENSE).
