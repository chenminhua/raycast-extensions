# Mail Watcher

Display unread counts for configured Mail.app mailboxes in Raycast menubar.

## Why I need this

I don’t have a habit of checking email constantly. I usually review it only two or three times a day. However, as a developer, I frequently receive PR review requests, comments, and issue mentions. I don’t want to notice these too late, but I also don’t want to be interrupted by notifications every time an email arrives, as that breaks my focus.

This extension displays the number of mails that mention me in specific mailbox directly in the menu bar. When I see that the count is greater than zero and I’m not in the middle of focused work, I can proactively check and respond in a timely manner.

## Notes
- On first run, macOS will ask for permission for Raycast to control Mail.
- Configure `Mail Account`, `Mailbox`, and `CC Recipient Filter` in the command preferences.
- `Mailbox` and `CC Recipient Filter` support comma-separated values, for example `github,notifications` or `Stan Chen,stan@company.com`.
- The menubar title shows the unread count for the configured mailbox selection and refreshes every 30 seconds.
