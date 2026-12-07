import { Clock, Columns3, Download, Inbox, Paperclip, RefreshCw, Rows3, Search, Send, Sparkles, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { api } from '../api'
import { matchesWords } from '../search'
import BatchDraft from '../components/BatchDraft'
import { Avatar, Badge, Button, Card, Empty, ErrorBox, PageHeader, STATUS, Spinner, cx } from '../components/ui'
import { useApp } from '../state'
import Select from '../components/Select'

const AFTER_SEND = ['test_sent', 'follow_up', 'replied', 'meeting', 'no_response', 'closed']
const BEFORE_SEND = ['saved', 'draft', 'closed']
const ORDER = ['saved', 'draft', 'test_sent', 'follow_up', 'replied', 'meeting', 'no_response', 'closed']

const fmt = (iso) => (iso ? new Date(iso + (iso.endsWith('Z') || iso.includes('+') ? '' : 'Z')).toLocaleDateString(undefined, { day: 'numeric', month: 'short' }) : '—')

function Pipeline() {
  const { candidateId, notify } = useApp()
  const [rows, setRows] = useState(null)
  const [error, setError] = useState('')
  const [filter, setFilter] = useState('')
  const [q, setQ] = useState('')
  const [params] = useSearchParams()
  const [view, setView] = useState(params.get('view') === 'board' ? 'board' : 'table')
  const [batch, setBatch] = useState(null)
  const load = () => api.outreach(candidateId).then(setRows).catch((e) => setError(e.message))
  useEffect(() => { load() }, [candidateId]) // eslint-disable-line react-hooks/exhaustive-deps

  const change = async (o, status) => {
    if (status === o.status) return
    let note = ''
    if (status === 'replied') note = window.prompt('Optional: note about the reply', '') || ''
    if (status === 'meeting') note = window.prompt('Optional: when is the meeting / coffee chat?', '') || ''
    try {
      const u = await api.setStatus(o.id, status, note)
      setRows((r) => r.map((x) => (x.id === o.id ? { ...x, ...u } : x)))
      notify(`Marked as ${STATUS[status].label}.`)
    } catch (e) {
      notify(e.message, 'error')
    }
  }
  const remove = async (o) => {
    if (!window.confirm(`Remove ${o.founder.name} from your outreach list? The draft will be deleted.`)) return
    await api.deleteOutreach(o.id)
    setRows((r) => r.filter((x) => x.id !== o.id))
  }

  if (error) return <ErrorBox onRetry={load}>{error}</ErrorBox>
  if (!rows) return <Spinner label="Loading outreach…" />
  if (!rows.length)
    return (
      <Empty icon={Send} title="Nothing tracked yet" action={<Link to="/discover"><Button>Discover founders</Button></Link>}>
        Save a founder or generate an email and it will appear here.
      </Empty>
    )

  const counts = Object.fromEntries(ORDER.map((s) => [s, rows.filter((r) => r.status === s).length]))
  const shown = rows.filter((r) => (!filter || r.status === filter) &&
    matchesWords([r.founder.name, r.founder.startup.name, r.subject, r.notes].join(' '), q))
  const statusSelect = (o, cls = '') => (
    <>
      <Select id={`st-${view}-${o.id}`} label={`Status for ${o.founder.name}`} size="sm" className={cls} value={o.status}
        onChange={(v) => change(o, v)} menuWidth={190}
        options={(o.sent_at ? AFTER_SEND : BEFORE_SEND).map((s) => ({ value: s, label: STATUS[s].label, dot: STATUS[s].color }))} />
    </>
  )
  const undrafted = rows.filter((r) => r.saved && !r.body)
  const exportCsv = () => api.exportOutreach(candidateId).catch((e) => notify(e.message, 'error'))
  return (
    <div>
      <div className="mb-4 grid grid-cols-4 gap-3 lg:grid-cols-8">
        {ORDER.map((s) => (
          <button key={s} onClick={() => setFilter(filter === s ? '' : s)}
            className={cx('card px-4 py-3 text-left transition', filter === s ? 'border-brand-500 ring-2 ring-brand-100' : 'hover:border-slate-900/15')}>
            <div className="text-xs text-slate-500">{STATUS[s].label}</div>
            <div className="text-2xl font-semibold">{counts[s]}</div>
          </button>
        ))}
      </div>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <label className="relative min-w-56 flex-1 sm:max-w-xs">
          <span className="sr-only">Search outreach</span>
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
          <input className="input pl-9" placeholder="Search founder, company, subject, notes" value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
        <div className="flex-1" />
        <div className="inline-flex rounded-full bg-slate-900/[.06] p-1" role="group" aria-label="View">
          <button onClick={() => setView('table')} aria-pressed={view === 'table'} className={cx('flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-medium transition', view === 'table' ? 'bg-white text-brand-700 shadow-[0_1px_0_rgb(255_255_255),0_2px_8px_-2px_rgb(15_31_29/.2)]' : 'text-slate-500')}><Rows3 className="size-3.5" />Table</button>
          <button onClick={() => setView('board')} aria-pressed={view === 'board'} className={cx('flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-medium transition', view === 'board' ? 'bg-white text-brand-700 shadow-[0_1px_0_rgb(255_255_255),0_2px_8px_-2px_rgb(15_31_29/.2)]' : 'text-slate-500')}><Columns3 className="size-3.5" />Board</button>
        </div>
        {undrafted.length > 0 && (
          <Button size="sm" icon={Sparkles} onClick={() => setBatch(undrafted.slice(0, 20).map((o) => ({ id: o.founder_id, name: o.founder.name, startup: o.founder.startup.name })))}>
            Draft emails for {Math.min(20, undrafted.length)} saved
          </Button>
        )}
        <Button variant="secondary" size="sm" icon={Download} onClick={exportCsv}>Export CSV</Button>
      </div>
      {batch && <BatchDraft founders={batch} onClose={() => { setBatch(null); load() }} onDone={load} />}
      {shown.length === 0 && <p className="py-10 text-center text-sm text-slate-500">No outreach matches {q.trim() ? 'your search' : 'this status'}{q.trim() && filter ? ' and status' : ''}.{' '}
        <button className="font-medium text-brand-600" onClick={() => { setQ(''); setFilter('') }}>Show all</button></p>}
      {view === 'board' && shown.length > 0 && (
        <div className="flex gap-3 overflow-x-auto pb-2">
          {ORDER.filter((st) => !filter || st === filter).map((st) => {
            const col = shown.filter((r) => r.status === st)
            return (
              <div key={st} className="w-52 shrink-0 rounded-2xl bg-white/40 p-2">
                <div className="mb-2 flex items-center justify-between px-1 text-xs font-semibold text-slate-600">
                  {STATUS[st].label}<span className="rounded-full bg-white/60 px-2 text-slate-500">{col.length}</span>
                </div>
                <div className="space-y-2">
                  {col.map((o) => (
                    <div key={o.id} className="card p-3">
                      <Link to={`/compose/${o.founder_id}`} className="block">
                        <div className="text-sm font-medium hover:text-brand-700">{o.founder.name}</div>
                        <div className="text-xs text-slate-500">{o.founder.startup.name} · {o.match_score}%</div>
                      </Link>
                      {o.follow_up_due && <div className="mt-1"><Badge color="violet"><Clock className="size-3" />Follow-up due</Badge></div>}
                      <div className="mt-2">{statusSelect(o, 'w-full')}</div>
                    </div>
                  ))}
                </div>
              </div>
            )
          })}
        </div>
      )}
      {view === 'table' && shown.length > 0 && <Card className="overflow-x-auto">
        <table className="w-full min-w-[720px] text-sm">
          <thead className="border-b border-slate-900/10 bg-white/45 text-left text-xs uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-4 py-3 font-medium">Founder</th>
              <th className="px-4 py-3 font-medium">Match</th>
              <th className="px-4 py-3 font-medium">Subject</th>
              <th className="px-4 py-3 font-medium">Status</th>
              <th className="px-4 py-3 font-medium">Sent</th>
              <th className="px-4 py-3" />
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {shown.map((o) => (
              <tr key={o.id} className="hover:bg-white/30">
                <td className="px-4 py-3">
                  <Link to={`/founders/${o.founder_id}`} className="flex items-center gap-3">
                    <Avatar name={o.founder.name} size="sm" />
                    <div>
                      <div className="font-medium">{o.founder.name}</div>
                      <div className="text-xs text-slate-500">{o.founder.startup.name}</div>
                    </div>
                  </Link>
                </td>
                <td className="px-4 py-3 font-medium">{o.match_score}%</td>
                <td className="max-w-60 px-4 py-3">
                  {o.subject ? <Link to={`/compose/${o.founder_id}`} className="line-clamp-1 text-slate-700 hover:text-brand-700">{o.subject}</Link>
                    : <Link to={`/compose/${o.founder_id}`} className="text-brand-600 hover:underline">Write email</Link>}
                  {o.notes && <div className="line-clamp-1 text-xs text-slate-500">{o.notes}</div>}
                </td>
                <td className="px-4 py-3">
                  <div className="flex items-center gap-2">
                    {statusSelect(o, 'w-40')}
                    {o.follow_up_due && <Badge color="violet"><Clock className="size-3" />Follow-up due</Badge>}
                  </div>
                </td>
                <td className="px-4 py-3 text-slate-500">{fmt(o.sent_at)}</td>
                <td className="px-4 py-3 text-right">
                  <button onClick={() => remove(o)} className="text-slate-400 hover:text-red-600" aria-label={`Remove ${o.founder.name}`}><Trash2 className="size-4" /></button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>}
      <p className="mt-3 text-xs text-slate-500">
        "Test sent" is set only after the SMTP server accepts the message. Replies are tracked manually here since the assignment forbids emailing real founders; in production this would read the inbox (IMAP or Gmail API).
      </p>
    </div>
  )
}

function TestInbox() {
  const { status } = useApp()
  const [msgs, setMsgs] = useState(null)
  const [open, setOpen] = useState(null)
  const load = () => api.devInbox().then((m) => { setMsgs(m); setOpen((o) => o || m[0]?.id) }).catch(() => setMsgs([]))
  useEffect(() => { load() }, [])
  const state = status?.smtp?.dev_inbox
  if (!msgs) return <Spinner />
  if (state === 'disabled')
    return <Empty icon={Inbox} title="External SMTP configured">Test emails are delivered to {status.test_recipient}. Check that inbox.</Empty>
  if (state === 'external')
    return <Empty icon={Inbox} title="Using Mailpit">Another SMTP catcher is running on port {status.smtp.port}. Open <a className="text-brand-600 underline" href="http://localhost:8025" target="_blank" rel="noreferrer">localhost:8025</a> to see your test emails.</Empty>
  if (!msgs.length) return <Empty icon={Inbox} title="Test inbox is empty">Emails you send from the composer land here. They are never delivered to a real address.</Empty>
  const cur = msgs.find((m) => m.id === open) || msgs[0]
  return (
    <div className="grid gap-4 lg:grid-cols-5">
      <Card className="divide-y divide-slate-100 lg:col-span-2">
        <div className="flex items-center justify-between px-4 py-3 text-sm">
          <span className="font-medium">{msgs.length} message{msgs.length !== 1 && 's'}</span>
          <button onClick={load} className="text-slate-500 hover:text-slate-800" aria-label="Refresh"><RefreshCw className="size-4" /></button>
        </div>
        {msgs.map((m) => (
          <button key={m.id} onClick={() => setOpen(m.id)} className={cx('block w-full px-4 py-3 text-left', cur.id === m.id ? 'bg-brand-50' : 'hover:bg-white/45')}>
            <div className="line-clamp-1 text-sm font-medium">{m.subject}</div>
            <div className="flex items-center gap-1 text-xs text-slate-500">{m.attachments?.length > 0 && <Paperclip className="size-3" />}to {m.to} · {m.date}</div>
          </button>
        ))}
      </Card>
      <Card className="p-5 lg:col-span-3">
        <div className="border-b border-slate-900/[.06] pb-3 text-sm">
          <div className="font-semibold">{cur.subject}</div>
          <div className="text-xs text-slate-500">From {cur.from} → {cur.to}</div>
          <div className="text-xs text-slate-500">{cur.date}</div>
        </div>
        <pre className="mt-4 whitespace-pre-wrap font-sans text-sm leading-relaxed text-slate-700">{cur.body}</pre>
        {cur.attachments?.length > 0 && (
          <div className="mt-4 flex flex-wrap gap-2 border-t border-slate-900/[.06] pt-3">
            {cur.attachments.map((a) => (
              <span key={a.filename} className="inline-flex items-center gap-2 rounded-md border border-slate-900/10 bg-white/45 px-2.5 py-1.5 text-xs">
                <Paperclip className="size-3.5 text-slate-500" />{a.filename}<span className="text-slate-500">{(a.size / 1024).toFixed(0)} KB</span>
              </span>
            ))}
          </div>
        )}
      </Card>
    </div>
  )
}

export default function Outreach() {
  const [params, setParams] = useSearchParams()
  const tab = params.get('tab') || 'pipeline'
  return (
    <div>
      <PageHeader title="Outreach activity" subtitle="Who you contacted and what happened next." />
      <div className="mb-6 flex gap-1 border-b border-slate-900/10" role="tablist">
        {[['pipeline', 'Pipeline', Send], ['inbox', 'Test inbox', Inbox]].map(([k, label, Icon]) => (
          <button key={k} role="tab" aria-selected={tab === k} onClick={() => setParams(k === 'pipeline' ? {} : { tab: k })}
            className={cx('-mb-px flex items-center gap-2 border-b-2 px-4 py-2 text-sm font-medium', tab === k ? 'border-brand-600 text-brand-700' : 'border-transparent text-slate-500 hover:text-slate-800')}>
            <Icon className="size-4" />{label}
          </button>
        ))}
      </div>
      {tab === 'pipeline' ? <Pipeline /> : <TestInbox />}
    </div>
  )
}
