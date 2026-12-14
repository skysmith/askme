// SPDX-License-Identifier: AGPL-3.0-only
// Prefer a dedicated mailbox. No send method, model or web endpoint.
// Set ASKME_INBOX and optionally ASKME_NOTE in this script's project settings.
function config_() {
  const props = PropertiesService.getScriptProperties()
  const inbox = (props.getProperty('ASKME_INBOX') || '').trim().toLowerCase()
  const owner = Gmail.Users.getProfile('me').emailAddress.toLowerCase()
  const tagged = owner.endsWith('@gmail.com') && inbox === owner.replace('@', '+askme@')
  if (address_(inbox) !== inbox || !inbox || (inbox !== owner && !tagged)) {
    throw Error('Use this account’s primary address or the matching +askme Gmail address.')
  }
  return { props, inbox, owner, note: props.getProperty('ASKME_NOTE') || '' }
}

// Run once before adding an optional timer for checkInbox. No historical backfill.
function startHere() {
  const { props, inbox } = config_()
  if (!props.getProperty('start.' + inbox)) props.setProperty('start.' + inbox, String(Date.now()))
  return 'Ready for new mail. Run checkInbox to prepare drafts.'
}

// Optional no-delivery check of the draft permission. No address or real mail.
function testDraft() {
  const { props, inbox } = config_()
  const key = 'test.' + inbox
  if (props.getProperty(key)) return 'Test already requested. Check Drafts.'
  const sample = prepare_('## Can I bring a friend?\n\nYes, one friend is welcome.', 'Can I bring a friend?')
  const raw = Utilities.base64EncodeWebSafe(['Subject: Askme draft check', 'MIME-Version: 1.0',
    'Content-Type: text/plain; charset=UTF-8', 'Content-Transfer-Encoding: base64', '',
    Utilities.base64Encode(sample.body, Utilities.Charset.UTF_8)].join('\r\n'), Utilities.Charset.UTF_8)
  props.setProperty(key, 'requested')
  Gmail.Users.Drafts.create({ message: { raw } }, 'me')
  return 'Check Drafts for the unaddressed Askme draft check.'
}

function address_(name) {
  const match = /^(?:[^<>,;@\r\n]*<([^<>]+)>|([^<>\s]+))$/.exec(name.trim())
  const value = match && (match[1] || match[2])
  return value && /^[a-z0-9_+-]+(?:\.[a-z0-9_+-]+)*@(?:[a-z0-9-]+\.)+[a-z]{2,63}$/i.test(value)
    ? value.toLowerCase() : ''
}

function header_(mail, key) {
  const values = mail.payload.headers.filter(h => h.name.toLowerCase() === key)
  return values.length === 1 ? values[0].value.trim() : values.length ? 'duplicate header' : ''
}

// Only current, direct, single-sender requests. Everything else stays in Gmail.
function envelope_(mail, inbox, owner) {
  const h = key => header_(mail, key)
  const from = address_(h('from'))
  if (!from || from === inbox || from === owner || /^(?:mailer-daemon|postmaster|no[._-]?reply)[+@]/i.test(from) ||
      h('list-id') || h('list-unsubscribe') || /bulk|list|junk|auto_reply/i.test(h('precedence')) ||
      (h('auto-submitted') && !/^no$/i.test(h('auto-submitted'))) || h('x-autoreply') || h('x-autorespond') ||
      /^(\[?auto(matic)?[ -]?(reply|response)|out of office|delivery status notification)/i.test(h('subject'))) return null
  if (address_(h('to')) !== inbox || h('cc') || h('bcc') || h('resent-from') ||
      (h('reply-to') && address_(h('reply-to')) !== from)) return null
  const parent = h('message-id')
  const subject = h('subject')
  if (!/^<[a-z0-9._+=/-]+@[a-z0-9.-]+>$/i.test(parent) ||
      !subject || subject === 'duplicate header' || /[\u0000-\u001f\u007f]/.test(subject) || subject.length > 160) return null
  const refs = h('references')
  if (refs && (!/^(?:<[a-z0-9._+=/-]+@[a-z0-9.-]+>\s*)+$/i.test(refs) || refs.length > 700)) return null
  return { from, parent, subject, refs: (refs + ' ' + parent).trim() }
}

function plain_(part) {
  if (part.filename || (part.body && part.body.attachmentId)) return ''
  if (part.mimeType === 'text/plain' && part.body && part.body.data && part.body.data.length <= 32000) {
    return Utilities.newBlob(Utilities.base64DecodeWebSafe(part.body.data)).getDataAsString('UTF-8')
  }
  if (!/^multipart\/(alternative|mixed|related)$/.test(part.mimeType)) return ''
  for (const p of part.parts || []) {
    const value = plain_(p)
    if (value) return value
  }
  return ''
}

// Exact reviewed questions only. Never substitute a loose keyword match for a decision.
function prepare_(note, text) {
  const key = s => s.trim().toLowerCase().replace(/\s+/g, ' ').replace(/[?.!]$/, '')
  const entries = note.replace(/\r/g, '').replace(/^\[Pass this along\]\(mailto:.*\)\s*$/im, '')
    .split(/^## /m).slice(1).map(block => {
      const [question, ...lines] = block.split('\n')
      return { question: key(question), answer: lines.join('\n').trim() }
    })
  const items = text.split(/\r?\n/).map(s => s.trim()).filter(Boolean)
  const answers = new Set()
  let review = !items.length
  for (const line of items) {
    const matches = entries.filter(e => e.question && e.question === key(line) && e.answer)
    if (matches.length === 1) answers.add(matches[0].answer)
    else review = true
  }
  const parts = ['Hi, I’m the AI assistant for this inbox. Thanks for asking.']
  if (answers.size) parts.push('From the public note', ...answers)
  if (review) parts.push(answers.size
    ? 'The rest needs a personal reply. No action has been taken.'
    : 'This needs a personal reply. If time matters, please get in touch directly through your usual contact.')
  return { body: parts.join('\n\n'), review }
}

