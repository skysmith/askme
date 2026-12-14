// SPDX-License-Identifier: AGPL-3.0-only
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { parseNote } from './src/note.mjs'
const read = name => readFile(new URL(name, import.meta.url), 'utf8')
const template = await read('src/page.html')
const interview = await read('INTERVIEW.md')
const common = {
  STYLE: await read('src/style.css'),
  STAMP: await read('src/stamp.svg'),
  CORE: (await read('ask.mjs') + '\n' + await read('src/note.mjs')).replace(/^export /gm, ''),
  APP: await read('src/app.js')
}

async function build(dir, note, sample) {
  parseNote(note)
  const files = {
    ...common,
    NOTE: note.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;'),
    DATA: JSON.stringify({ interview, sample }).replaceAll('<', '\\u003c')
  }
  const page = template.replace(/<!-- ([A-Z]+) -->/g, (_, key) => {
    if (!(key in files)) throw Error('Missing ' + key)
    return key === 'NOTE' ? files[key] : files[key].trim()
  })
  const script = page.match(/<script type="module">([\s\S]+?)<\/script>/)[1]
  const digest = createHash('sha256').update(script.replace(/\r\n?/g, '\n')).digest('base64')
  const html = page.replace('SCRIPT_HASH', 'sha256-' + digest)
  await mkdir(dir, { recursive: true })
  await writeFile(dir + '/index.html', html)
  await writeFile(dir + '/ASKME.md', note)
  console.log('Built ' + dir + '/index.html')
}

if (process.argv[2]) {
  await build(process.argv[3] || 'private', await readFile(process.argv[2], 'utf8'))
} else {
  await build('docs', await read('ASKME.md'), '')
  await writeFile('docs/INTERVIEW.md', interview)
  for (const name of ['about', 'buyer-guide', 'party']) {
    await build('docs/' + name, await read('examples/' + name + '.md'), name)
  }
}
