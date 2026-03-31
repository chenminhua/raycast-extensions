# Raycast Extensions

This repository contains custom [Raycast](https://raycast.com/) extensions I've built.

## Extensions

### Codex Status (`codex-status`)
A menu bar extension that displays your current Codex usage limits from local session data. It automatically updates every minute to keep you informed of your status.

### Mail Watcher (`mail-watcher`)
A menu bar extension that displays the unread email count for configured Apple Mail.app mailboxes. It updates every 30 seconds and allows you to configure:
- Specific mail accounts and mailboxes to watch (supports multiple mailboxes via comma separation).
- Filtering to count only unread messages where specific addresses are included in the CC recipients.

## Installation or Development

To install, develop or test these extensions locally:

1. Navigate to the extension's directory (e.g., `cd mail-watcher`)
2. Install dependencies with `npm install`
3. Start the development server with `npm run dev`

## License

MIT
