import { ArrowRight, Bookmark, FileEdit, MailCheck, MessageSquareReply, Users } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../api'
import Analytics from '../components/Analytics'
import { Avatar, Button, Card, Empty, ErrorBox, PageHeader, ScoreRing, Spinner, StatusBadge } from '../components/ui'
import { useApp } from '../state'

function Stat({ icon: Icon, label, value, hint, to }) {
  const inner = (
    <Card className="p-5 transition hover:border-brand-200 hover:shadow-sm">
      <div className="flex items-center justify-between">
        <span className="text-sm text-slate-500">{label}</span>
        <Icon className="size-4 text-slate-400" />
      </div>
      <div className="mt-2 text-3xl font-semibold tracking-tight">{value}</div>
      {hint && <div className="mt-1 text-xs text-slate-500">{hint}</div>}
    </Card>
  )
  return to ? <Link to={to}>{inner}</Link> : inner
}

export default function Dashboard() {
  const { candidateId, candidate } = useApp()
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const load = () => {
    setError('')
    api.dashboard(candidateId).then(setData).catch((e) => setError(e.message))
  }
  useEffect(load, [candidateId])

  if (error) return <ErrorBox onRetry={load}>{error}</ErrorBox>
  if (!data) return <Spinner label="Loading your overview…" />
  const firstName = candidate.name.split(' ')[0]
  return (
    <div>
      <PageHeader title={`Welcome back, ${firstName}`} subtitle="Here is your outreach at a glance."
        actions={<Link to="/discover"><Button>Discover founders <ArrowRight className="size-4" /></Button></Link>} />

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        <Stat icon={Users} label="Strong matches" value={data.matches} hint={`score ≥ 50 of ${data.total_founders} founders`} to="/discover" />
        <Stat icon={Bookmark} label="Saved founders" value={data.saved} to="/outreach" />
        <Stat icon={FileEdit} label="Email drafts" value={data.drafts} to="/outreach" />
        <Stat icon={MailCheck} label="Test emails sent" value={data.sent} to="/outreach" />
        <Stat icon={MessageSquareReply} label="Replies" value={data.replied} hint={[data.reply_rate != null ? `${data.reply_rate}% reply rate` : 'tracked manually', data.by_status?.meeting ? `${data.by_status.meeting} meeting${data.by_status.meeting > 1 ? 's' : ''} booked` : ''].filter(Boolean).join(' · ')} to="/outreach" />
      </div>

      <Analytics />

      <div className="mt-8 grid gap-6 lg:grid-cols-5">
        <Card className="min-w-0 lg:col-span-3">
          <div className="flex items-center justify-between border-b border-slate-900/[.06] px-5 py-4">
            <h2 className="font-semibold">Top recommended founders</h2>
            <Link to="/discover" className="text-sm font-medium text-brand-600 hover:text-brand-700">View all</Link>
          </div>
          <ul className="divide-y divide-slate-100">
            {data.top_matches.map((m) => (
              <li key={m.founder_id}>
                <Link to={`/founders/${m.founder_id}`} className="flex items-center gap-4 px-5 py-4 hover:bg-white/45">
                  <Avatar name={m.name} />
                  <div className="min-w-0 flex-1">
                    <div className="font-medium">{m.name}</div>
                    <div className="text-sm text-slate-500">{m.role} · {m.startup} · {m.industry}</div>
                    <div className="mt-1 truncate text-xs text-slate-500">{m.reason}</div>
                  </div>
                  <ScoreRing score={m.match_score} size={48} />
                </Link>
              </li>
            ))}
          </ul>
        </Card>

        <Card className="min-w-0 lg:col-span-2">
          <div className="flex items-center justify-between border-b border-slate-900/[.06] px-5 py-4">
            <h2 className="font-semibold">Recent activity</h2>
            <Link to="/outreach" className="text-sm font-medium text-brand-600 hover:text-brand-700">Tracker</Link>
          </div>
          {data.recent.length === 0 ? (
            <div className="p-5">
              <Empty title="No emails yet">Open a founder and click "Generate email" to write your first draft.</Empty>
            </div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {data.recent.map((o) => (
                <li key={o.id}>
                  <Link to={`/compose/${o.founder_id}`} className="flex items-center gap-3 px-5 py-3 hover:bg-white/45">
                    <Avatar name={o.founder.name} size="sm" />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-medium">{o.founder.name}</div>
                      <div className="truncate text-xs text-slate-500">{o.subject || o.founder.startup.name}</div>
                    </div>
                    <StatusBadge status={o.status} />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  )
}
