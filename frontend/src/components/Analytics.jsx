import { BarChart3 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { api } from '../api'
import { Card, cx } from './ui'
import { useApp } from '../state'

const RANGES = [[7, '7 days'], [30, '30 days'], [90, '90 days'], [0, 'All time']]

const fmtDay = (iso, bucket) => {
  const d = new Date(`${iso}T00:00:00`)
  const s = d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' })
  return bucket === 'week' ? `Week of ${s}` : s
}

function Tile({ label, value, hint }) {
  return (
    <div className="rounded-xl bg-white/45 px-4 py-3">
      <div className="text-xs text-slate-500">{label}</div>
      <div className="text-2xl font-semibold tracking-tight text-ink">{value}</div>
      {hint && <div className="text-[11px] text-slate-500">{hint}</div>}
    </div>
  )
}

// Sends, replies and meetings over a chosen range. One bar series (emails sent);
// replies and meetings for each period are in the hover tooltip and the table.
export default function Analytics() {
  const { candidateId } = useApp()
  const [days, setDays] = useState(30)
  const [data, setData] = useState(null)
  const [hover, setHover] = useState(null)
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  // A quick switch between ranges must not let a slower, older answer replace the newer range's numbers.
  useEffect(() => {
    let current = true
    setFailed(false)
    api.analytics(candidateId, days)
      .then((d) => { if (current) setData(d) })
      .catch(() => { if (current) setFailed(true) })
    return () => { current = false }
  }, [candidateId, days, attempt])

  const t = data?.totals
  const series = data?.series || []
  const max = Math.max(1, ...series.map((d) => d.sent))
  const ticks = max <= 4 ? Array.from({ length: max + 1 }, (_, i) => i) : [0, Math.round(max / 2), max]
  const H = 140
  const labelEvery = Math.ceil(series.length / 6)

  return (
    <Card className="mt-8 p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 font-semibold"><BarChart3 className="size-4 text-brand-600" />Outreach analytics</h2>
        <div className="inline-flex rounded-full bg-slate-900/[.06] p-1" role="group" aria-label="Date range">
          {RANGES.map(([d, label]) => (
            <button key={d} onClick={() => setDays(d)} aria-pressed={days === d}
              className={cx('rounded-full px-3 py-1 text-xs font-medium transition', days === d ? 'bg-white text-brand-700 shadow-[0_1px_0_rgb(255_255_255),0_2px_8px_-2px_rgb(15_31_29/.2)]' : 'text-slate-600 hover:text-slate-900')}>
              {label}
            </button>
          ))}
        </div>
      </div>
      {failed ? <p className="text-sm text-red-600">Couldn’t load analytics.{' '}
          <button className="font-medium text-brand-600" onClick={() => setAttempt((n) => n + 1)}>Try again</button></p>
        : !t ? <p className="text-sm text-slate-500">Loading…</p> : (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
            <Tile label="Emails sent" value={t.emails_sent} hint="first emails, follow-ups, thank-yous" />
            <Tile label="Founders contacted" value={t.founders_contacted} />
            <Tile label="Replies" value={t.replies} hint={t.reply_rate != null ? `${t.reply_rate}% reply rate` : '—'} />
            <Tile label="Meetings booked" value={t.meetings} hint={t.meeting_rate != null ? `${t.meeting_rate}% of contacted` : '—'} />
            <Tile label="Drafts written" value={t.drafts} />
          </div>

          <div className="mt-5">
            <div className="mb-2 text-xs font-medium text-slate-600">Emails sent per {data.bucket}</div>
            <div className="relative flex" style={{ height: H + 24 }}>
              {/* y-axis */}
              <div className="relative w-6 shrink-0 text-[10px] text-slate-500" aria-hidden="true">
                {ticks.map((v) => (
                  <span key={v} className="absolute right-1 -translate-y-1/2" style={{ top: H - (v / max) * H }}>{v}</span>
                ))}
              </div>
              <div className="relative flex-1">
                {ticks.map((v) => (
                  <div key={v} className="absolute inset-x-0 border-t border-slate-900/[.06]" style={{ top: H - (v / max) * H }} aria-hidden="true" />
                ))}
                <div className="absolute inset-x-0 top-0 flex items-end gap-[2px]" style={{ height: H }}>
                  {series.map((d, i) => (
                    <div key={d.start} className="group relative flex h-full flex-1 items-end justify-center"
                      onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)}>
                      <div className={cx('w-full max-w-6 rounded-t-[4px]', d.sent ? 'bg-brand-600' : '', hover === i && 'bg-brand-700')}
                        style={{ height: d.sent ? Math.max(3, (d.sent / max) * H) : 0 }} />
                      {hover === i && (
                        <div className="pointer-events-none absolute bottom-full z-10 mb-1 w-max rounded-md border border-slate-900/10 bg-white/60 px-2.5 py-1.5 text-xs shadow-md">
                          <div className="font-medium text-ink">{fmtDay(d.start, data.bucket)}</div>
                          <div className="text-slate-600">{d.sent} sent · {d.replies} replies · {d.meetings} meetings</div>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
                <div className="absolute inset-x-0 flex gap-[2px] text-[10px] text-slate-500" style={{ top: H + 6 }} aria-hidden="true">
                  {series.map((d, i) => (
                    <div key={d.start} className="flex flex-1 justify-center overflow-visible whitespace-nowrap">{i % labelEvery === 0 ? fmtDay(d.start, 'day') : ''}</div>
                  ))}
                </div>
              </div>
            </div>
            {t.emails_sent === 0 && <p className="mt-1 text-xs text-slate-500">No emails sent in this range yet.</p>}
            <table className="sr-only">
              <caption>Emails sent, replies and meetings per {data.bucket}</caption>
              <thead><tr><th>Period</th><th>Sent</th><th>Replies</th><th>Meetings</th></tr></thead>
              <tbody>{series.map((d) => <tr key={d.start}><td>{fmtDay(d.start, data.bucket)}</td><td>{d.sent}</td><td>{d.replies}</td><td>{d.meetings}</td></tr>)}</tbody>
            </table>
          </div>
        </>
      )}
    </Card>
  )
}
