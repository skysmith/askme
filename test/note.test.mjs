import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { deflateSync } from 'node:zlib'
import { askme } from '../ask.mjs'
import { parseNote, writeNote, pack, unpack, maxBytes, findSection, publicURL } from '../src/note.mjs'

const read = name => readFileSync(new URL('../' + name, import.meta.url), 'utf8')
const note = parseNote(read('examples/party.md'))
test('one prompt, no file format or account needed', () => {
  const text = 'I lend out my recorder. Please return it by Friday.'
  const q = 'When should I return it?'
  assert.deepEqual(JSON.parse(askme(text,q).split('\n\n').at(-1)), {note:text,question:q})
  assert.equal(findSection(parseNote(text),q).answer,text)
})
test('plain text, several languages and newlines survive a link', async () => {
  for (const t of ['One sentence.', 'First\n\nSecond', '¿Puedo ir? 🫧', '欢迎光临', read('examples/about.md'), read('examples/party.md')]) {
    assert.equal(await unpack(await pack(t)), t)
  }
})
test('the short form and Markdown round-trip', () => {
  const md = read('examples/about.md')
  assert.equal(writeNote(parseNote(md)).trim(),md.trim())
  assert.throws(() => parseNote(''))
  assert.throws(() => parseNote('# Title\n## Unanswered'))
})
test('quoting preserves the intent behind a request', () => {
  for (const q of ['Can I come empty handed?', 'What if I show up without food?', 'I forgot to buy something', 'I can’t bring anything. Is it okay?']) {
    assert.equal(findSection(note,q),note.sections[0],q)
  }
  assert.equal(findSection(note,'Can I come late?'),note.sections[1])
  assert.equal(findSection(note,'Can I bring a friend?'),note.sections[2])
})
test('no guessed permissions for unfamiliar or ambiguous questions', () => {
  for (const q of ['Can I bring a dog?', 'Does the bus stop nearby?', '??']) assert.equal(findSection(note,q),null)
  assert.equal(findSection(parseNote('Maple leaf\n\nMaple tree'),'maple'),null)
})
test('same search for a person, project and business', () => {
  for (const file of ['ASKME.md', 'examples/about.md','examples/buyer-guide.md']) {
    const source = parseNote(read(file))
    for (const section of source.sections) assert.equal(findSection(source,section.question),section)
  }
  const guide = parseNote(read('examples/buyer-guide.md'))
  assert.equal(findSection(guide,'Should I pay for a sewer scope?'),guide.sections[0])
  assert.equal(findSection(guide,'Can I wait until Monday?'),guide.sections[2])
})
test('only explicit public link types are clickable', () => {
  for (const link of ['https://example.org/', 'mailto:host@example.org', 'sms:+12025550121', 'tel:+12025550121']) assert.equal(publicURL(link),link)
  for (const link of ['javascript:alert(1)', 'data:text/html,test', '//example.org','https://name@example.org','mailto:a@example.org?subject=test%0abcc:other','file:///secret']) assert.equal(publicURL(link),null)
})
test('reject invalid, oversized or highly compressed input', async () => {
  for (const fragment of ['#bad', '#n1.broken', '#t1.' + 'a'.repeat(33000), '#n1.' + deflateSync('x'.repeat(maxBytes + 1)).toString('base64url')]) {
    await assert.rejects(unpack(fragment))
  }
  await assert.rejects(pack('x'.repeat(maxBytes + 1)))
})
test('published copy matches the source and contains no external scripts', () => {
  const html = read('docs/index.html')
  const data = JSON.parse(html.match(/<script id="data" type="application\/json">(.*)<\/script>/)[1])
  assert.equal(read('ASKME.md'),read('docs/ASKME.md'))
  assert.ok(html.includes(read('ASKME.md')))
  assert.equal(data.interview,read('INTERVIEW.md'))
  assert.equal(read('docs/INTERVIEW.md'),read('INTERVIEW.md'))
  for (const name of ['about','buyer-guide','party']) {
    const note = read('examples/'+name+'.md')
    assert.equal(note,read('docs/'+name+'/ASKME.md'))
    assert.ok(read('docs/'+name+'/index.html').includes(note))
  }
  assert.doesNotMatch(html, /<script[^>]*\ssrc=/)
  assert.match(html, /connect-src 'none'/)
})
