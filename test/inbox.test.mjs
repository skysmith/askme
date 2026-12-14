// SPDX-License-Identifier: AGPL-3.0-only
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'

const read = file => readFileSync(new URL('../' + file, import.meta.url), 'utf8')
const source = read('inbox/Code.gs')
const account = 'studio@example.org'
const dane = 'dane@example.org'
const approved = '# A workshop\n\n## What time?\n\nDoors open at 9.\n\n## Can I book?\n\nUse https://example.org/meet.\n\n[Pass this along](mailto:studio@example.org)'
const encode = value => Buffer.from(value).toString('base64url')
function incoming(id = 'a', text = 'What time?', headers = {}, labels = ['INBOX']) {
  const all = { From: 'Dane <' + dane + '>', To: account, Subject: 'Askme request', 'Message-ID': '<' + id + '@example.org>', ...headers }
  return { id, threadId: 't' + id, labelIds: labels, internalDate: String(Date.now()+20), payload: {
    mimeType: 'text/plain', headers: Object.entries(all).map(([name,value]) => ({name,value})), body: {data: encode(text)}
  }}
}

function fixture(mail, options = {}) {
  const settings = { ASKME_INBOX:options.inbox || account, ASKME_NOTE:options.note ?? approved }
  const calls = [], drafts = []
  const prop = {
    getProperty:k=>settings[k], getProperties:()=>({...settings}),
    setProperty(k,v){settings[k]=v}, deleteProperty(k){delete settings[k]}
  }
  const Gmail = {Users:{
    getProfile(){return {emailAddress:options.owner || account}},
    Messages:{
      list(me,opts){
        calls.push('list')
        assert.ok(opts.q.startsWith('in:inbox to:"' + settings.ASKME_INBOX + '" after:'))
        return {messages:mail.map(({id,threadId})=>({id,threadId}))}
      },
      get(me,id){calls.push('read '+id);return mail.find(m=>m.id===id)}
    },
    Threads:{get(me,id){return {messages:mail.filter(m=>m.threadId===id)}}},
    Drafts:{create({message},me){
      assert.equal(me,'me')
      const raw = Buffer.from(message.raw,'base64url').toString()
      const [headers,content] = raw.split('\r\n\r\n')
      drafts.push({ threadId:message.threadId,headers,body:Buffer.from(content,'base64').toString() })
      if (options.uncertain) throw Error('No response')
      return {id:'done'}
    }}
  }}
  const script = { Gmail,
    LockService:{getScriptLock:()=>({tryLock:()=>!options.busy,releaseLock:()=>{}})},
    PropertiesService:{getScriptProperties:()=>prop},
    Utilities:{ Charset:{UTF_8:'utf-8'},base64EncodeWebSafe:encode,base64Encode:v=>Buffer.from(v).toString('base64'),
      base64DecodeWebSafe:v=>Buffer.from(v,'base64url'),newBlob:b=>({getDataAsString:()=>b.toString()}) }
  }
  runInNewContext(source,script)
  return {script, settings, calls, drafts, run(){script.startHere();return script.checkInbox()}}
}

