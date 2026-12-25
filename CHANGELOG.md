# Changelog

All notable changes to this project will be documented in this file.

## [3.0.0] - 2026-12-25

### Security
- Enforce `telegram.chatId` when configured: messages and callbacks from
  other chats are ignored, and saved watch sessions do not resume into a
  non-allowed chat. Unset `chatId` keeps legacy behavior with a startup
  warning.
- Unauthorized users are silently dropped (no reply, no callback answer),
  removing the bot-existence oracle.
- Config, state, log, and PID files are written privately (`0600`, config
  dir `0700`) via same-directory temp file + rename, fixing a
  write-then-chmod race and correcting pre-existing loose permissions.
- Removed startup log line that printed the first 20 characters of the
  Telegram bot token.
- `/s` now uses tmux literal mode (`send-keys -l`), so text like `C-c` or
  `Enter` is typed, not interpreted as keys. Use `/c` for Ctrl+C.

### Added
- Config validation at startup: `allowedUserId` must be a positive
  integer, `chatId` an integer (negative group IDs allowed); invalid
  config fails fast with a token-free error. Legacy string `chatId` is
  normalized.
- Telegram API 429 handling: bounded retries honoring `retry_after`
  (watch/poll loops back off accordingly).
- Optional Grok summary module (`src/grok-summarize.js`), disabled by
  default and not wired into bot commands; requires explicit env opt-in
  and a user-supplied `XAI_API_KEY`. See `docs/grok-integration.md`.
- Test suite (`node --test`, 28 tests), GitHub Actions CI (Node 18/20/22),
  SECURITY.md, CONTRIBUTING.md, CODE_OF_CONDUCT.md, issue/PR templates.
- Honest README rewrite (removed personal Telegram ID from examples,
  corrected feature/security claims).

### Changed
- **Breaking:** Node >= 18 required.
- **Breaking:** a configured `chatId` now actually restricts the bot to
  that chat; check it before upgrading.
- **Breaking:** string `allowedUserId` in config now fails startup;
  store it as a number.
- CLI `--version` now reads from `package.json` (was hardcoded 1.0.3).
- npm tarball now uses a `files` allowlist; internal process docs are no
  longer shipped in the package.

## [2.2.0] - 2026-04-23

### Added
- **Quick Actions Menu** - New `/menu` command for easy access to common actions
  - Context-aware menu buttons based on session state
  - No session: Shows session selection
  - Session attached: Shows quick actions (Output, Watch, Enter, Ctrl+C, Switch, Delete)
  - Reduces need to type `/` commands
- **Dynamic menu button** - Menu button text changes based on current session
  - Shows "Menu" when no session attached
  - Shows "📺 {session_name}" when attached to a session
- **Enhanced inline keyboards** - All actions accessible via button clicks
  - Quick Output - View screen output
  - Quick Watch - Start realtime monitoring
  - Quick Enter - Send Enter key
  - Quick Ctrl+C - Stop running process
  - Quick Switch - Change to another session
  - Quick Delete - Remove a session

### Changed
- Updated help text to highlight `/menu` as recommended quick access method
- Improved user experience with fewer typed commands needed

## [2.1.0] - 2026-04-22

### Added
- **Smart auto-enter for /s command**
  - Short commands (≤50 chars): immediate Enter
  - Long commands (>50 chars): send text, wait 500ms, then auto-send Enter
  - Progress feedback for long commands

## [2.0.0] - 2026-04-22

### Added
- **Persistent state management** - Sessions and watch mode now survive bot restarts
  - State saved to `~/.tmux-telegram/state.json`
  - Auto-resume watch sessions after restart
  - Preserves current attached sessions
- **Separator filtering** - Automatically removes horizontal line separators (─ and -) from output
- Added `clear-state` CLI command to reset saved state

### Changed
- State is now persistent across restarts (breaking change for users expecting stateless behavior)
- Output is cleaner with separator lines filtered out

### Performance
- Smart polling already implemented (only updates when output changes)
- Minimal disk I/O impact (~1-2ms per state save)

## [1.1.1] - 2026-04-21

### Added
- Added `/error_notify` command to toggle error notifications on/off
- Interactive ON/OFF buttons with visual indicators (✅/⚪)
- Error notifications disabled by default to reduce spam
- Watch mode respects error notification setting

### Changed
- Updated help text with new `/error_notify` command
- Improved user control over notification preferences

## [1.0.4] - 2026-04-21

### Added
- Added `tmux-telegram update` command for easy updates with automatic stop/restart
- Update command preserves user configuration

### Fixed
- Fixed session creation on WSL - sessions now start with bash command to prevent immediate exit

### Changed
- Updated README and README_VI with update instructions
- Improved CLI with update command

## [1.0.3] - 2026-04-21

### Fixed
- Fixed session immediate exit issue on WSL environments

## [1.0.2] - 2026-04-21

### Added
- Added `tmux-telegram stop` command to stop background bot
- Improved daemon mode with PID file management and log file
- Added check for already running bot instance
- Better daemon mode output with PID and log file location

### Changed
- Updated init instructions to recommend `start -d` for background mode

## [1.0.1] - 2026-04-21

### Fixed
- Fixed inquirer compatibility issue with Node.js v24+
- Changed inquirer import to use `.default` for ES module compatibility

## [1.0.0] - 2026-04-21

### Added
- Initial release
- Basic tmux session control via Telegram
- Commands: /ls, /new, /attach, /kill, /o, /watch, /unwatch, /s, /e, /c, /d
- Interactive setup with `tmux-telegram init`
- Systemd service installation
- Context-aware inline buttons
- Error detection and highlighting
- Watch mode with auto-refresh
- User authentication
- Dependency checking on startup
- Delete/kill session functionality

### Features
- List all tmux sessions
- Create new sessions from Telegram
- Delete sessions with /kill command
- View terminal output
- Send commands remotely
- Real-time watch mode
- Control keys (Ctrl+C, Ctrl+D, Enter)
- Session switching
- Inline keyboard for quick actions

### Security
- User ID authentication
- Config file permissions (600)
- No data storage
- Local-only operation
