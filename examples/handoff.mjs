// SPDX-License-Identifier: AGPL-3.0-only
// A rehearsal with two roles. Plain text in, an exact public answer or null out.
// No network, model, account credentials or message sending.
import { readFileSync } from 'node:fs'
import { parseNote, findSection } from '../src/note.mjs'

const host = parseNote(readFileSync(new URL('./party.md', import.meta.url), 'utf8'))
const askHost = question => findSection(host, question)?.answer ?? null

// The guest has reviewed this wording. Their reasons for asking stay with them.
const question = process.argv[2] || 'Can I come empty-handed?'
console.log('Guest’s assistant\n' + question)
console.log('\nHost’s public answer\n' + (askHost(question) ?? 'The note doesn’t say. Please ask the host.'))
