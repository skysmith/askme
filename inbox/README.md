# A separate inbox for Askme

The public page can hand off to any email address. This optional helper prepares **reply drafts** in Gmail. It runs in that account on Google Apps Script. Nothing on the public site connects to Gmail. No model, API key or new messaging protocol is involved.

## Connect your own mailbox

1. Prefer a **dedicated Gmail account**. Use its primary address for the public note. For a limited pilot you can also use the account’s [Gmail address with a plus tag](https://support.google.com/mail/answer/22370?hl=en). Add exactly `+askme` before `@gmail.com`. This routes mail to the same mailbox. Anyone can infer the main address and the script permissions apply to the whole account. Use a separate account if that’s a concern.
2. Create a private [Apps Script project](https://script.google.com/home). Paste [Code.gs](Code.gs) into the editor. Under **Project Settings**, show the manifest, replace its contents with [appsscript.json](appsscript.json) and save. The manifest enables the [advanced Gmail service](https://developers.google.com/apps-script/advanced/gmail). If using a standard Cloud project, enable the Gmail API there too. No web deployment is needed.
3. In **Project Settings → Script properties**, add `ASKME_INBOX` with the exact address from step 1, including the tag if used. For answers, set `ASKME_NOTE` to a short approved public note with `##` questions. Use actual line breaks. Leave it empty to prepare acknowledgment drafts using only message headers. Never paste secrets, private messages or client documents.
4. Review the code and the account shown by Google. Run **testDraft** once if you want to verify draft access. It creates one unaddressed fictional sample in Drafts without reading requests. The script requests [Gmail read and compose permissions](https://developers.google.com/workspace/gmail/api/auth/scopes). Google includes sending in compose. This code only creates drafts and has no send function. Keep script editing access private.
5. Run **startHere** to set the start time. Run **checkInbox** after a new direct request arrives. Look in Gmail Drafts, check the recipient and wording, then run again and verify no duplicate. Nothing is sent. Requests received before the start time are left alone.
6. For ongoing drafts, add one [time-driven trigger](https://developers.google.com/apps-script/guides/triggers/installable) for **checkInbox**, for example every 15 minutes. Remove that trigger to stop. Ordinary incoming mail will continue to work. Remove the script’s account access when retiring it.

## What the helper does

- Gmail search is restricted to the configured destination. The helper checks the actual To header before reading a body. In tagged mode, a message to the primary address or a mixed thread is skipped even if Gmail matched it in search.

- It checks the configured primary account before reading mail. Only recent direct requests in the inbox since setup qualify. It considers up to seven days, 50 new candidates and 20 drafts per run. It stores message IDs and timestamps for duplicate suppression and prunes old entries. It never marks mail read or changes labels.
- A line matching a question in the approved note gets that exact public passage. Matching ignores case, spacing and final punctuation. A mixed request can get several approved answers. Unmatched parts receive a short acknowledgment that they need a personal reply. Review every draft. The helper cannot decide what to promise, confirm a record exists or release a file.
- It uses plain text only. It does not open links, fetch attachments, quote the conversation, take instructions from a sender or send mail to an AI service. HTML-only mail will get a generic acknowledgment if otherwise eligible.
- It skips common automated mail, ambiguous headers, groups, changed reply addresses, older messages in a thread, and threads with a draft. Skipped messages remain for manual review. Spam filters and sender checks are imperfect. A new message in a thread with an unfinished draft needs manual attention.
- It reserves the message ID before [creating a draft](https://developers.google.com/workspace/gmail/api/guides/drafts). If Gmail returns an ambiguous error, inspect that thread manually. Deleting a draft will not recreate it. A timer can fail or be delayed, so use a direct channel for urgent questions.

## Test without a mailbox

Run `node --test test/inbox.test.mjs` from the repository root. The tests run the same script against a simulated Gmail account and fictional messages. They make no external requests. A successful simulation cannot establish that a real mailbox has authorized the script or received mail.
