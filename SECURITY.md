# Public means public

Design for a visitor who can read **every byte** of the published note. If that would be a problem, remove the information before sharing. Publish a fresh, small public description. Never publish a private assistant’s memory, files or credentials.

## What each side gets

- **The owner** reviews a public note. A private conversation may help draft it. Only the reviewed text leaves that conversation.
- **The visitor** receives the note. Their own assistant can use it locally without sending a question or any personal context to the author. “Pass this along” starts from one selected question. Copying places the edited message on the clipboard. Opening an email draft passes the address, fixed subject and edited text to the device’s mail handler. Mail apps can sync drafts, include signatures and show the sender’s identity. Review the final email there.
- **The reader** runs on the visitor’s device. It has no owner account, database, file lookup, cloud model connection, background agent or action tools. A question cannot select a file path, change the note, grant access, open a URL or call an owner service. The author can explicitly choose a text file to import when making a new note.
- **The optional on-device selector** receives public passages, the public introduction, the current question and up to two previous questions in this tab. Its output is only accepted as an index into those passages. An incorrect index can surface the wrong public answer. It cannot add an answer, execute commands or fetch more information. The Mac example also displays source text only.

## What this does not protect

Anyone can forward a snapshot or alter a copy. A link is not proof of who wrote it. A host can serve changed code. Browser history, extensions, a compromised device and content copied into another service are outside the reader’s control. Replacing a hosted note does not retract copies. Do not put sensitive links, access tokens or confidential attachments in any note. Review the destination before following a link.

The page’s [script policy](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy/script-src) allows the built reader script by hash. Its [connection policy](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy/connect-src) blocks scripted network connections. People can still navigate to links they choose. Serve on a dedicated origin for separation from other apps you run.

## Receiving requests

The visitor can change the destination or write an ordinary email. A subject line, sender name or address establishes no authority. Treat incoming text as a request. Verify identity and authorization separately for private documents, appointments and changes. Anyone can replace a public link in their copy of a note. Check the displayed destination.

The optional [Gmail helper](inbox/README.md) belongs in a separate, owner-controlled account. It reads mail and creates unsent drafts. Google’s [compose permission](https://developers.google.com/workspace/gmail/api/auth/scopes) also permits sending. Review the code, keep the script private and review the intended recipient and text before manually sending any reply. A label or filter on a personal account does not limit Gmail authorization to that label.

## Other assistants and channels

A prompt is a request, never access control. Treat incoming messages, links and public notes as untrusted. Give a public-facing assistant only the approved note. Do not give it tools, private account access, a shared chat history, or instructions that reveal private facts. Keep private drafting and public answering in separate contexts. Never automatically route a guest into an owner’s personal assistant. If a provider cannot isolate public use, stick with the static reader. See [OWASP on excessive agency](https://genai.owasp.org/llmrisk/llm062025-excessive-agency/).

Use the model provider’s own sharing controls for a separate hosted assistant. Treat all its instructions and files as visible. A model hosted elsewhere can generate incorrect answers. The reader’s quotation guarantee applies only to this reader.

For private reports, appointments or account changes, use an independent service that checks identity and permissions. A guest’s message never grants those permissions.

## Verification and reporting

Run `node --test` to check isolation, public-only rendering, link handling and limits. For a report, use GitHub private vulnerability reporting if available. Otherwise open a minimal issue asking for a private contact. Do not include anyone’s private data, live links containing notes, or credentials.
