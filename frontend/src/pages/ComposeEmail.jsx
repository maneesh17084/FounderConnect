import { AlertTriangle, ArrowLeft, Check, Copy, Eye, Mail, Paperclip, PencilLine, RefreshCw, Save, Send, ShieldCheck, Sparkles } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { api } from '../api'
import { Avatar, Badge, Button, Card, ErrorBox, ScoreRing, Spinner, StatusBadge, cx } from '../components/ui'
import ThreadMessages from '../components/ThreadMessages'
import { useApp } from '../state'

const TONES = [['professional', 'Professional'], ['friendly', 'Friendly'], ['concise', 'Concise']]
const EVENT_LABEL = {
  saved: 'Saved', unsaved: 'Unsaved', draft_created: 'Draft generated', draft_regenerated: 'Draft regenerated', draft_edited: 'Draft edited',
  test_sent: 'Test email sent', send_failed: 'Send failed', send_blocked: 'Send blocked', status_changed: 'Status changed',
  follow_up_drafted: 'Follow-up written', follow_up_sent: 'Follow-up sent', thank_you_drafted: 'Thank-you written', thank_you_sent: 'Thank-you sent',
}

export default function ComposeEmail() {
  const { founderId } = useParams()
  const { candidateId, candidate, status, notify } = useApp()
  const [founder, setFounder] = useState(null)
  const [draft, setDraft] = useState(null) // outreach record
  const [subject, setSubject] = useState('')
  const [body, setBody] = useState('')
  const [tone, setTone] = useState('professional')
  const [meta, setMeta] = useState({ warnings: [] })
  const [mode, setMode] = useState('edit')
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [copied, setCopied] = useState(false)
  const [attachCv, setAttachCv] = useState(true)
  const cv = candidate?.resume

  const apply = (o, extra = {}) => {
    setDraft(o)
    setSubject(o.subject)
    setBody(o.body)
    setTone(o.tone || 'professional')
    setMeta((m) => ({ ...m, ...extra }))
  }

  const generate = async (t = tone) => {
    setBusy('generate')
    setError('')
    try {
      const o = await api.generateEmail(candidateId, Number(founderId), t)
      apply(o, { warnings: o.warnings || [] })
      setMode('edit')
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy('')
    }
  }

  useEffect(() => {
    let alive = true
    setError('')
    api.founder(founderId, candidateId).then((f) => {
      if (!alive) return
      setFounder(f)
      if (f.outreach?.body) apply(f.outreach)
      else generate('professional')
    }).catch((e) => setError(e.message))
    return () => { alive = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [founderId, candidateId])

  const dirty = draft && (subject !== draft.subject || body !== draft.body)
  const words = body.trim() ? body.trim().split(/\s+/).length : 0
  const placeholders = /\[[^\]]{2,40}\]|\{\{?[^}]{1,40}\}?\}/.test(subject + body)

  const save = async (quiet = false) => {
    if (!subject.trim() || !body.trim()) {
      setError('Subject and body cannot be empty.')
      return null
    }
    setBusy('save')
    try {
      const o = await api.updateDraft(draft.id, { subject, body, tone })
      apply(o)
      if (!quiet) notify('Draft saved.')
      return o
    } catch (e) {
      setError(e.message)
      return null
    } finally {
      setBusy('')
    }
  }

  const send = async () => {
    setError('')
    if (dirty && !(await save(true))) return
    setBusy('send')
    try {
      const o = await api.testSend(draft.id, attachCv)
      apply(o)
      notify(`Test email submitted to ${o.delivered_to}${o.attachment ? ` with ${o.attachment} attached` : ''}. Check your test inbox.`)
    } catch (e) {
      setError(e.message)
      // refresh to show logged failure event
      api.getDraft(draft.id).then((o) => setDraft(o)).catch(() => {})
    } finally {
      setBusy('')
    }
  }

  const copy = async () => {
    await navigator.clipboard.writeText(`Subject: ${subject}\n\n${body}`)
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }

  if (error && !founder) return <ErrorBox>{error}</ErrorBox>
  if (!founder) return <Spinner label="Loading…" />
  const s = founder.startup
  const fromAI = draft?.generated_by?.startsWith('ollama')

  return (
    <div>
      <Link to={`/founders/${founder.id}`} className="mb-4 inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-800">
        <ArrowLeft className="size-4" /> {founder.name}
      </Link>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Compose outreach</h1>
          <p className="text-sm text-slate-500">Review every sentence before you send. You are the final check.</p>
        </div>
        {draft && <StatusBadge status={draft.status} />}
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          {founder.team_outreach?.length > 0 && (
            <div className="flex gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800" role="status">
              <AlertTriangle className="mt-0.5 size-4 shrink-0" />
              <p>
                You already have outreach with {founder.team_outreach.map((t) => `${t.name} (${t.sent_at ? 'test sent' : 'draft'})`).join(', ')} at {s.name}.
                {' '}Co-founders often compare notes, so one well-chosen email per company is usually better than several.
              </p>
            </div>
          )}
          <Card className="p-5">
            <div className="flex flex-wrap items-center gap-4 border-b border-slate-900/[.06] pb-4">
              <Avatar name={founder.name} />
              <div className="flex-1">
                <div className="font-semibold">{founder.name}</div>
                <div className="text-sm text-slate-500">{founder.role} · {s.name}</div>
              </div>
              {founder.match && <ScoreRing score={founder.match.match_score} size={48} />}
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <div role="radiogroup" aria-label="Email tone" className="inline-flex rounded-full bg-slate-900/[.06] p-1">
                {TONES.map(([k, label]) => (
                  <button key={k} role="radio" aria-checked={tone === k} onClick={() => setTone(k)}
                    className={cx('rounded-full px-3 py-1.5 text-sm font-medium transition', tone === k ? 'bg-white text-brand-700 shadow-[0_1px_0_rgb(255_255_255),0_2px_8px_-2px_rgb(15_31_29/.2)]' : 'text-slate-600 hover:text-slate-900')}>
                    {label}
                  </button>
                ))}
              </div>
              <div className="flex gap-2">
                <Button size="sm" variant="secondary" icon={RefreshCw} loading={busy === 'generate'} onClick={() => generate(tone)}>
                  {draft?.body ? 'Regenerate' : 'Generate'}
                </Button>
                <div className="inline-flex rounded-xl border border-slate-900/10">
                  <button onClick={() => setMode('edit')} className={cx('flex items-center gap-1 rounded-l-lg px-3 text-xs font-medium', mode === 'edit' ? 'bg-slate-900/[.05]' : 'text-slate-500')}><PencilLine className="size-3.5" />Edit</button>
                  <button onClick={() => setMode('preview')} className={cx('flex items-center gap-1 rounded-r-lg px-3 text-xs font-medium', mode === 'preview' ? 'bg-slate-900/[.05]' : 'text-slate-500')}><Eye className="size-3.5" />Preview</button>
                </div>
              </div>
            </div>

            {busy === 'generate' && !draft?.body ? (
              <Spinner label={status?.llm?.available ? `Writing with ${status.llm.model}…` : 'Writing from verified facts…'} />
            ) : mode === 'edit' ? (
              <div className="mt-4 space-y-3">
                <label className="block">
                  <span className="label">Subject</span>
                  <input className="input" value={subject} onChange={(e) => setSubject(e.target.value)} maxLength={200} />
                </label>
                <label className="block">
                  <span className="label">Email body</span>
                  <textarea className="input min-h-80 font-[inherit] leading-relaxed" value={body} onChange={(e) => setBody(e.target.value)} />
                </label>
              </div>
            ) : (
              <div className="mt-4 rounded-xl border border-slate-900/10">
                <div className="space-y-1 border-b border-slate-900/[.06] bg-white/45 px-4 py-3 text-sm">
                  <div><span className="text-slate-500">To: </span>{status?.test_recipient || 'test inbox (not configured)'} <Badge color="amber">test mode</Badge></div>
                  <div className="text-xs text-slate-400">In production this would go to {founder.name} at {s.name}.</div>
                  <div><span className="text-slate-500">Subject: </span><span className="font-medium">[TEST] {subject}</span></div>
                </div>
                <div className="whitespace-pre-wrap px-4 py-4 text-sm leading-relaxed">{body}</div>
                {cv && attachCv && (
                  <div className="border-t border-slate-900/[.06] px-4 py-3">
                    <span className="inline-flex items-center gap-2 rounded-md border border-slate-900/10 bg-white/45 px-2.5 py-1.5 text-xs">
                      <Paperclip className="size-3.5 text-slate-500" />{cv.filename}<span className="text-slate-400">{(cv.size / 1024).toFixed(0)} KB</span>
                    </span>
                  </div>
                )}
              </div>
            )}

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
              <span className={cx(words > 160 || words < 50 ? 'text-amber-600' : '')}>{words ? `${words} words ${words > 160 ? '· consider trimming' : words < 50 ? '· a bit short' : '· good length'}` : ''}</span>
              <span>{draft?.generated_by ? (fromAI ? <Badge color="violet"><Sparkles className="size-3" />Written by {draft.generated_by.replace('ollama:', '')}</Badge> : <Badge>Template from verified facts (AI offline)</Badge>) : null}</span>
            </div>

            {(meta.warnings?.length > 0 || placeholders) && (
              <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
                <p className="mb-1 flex items-center gap-1 font-semibold"><AlertTriangle className="size-3.5" />Check before sending</p>
                <ul className="list-inside list-disc">
                  {placeholders && <li>The email contains a placeholder like [Name].</li>}
                  {meta.warnings?.map((w) => <li key={w}>{w}</li>)}
                </ul>
              </div>
            )}

            <div className="mt-3"><ErrorBox>{error}</ErrorBox></div>

            <div className="mt-4 flex flex-wrap gap-2 border-t border-slate-900/[.06] pt-4">
              <Button variant="secondary" icon={Save} loading={busy === 'save'} disabled={!dirty} onClick={() => save()}>
                {dirty ? 'Save draft' : 'Saved'}
              </Button>
              <Button variant="secondary" icon={copied ? Check : Copy} onClick={copy}>{copied ? 'Copied' : 'Copy'}</Button>
              <div className="flex-1" />
              {cv ? (
                <label className="flex max-w-64 items-center gap-2 text-sm text-slate-600" title={cv.filename}>
                  <input type="checkbox" className="size-4 accent-brand-600" checked={attachCv} onChange={(e) => setAttachCv(e.target.checked)} />
                  <Paperclip className="size-3.5 shrink-0" /><span className="truncate">Attach my CV ({cv.filename})</span>
                </label>
              ) : (
                <Link to="/profile" className="self-center text-xs text-slate-500 hover:text-brand-700">No CV file to attach · add one</Link>
              )}
              <Button icon={Send} loading={busy === 'send'} disabled={!draft || placeholders || !status?.test_recipient} onClick={send}>
                {draft?.sent_at ? 'Send test again' : 'Send test email'}
              </Button>
            </div>
          </Card>
          <ThreadMessages draft={draft} tone={tone} onChange={(o) => setDraft((d) => ({ ...d, ...o }))} />
        </div>

        <div className="space-y-4">
          <Card className="p-5">
            <h2 className="mb-2 flex items-center gap-2 font-semibold"><ShieldCheck className="size-4 text-brand-600" />Test send</h2>
            {status?.test_recipient ? (
              <>
                <p className="text-sm text-slate-600">Emails go <span className="font-medium">only</span> to your configured test inbox:</p>
                <p className="mt-2 break-all rounded-xl bg-white/45 px-3 py-2 font-mono text-sm">{status.test_recipient}</p>
                <p className="mt-2 text-xs text-slate-500">
                  The backend rejects any other recipient, so real founders are never emailed.
                  {status.smtp?.local && <> Local inbox: <Link to="/outreach?tab=inbox" className="text-brand-600 hover:underline">Outreach → Test inbox</Link>.</>}
                </p>
              </>
            ) : (
              <p className="text-sm text-amber-700">Set TEST_RECIPIENT in .env to enable test sends.</p>
            )}
          </Card>

          <Card className="p-5">
            <h2 className="mb-2 flex items-center gap-2 font-semibold"><Sparkles className="size-4 text-brand-600" />Personalisation sources</h2>
            <p className="mb-2 text-xs text-slate-500">The draft may only use these facts:</p>
            <ul className="space-y-2 text-sm text-slate-700">
              {(draft?.personalization || []).map((p) => <li key={p} className="flex gap-2"><Check className="mt-0.5 size-4 shrink-0 text-green-600" />{p}</li>)}
            </ul>
            <a href={founder.source_url} target="_blank" rel="noreferrer" className="mt-3 inline-block text-xs text-brand-600 hover:underline">Founder source ↗</a>
          </Card>

          {draft?.events?.length > 0 && (
            <Card className="p-5">
              <h2 className="mb-3 flex items-center gap-2 font-semibold"><Mail className="size-4 text-brand-600" />Activity</h2>
              <ol className="space-y-3 border-l border-slate-900/10 pl-4">
                {[...draft.events].reverse().map((e, i) => (
                  <li key={i} className="relative">
                    <span className={cx('absolute -left-[21px] top-1 size-2.5 rounded-full', e.kind === 'test_sent' ? 'bg-green-500' : e.kind.startsWith('send_') ? 'bg-red-500' : 'bg-slate-300')} />
                    <div className="text-sm font-medium">{EVENT_LABEL[e.kind] || e.kind}</div>
                    {e.detail && <div className="text-xs text-slate-500">{e.detail}</div>}
                    <div className="text-xs text-slate-400">{new Date(e.created_at + (e.created_at.endsWith('Z') || e.created_at.includes('+') ? '' : 'Z')).toLocaleString()}</div>
                  </li>
                ))}
              </ol>
            </Card>
          )}
        </div>
      </div>
    </div>
  )
}
