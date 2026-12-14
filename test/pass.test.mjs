// SPDX-License-Identifier: AGPL-3.0-only
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parseNote, writeNote, inboxAddress, mailSubject, draftLink, publicURL, pack, unpack } from '../src/note.mjs'

const contact = 'ask+art@studio.example.org'
const page = '# River walk\n\nAll welcome.\n\n## Is it free?\n\nYes.\n\n[Pass this along](mailto:' + contact + ')\n'

test('a single final Markdown link opts in, stays out of quoted answers and survives sharing', async () => {
  const note = parseNote(await unpack(await pack(page)))
  assert.equal(note.inbox, contact)
  assert.equal(note.sections[0].answer, 'Yes.')
  assert.equal(writeNote(note), page)
  assert.equal(parseNote('Call the [studio](mailto:hello@studio.example.org)').inbox, '')
  assert.equal(parseNote('A short note.\n\n[Pass this along](mailto:' + contact + ')').inbox, contact)
  assert.throws(() => parseNote(page + '\n[Pass this along](mailto:two@studio.example.org)'))
  assert.throws(() => parseNote('[Pass this along](mailto:one@studio.example.org)'))
})

test('only a single unambiguous mailbox can be the destination', () => {
  for (const address of ['two', 'a@b', '@x.org', 'a@-host.net', 'a@b..com', 'a..b@x.org',
    'a@x.org?cc=b@x.org', 'a@x.org,b@x.org', 'a@x.org#hi', 'A <a@x.org>',
    'a@x.org\n', 'a%0D%0A@x.org', 'a@x.org\u202e', 'a@x.org&body=abc', 'a@x.org;z@x.org']) {
    assert.equal(inboxAddress(address), '')
    assert.equal(publicURL('mailto:' + address), null)
    assert.equal(draftLink(address, 'Hi'), '')
    assert.throws(() => writeNote({...parseNote(page),inbox:address}))
  }
  assert.throws(() => parseNote(page.replace(contact,'one@x.org?bcc=two@x.org')))
})

test('an email draft contains only the selected edited message and fixed subject', () => {
  const address = 'ask+art@studio.tld'
  const message = 'Hi! 🐟\nIs it free? &bcc=stranger@else.tld # ? 10%+'
  const url = new URL(draftLink(address, message))
  assert.equal(url.protocol, 'mailto:')
  assert.equal(url.pathname, address)
  assert.equal(url.hash, '')
  assert.deepEqual([...url.searchParams], [['subject', mailSubject], ['body',message.replace('\n','\r\n')]])
  for (const m of ['  ', 'too big '.repeat(900), '\ud800', 'a\u0000b']) assert.equal(draftLink(address, m),'')
  for (const demo of [contact, 'host@example.com','mira@example.net','host@try.test','one@place.invalid']) {
    assert.equal(draftLink(demo,'Hello'), '')
  }
})
