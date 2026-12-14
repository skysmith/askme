import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { mkdtempSync, writeFileSync, readFileSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { askme } from '../ask.mjs'
import { parseNote, findSection, passageAt, gemInstructions } from '../src/note.mjs'

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8')
const publicText = read('../examples/party.md')
const host = parseNote(publicText)

test('the two roles exchange only the reviewed question and public words', () => {
  const guest = { privateReason: 'FICTIONAL_PRIVATE_REASON', approved: 'Can I come empty-handed?' }
  const request = askme(publicText, guest.approved)
  const output = execFileSync(process.execPath, [
    fileURLToPath(new URL('../examples/handoff.mjs', import.meta.url)), guest.approved
  ], { encoding: 'utf8' })
  assert.ok(request.includes(guest.approved))
  assert.ok(output.includes(host.sections[0].answer))
  assert.ok(![request, output, gemInstructions(publicText)].some(t => t.includes(guest.privateReason)))
  assert.equal(findSection(host, 'Can I get a copy of your private records?'), null)
})

test('model output can only select public passages', () => {
  assert.equal(passageAt(host, ' 1 '), host.sections[0])
  for (const other of ['0', '7', '-1', '1.2', null, '99999999999999999999', 'new answer', 'https://example.org', {command:'demo'}]) {
    assert.equal(passageAt(host,other),null)
  }
})

test('building a page leaves unrelated private files and environment values out', t => {
  const dir = mkdtempSync(join(tmpdir(), 'askme-test-'))
  t.after(() => rmSync(dir, {recursive:true,force:true}))
  const out = join(dir,'site')
  const marker = 'SYNTHETIC_PRIVATE_NEIGHBOR'
  const file = join(dir,'publish.md')
  writeFileSync(file, 'Just the public words.')
  writeFileSync(join(dir,'unshared.md'), marker)
  execFileSync(process.execPath, [fileURLToPath(new URL('../build.mjs',import.meta.url)), file, out],
    {env:{PRIVATE_TEST:marker}})
  assert.deepEqual(readdirSync(out).sort(),['ASKME.md','index.html'])
  for (const name of readdirSync(out)) {
    const contents = readFileSync(join(out,name), 'utf8')
    assert.ok(contents.includes('Just the public words.'))
    assert.ok(!contents.includes(marker))
    assert.ok(!contents.includes('Jamie’s'))
  }
})

test('only the built script is allowed and the reader has no background connections', () => {
  for (const dir of ['','about/','buyer-guide/','party/']) {
    const html = read('../docs/' + dir + 'index.html')
    const source = html.match(/<script type="module">([\s\S]+?)<\/script>/)[1]
    const hash = createHash('sha256').update(source).digest('base64')
    assert.ok(html.includes("script-src 'sha256-" + hash + "';"))
    assert.ok(html.includes("connect-src 'none'"))
    assert.ok(html.includes("form-action 'none'"))
    assert.doesNotMatch(source, /\b(fetch|XMLHttpRequest|WebSocket|sendBeacon|eval|localStorage|indexedDB)\b/)
  }
})