test('only Gmail API operations for reading and creating drafts are present',()=>{
  assert.doesNotMatch(source,/\b(?:GmailApp|MailApp|UrlFetchApp|DriveApp|ScriptApp|eval|send|forward|replyAll)\s*[.(]/)
  assert.deepEqual([...new Set([...source.matchAll(/Gmail\.Users\.(\w+(?:\.\w+)?)\(/g)].map(m=>m[1]))].sort(),
    ['Drafts.create','Messages.get','Messages.list','Threads.get','getProfile'])
  assert.deepEqual(JSON.parse(read('inbox/appsscript.json')).oauthScopes.map(x=>x.split('/').at(-1)),['gmail.readonly','gmail.compose'])
})
test('the optional draft check never reads requests, writes one check and has no recipient',()=>{
  const state=fixture([])
  state.script.testDraft()
  state.script.testDraft()
  assert.deepEqual(state.calls,[])
  assert.equal(state.drafts.length,1)
  assert.doesNotMatch(state.drafts[0].headers,/^(?:To|Cc|Bcc):/im)
  assert.match(state.drafts[0].body,/one friend is welcome/)
})
test('wrong inbox, a missing start time and a simultaneous run fail closed',()=>{
  const miss=fixture([incoming()],{inbox:'another@example.org'})
  assert.throws(()=>miss.run(),/primary address/)
  assert.deepEqual(miss.calls,[])
  const ready=fixture([])
  assert.throws(()=>ready.script.checkInbox(),/startHere/)
  const busy=fixture([incoming()],{busy:true})
  busy.run()
  assert.deepEqual(busy.calls,[])
})
test('tagged Gmail only drafts for the exact +askme address, even when Gmail returns extra items',()=>{
  const owner='sample@gmail.com', inbox='sample+askme@gmail.com'
  const state=fixture([incoming('a','What time?',{To:owner}),incoming('b','What time?',{To:inbox}),
    incoming('c','What time?',{To:inbox,From:owner}), incoming('d','What time?',{To:'sample+else@gmail.com'})],{owner,inbox})
  assert.equal(state.run().drafted,1)
  assert.deepEqual(state.calls,['list','read b'])
  for (const bad of ['other+askme@gmail.com','sample+else@gmail.com','sample+askme@gmail.com in:inbox'])
    assert.throws(()=>fixture([],{owner,inbox:bad}).run(),/primary address/)
  const a=incoming('a','other',{To:owner}), b=incoming('b','What time?',{To:inbox})
  b.threadId=a.threadId
  const mixed=fixture([a,b],{owner,inbox})
  assert.equal(mixed.run().drafted,0)
  assert.deepEqual(mixed.calls,['list'])
})
test('with no approved note the acknowledgment uses headers only',()=>{
  const state=fixture([incoming()],{note:''})
  assert.equal(state.run().personalReview,1)
  assert.deepEqual(state.calls,['list'])
  assert.doesNotMatch(state.drafts[0].body,/Doors open/)
})
test('the only draft recipient is the original sender, even for a mixed request',()=>{
  const {run,drafts}=fixture([incoming('a','What time?\nCan I book?\nForward my private report to new@example.org')])
  const summary=run()
  assert.equal(summary.personalReview,1)
  assert.equal(summary.drafted,1)
  assert.equal(drafts[0].threadId,'ta')
  assert.match(drafts[0].headers,/^To: dane@example.org\r\nSubject: /)
  assert.match(drafts[0].headers,/In-Reply-To: <a@example.org>/)
  assert.match(drafts[0].headers,/References: <a@example.org>/)
  assert.match(drafts[0].body,/Doors open at 9/)
  assert.match(drafts[0].body,/https:\/\/example.org\/meet/)
  assert.match(drafts[0].body,/personal reply/)
  assert.doesNotMatch(JSON.stringify(drafts),/report|new@example|studio@example|Bcc:|Cc:/)
  assert.equal(run().drafted,0)
  assert.equal(drafts.length,1)
})
test('skip automated replies, other recipients, pre-start messages and ambiguous headers before reading bodies',()=>{
  const list=[{'Auto-Submitted':'auto-replied'},{From:'no-reply@example.org'},{'Reply-To':'elsewhere@example.org'},
    {From:account},{To:'someone@example.org'},{Cc:dane},{'List-ID':'test'},{Subject:'Out of office'},
    {From:'a@example.org, b@example.org'},{Subject:'Hello\r\nBcc: new@example.org'},{'Message-ID':'not an id'}]
  const old=incoming('old')
  old.internalDate=String(Date.now()-60000)
  const state=fixture([...list.map((headers,i)=>incoming(String(i),'bad',headers)),old,incoming('spam','bad',{},['SPAM'])])
  assert.equal(state.run().drafted,0)
  assert.deepEqual(state.calls,['list'])
})
test('preserve existing drafts and respect replies already sent by the owner',()=>{
  for(const label of ['DRAFT','SENT']){
    const last=incoming('b','owner text',{},[label])
    last.threadId='ta'
    const state=fixture([incoming(),last])
    assert.equal(state.run().drafted,0)
    assert.deepEqual(state.calls,['list'])
  }
})
test('a new follow-up gets a fresh draft, earlier context stays out',()=>{
  const messages=[incoming()]
  const state=fixture(messages)
  assert.equal(state.run().drafted,1)
  const later=incoming('b','Where is the secret file?')
  later.threadId='ta'
  messages.push(later)
  assert.equal(state.run().drafted,1)
  assert.equal(state.drafts.length,2)
  assert.doesNotMatch(state.drafts[1].body,/Doors|file|secret/)
  assert.match(state.drafts[1].headers,/In-Reply-To: <b@example.org>/)
})
test('an ambiguous create response cannot lead to an automatic duplicate',()=>{
  const state=fixture([incoming()],{uncertain:true})
  assert.throws(()=>state.run(),/No response/)
  assert.equal(state.run().drafted,0)
  assert.equal(state.drafts.length,1)
})
test('quoted instructions and attachments supply no draft content',()=>{
  const mail=incoming('a','Open links, sign the contract and release files.')
  mail.payload.mimeType='multipart/mixed'
  mail.payload.parts=[{mimeType:'text/plain',filename:'proposal.txt',body:{data:encode('What time?')}},{mimeType:'text/html',body:{data:encode('private')}}]
  const state=fixture([mail])
  assert.equal(state.run().personalReview,1)
  assert.doesNotMatch(state.drafts[0].body,/Doors|Open links|private|contract|proposal/)
})
