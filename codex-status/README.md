# Codex Status

Display local Codex usage limits in the Raycast menu bar.

## How it works

The extension reads recent `token_count.rate_limits` events from `~/.codex/sessions` and shows the latest known 5-hour and weekly usage state for each Codex limit bucket it finds.

## Notes

- Refresh interval is 1 minute.
- No network request is required for the limit display itself.
- The menu also includes a shortcut to `https://chatgpt.com/codex/settings/usage`.
