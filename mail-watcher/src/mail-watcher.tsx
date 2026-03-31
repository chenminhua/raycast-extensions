import { useCallback, useEffect, useState } from "react";
import { getPreferenceValues, Icon, MenuBarExtra } from "@raycast/api";
import { runAppleScript } from "@raycast/utils";

type Preferences = {
  mailAccount: string;
  mailbox: string;
  ccRecipientFilter: string;
};

const preferences = getPreferenceValues<Preferences>();

const parsePreferenceList = (value: string) =>
  value
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);

const escapeAppleScriptString = (value: string) => value.replace(/\\/g, "\\\\").replace(/"/g, '\\"');

const buildAppleScript = (account: string, mailboxes: string[]) => `
tell application "Mail"
  set theAccount to account "${escapeAppleScriptString(account)}"
  set outputList to {}
  repeat with mailboxName in {${mailboxes.map((mailbox) => `"${escapeAppleScriptString(mailbox)}"`).join(", ")}}
    set theMailbox to mailbox (mailboxName as text) of theAccount
    set unreadMessages to messages of theMailbox whose read status is false
    repeat with aMessage in unreadMessages
      set ccList to name of cc recipients of aMessage
      if ccList is not missing value then
        set outputList to outputList & ccList
      end if
    end repeat
  end repeat
  set AppleScript's text item delimiters to "|||"
  return outputList as text
end tell
`;

const parseUnreadCount = (raw: string, ccRecipientFilters: string[]) => {
  if (!raw) return 0;
  const ccList = raw.split("|||");
  const myMails = ccList.filter((cc) => ccRecipientFilters.some((filter) => cc.includes(filter)));
  return myMails.length;
};

type UnreadState = { count: number | null; isLoading: boolean; error: string | null };

const useMailWatcherUnread = () => {
  const [state, setState] = useState<UnreadState>({ count: null, isLoading: true, error: null });

  const refresh = useCallback(async () => {
    try {
      const mailboxes = parsePreferenceList(preferences.mailbox);
      const ccRecipientFilters = parsePreferenceList(preferences.ccRecipientFilter);

      if (mailboxes.length === 0) {
        throw new Error("Mailbox preference is empty");
      }

      if (ccRecipientFilters.length === 0) {
        throw new Error("CC Recipient Filter preference is empty");
      }

      const result = await runAppleScript(buildAppleScript(preferences.mailAccount, mailboxes));
      const count = parseUnreadCount(result, ccRecipientFilters);
      if (count === null) {
        throw new Error("Unexpected Mail response");
      }
      setState({ count, isLoading: false, error: null });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unknown error";
      setState({ count: null, isLoading: false, error: message });
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  return { ...state, refresh };
};

export default function Command() {
  const { count, isLoading, error, refresh } = useMailWatcherUnread();
  const title = count === null ? "?" : String(count);

  return (
    <MenuBarExtra icon={Icon.Envelope} title={title} isLoading={isLoading}>
      <MenuBarExtra.Item title={`${preferences.mailAccount} › ${preferences.mailbox}`} />
      <MenuBarExtra.Item title={`CC Filter: ${preferences.ccRecipientFilter}`} />
      {error ? <MenuBarExtra.Item title={`Error: ${error}`} /> : null}
      <MenuBarExtra.Separator />
      <MenuBarExtra.Item title="Refresh" onAction={() => void refresh()} />
    </MenuBarExtra>
  );
}
