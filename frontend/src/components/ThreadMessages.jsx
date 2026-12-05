import { CalendarCheck, Clock, Mail, RefreshCw, Save, Send } from 'lucide-react'
import { useEffect, useState } from 'react'
import { api } from '../api'
import { Badge, Button, Card, STATUS, cx } from './ui'
import { useApp } from '../state'

const KINDS = {
  follow_up: {
    title: 'Follow-up', icon: Clock,
    when: (o) => !!o.sent_at,
    locked: 'Available once the first email has been sent.',
    hint: 'For when there is no reply after about 5 days. Short, polite, and it never repeats the whole pitch.',
  },
  thank_you: {
    title: 'Thank-you note', icon: CalendarCheck,
    when: (o) => ['replied', 'meeting', 'closed'].includes(o.status),
    locked: 'Available after you mark the founder as Replied or Meeting booked.',
    hint: 'Send it the same day as the call. It never claims anything about what was said, so add one specific detail yourself.',
  },
}

function MessageEditor({ draft, kind, tone, onChange }) {
  const { notify } = useApp()
  const cfg = KINDS[kind]
  const msg = draft.messages?.find((m) => m.kind === kind)
  const [subject, setSubject] = useState(msg?.subject || '')
  const [body, setBody] = useState(msg?.body || '')
  const [busy, setBusy] = useState('')
  useEffect(() => { setSubject(msg?.subject || ''); setBody(msg?.body || '') }, [msg?.subject, msg?.body])
  const enabled = cfg.when(draft)
  const dirty = msg && (subject !== msg.subject || body !== msg.body)

  const act = async (what, fn, ok) => {
    setBusy(what)
    try {
      const o = await fn()
      onChange(o)
      if (ok) notify(typeof ok === 'function' ? ok(o) : ok)
    } catch (e) {
      notify(e.message, 'error')
    } finally {
      setBusy('')
    }
  }
  const generate = () => act('gen', () => api.generateMessage(draft.id, kind, tone))
  const save = () => act('save', () => api.updateMessage(draft.id, kind, { subject, body }), `${cfg.title} saved.`)
  const send = () => act('send', async () => {
    if (dirty) await api.updateMessage(draft.id, kind, { subject, body })
    return api.sendMessage(draft.id, kind, false)
  }, (o) => `${cfg.title} sent to your test inbox (${o.delivered_to}).`)

  return (
    <div className={cx('rounded-xl border p-4', enabled ? 'border-slate-900/10' : 'border-dashed border-slate-900/10 bg-white/30')}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 text-sm font-semibold"><cfg.icon className="size-4 text-brand-600" />{cfg.title}</h3>
        {msg?.sent_at ? <Badge color="green">Test sent</Badge> : msg ? <Badge color="amber">Draft</Badge> : null}
      </div>
      <p className="mt-1 text-xs text-slate-500">{enabled ? cfg.hint : cfg.locked}</p>
      {enabled && !msg && (
        <Button className="mt-3" size="sm" variant="secondary" icon={RefreshCw} loading={busy === 'gen'} onClick={generate}>
          Write {cfg.title.toLowerCase()}
        </Button>
      )}
      {enabled && msg && (
        <div className="mt-3 space-y-2">
          <label className="block">
            <span className="label">Subject</span>
            <input className="input" value={subject} onChange={(e) => setSubject(e.target.value)} maxLength={200} />
          </label>
          <label className="block">
            <span className="label">{cfg.title} body</span>
            <textarea className="input min-h-48 leading-relaxed" value={body} onChange={(e) => setBody(e.target.value)} />
          </label>
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" variant="secondary" icon={RefreshCw} loading={busy === 'gen'} onClick={generate}>Rewrite</Button>
            <Button size="sm" variant="secondary" icon={Save} loading={busy === 'save'} disabled={!dirty} onClick={save}>{dirty ? 'Save' : 'Saved'}</Button>
            <span className="text-xs text-slate-400">{body.trim().split(/\s+/).filter(Boolean).length} words · template from verified facts</span>
            <div className="flex-1" />
            <Button size="sm" icon={Send} loading={busy === 'send'} onClick={send}>{msg.sent_at ? 'Send test again' : 'Send test'}</Button>
          </div>
        </div>
      )}
    </div>
  )
}

// The rest of the thread after the first email: follow-up and thank-you.
const AFTER_SEND = ['test_sent', 'follow_up', 'replied', 'meeting', 'no_response', 'closed']

export default function ThreadMessages({ draft, tone, onChange }) {
  const { notify } = useApp()
  if (!draft?.id) return null
  const setStatus = async (status) => {
    try {
      onChange(await api.setStatus(draft.id, status))
      notify(`Marked as ${STATUS[status].label}.`)
    } catch (e) {
      notify(e.message, 'error')
    }
  }
  return (
    <Card className="p-5">
      <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 font-semibold"><Mail className="size-4 text-brand-600" />Next emails in this thread</h2>
        {draft.sent_at && (
          <label className="flex items-center gap-2 text-xs text-slate-500">
            What happened?
            <select value={draft.status} onChange={(e) => setStatus(e.target.value)} aria-label="Outreach status"
              className="rounded-md border border-slate-900/10 bg-white/60 px-2 py-1 text-xs text-slate-700">
              {AFTER_SEND.map((k) => <option key={k} value={k}>{STATUS[k].label}</option>)}
            </select>
          </label>
        )}
      </div>
      <p className="mb-4 text-xs text-slate-500">Same rules as the first email: written only from verified facts, test-sent only to your own inbox.</p>
      <div className="space-y-3">
        <MessageEditor key={`fu-${draft.id}`} draft={draft} kind="follow_up" tone={tone} onChange={onChange} />
        <MessageEditor key={`ty-${draft.id}`} draft={draft} kind="thank_you" tone={tone} onChange={onChange} />
      </div>
    </Card>
  )
}