function reply_(target, body) {
  const encode = value => Utilities.base64Encode(value, Utilities.Charset.UTF_8)
  const subject = target.subject.match(/[\s\S]{1,10}/gu).map(part => '=?UTF-8?B?' + encode(part) + '?=').join('\r\n ')
  const raw = ['To: ' + target.from, 'Subject: ' + subject, 'In-Reply-To: ' + target.parent,
    'References: ' + target.refs, 'MIME-Version: 1.0', 'Content-Type: text/plain; charset=UTF-8',
    'Content-Transfer-Encoding: base64', '', encode(body).match(/.{1,76}/g).join('\r\n')].join('\r\n')
  return Utilities.base64EncodeWebSafe(raw, Utilities.Charset.UTF_8)
}

function checkInbox() {
  const lock = LockService.getScriptLock()
  if (!lock.tryLock(1000)) return
  try {
    const { props, inbox, owner, note } = config_()
    const start = Number(props.getProperty('start.' + inbox))
    if (!start) throw Error('Run startHere in the dedicated account first.')
    const since = Math.max(start, Date.now() - 7 * 86400000)
    const counts = { drafted: 0, personalReview: 0, skipped: 0 }
    let inspected = 0
    const seen = props.getProperties()
    for (const key of Object.keys(seen)) {
      if (key.startsWith('seen.') && Number(seen[key]) < since) props.deleteProperty(key)
    }
    let pageToken
    do {
      const query = { q: 'in:inbox to:"' + inbox + '" after:' + (Math.floor(since / 1000) - 1), maxResults: 100 }
      if (pageToken) query.pageToken = pageToken
      const list = Gmail.Users.Messages.list('me', query)
      for (const item of list.messages || []) {
        const key = 'seen.' + item.id
        if (seen[key]) continue
        if (++inspected > 50) return counts
        const thread = Gmail.Users.Threads.get('me', item.threadId, { format: 'metadata', fields: 'messages(id,labelIds,internalDate,payload(headers))' }).messages
        const latest = thread[thread.length - 1]
        const labels = latest.labelIds || []
        const target = latest.id === item.id && Number(latest.internalDate) >= since &&
          labels.includes('INBOX') && !labels.some(l => ['SENT','SPAM','TRASH','DRAFT'].includes(l)) &&
          !thread.some(m => (m.labelIds || []).includes('DRAFT')) &&
          thread.every(m => (m.labelIds || []).includes('SENT') || address_(header_(m, 'to')) === inbox) &&
          envelope_(latest, inbox, owner)
        if (!target) {
          props.setProperty(key, String(Date.now()))
          counts.skipped++
          continue
        }
        const message = note ? Gmail.Users.Messages.get('me', item.id, { format: 'full' }) : null
        const result = prepare_(note, message ? plain_(message.payload) : '')
        const raw = reply_(target, result.body)
        const current = Gmail.Users.Threads.get('me', item.threadId, { format: 'minimal', fields: 'messages(id,labelIds)' }).messages
        const last = current[current.length - 1]
        if (last.id !== item.id || !(last.labelIds || []).includes('INBOX') || current.some(m => (m.labelIds || []).includes('DRAFT'))) {
          counts.skipped++
          continue
        }
        // Reserve before writing. An uncertain response must never cause a second draft.
        props.setProperty(key, String(Date.now()))
        seen[key] = 'reserved'
        Gmail.Users.Drafts.create({ message: { threadId: item.threadId, raw } }, 'me')
        counts.drafted++
        if (result.review) counts.personalReview++
        if (counts.drafted >= 20) return counts
      }
      pageToken = list.nextPageToken
    } while (pageToken)
    return counts
  } finally { lock.releaseLock() }
}
