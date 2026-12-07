import { Bookmark, BookmarkCheck, MapPin, Sparkles, Users } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Avatar, Badge, Button, ScoreRing, StatusBadge, cx, scoreColor } from './ui'

export default function FounderCard({ m, onToggleSave, saving }) {
  const f = m.founder
  const s = f.startup
  const saved = m.outreach?.saved
  return (
    <article className="card offscreen-lazy flex flex-col p-5 transition hover:border-brand-200 hover:shadow-sm">
      <div className="flex items-start gap-4">
        <Avatar name={f.name} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <Link to={`/founders/${f.id}`} className="font-semibold text-ink hover:text-brand-700">{f.name}</Link>
            {m.shared_background.length > 0 && <Badge color="green"><Users className="size-3" />Shared background</Badge>}
            {m.outreach && m.outreach.status !== 'saved' && <StatusBadge status={m.outreach.status} />}
          </div>
          <p className="text-sm text-slate-600">{f.role} · <span className="font-medium text-slate-800">{s.name}</span></p>
          <p className="mt-0.5 flex items-center gap-1 text-xs text-slate-500"><MapPin className="size-3" />{s.location} · {s.stage}</p>
        </div>
        <div className="flex flex-col items-center">
          <ScoreRing score={m.match_score} />
          <span className={cx('mt-1 text-[11px] font-medium', scoreColor(m.match_score).text)}>#{m.rank}</span>
        </div>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-3 text-xs">
        <MiniBar label="Career fit" hint="Skills, role, industry, product similarity and your preferences" value={m.career_fit} />
        <MiniBar label="Personal connection" hint="Shared college, past employer, city or interests" value={m.connection}
          empty="No shared background found" />
      </div>

      <div className="mt-3 flex flex-wrap gap-1.5">
        <Badge color="brand">{s.industry}</Badge>
        {m.matching_skills.slice(0, 4).map((sk) => <Badge key={sk}>{sk}</Badge>)}
      </div>

      <div className="mt-4 flex-1 rounded-xl bg-white/45 p-3">
        <p className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-slate-700"><Sparkles className="size-3.5 text-brand-600" />Why they're relevant to you</p>
        <ul className="space-y-1 text-sm text-slate-600">
          {m.reasons.slice(0, 3).map((r) => <li key={r} className="flex gap-2"><span className="text-brand-500">•</span>{r}</li>)}
        </ul>
      </div>

      <div className="mt-4 flex items-center gap-2">
        <Link to={`/founders/${f.id}`} className="flex-1"><Button variant="secondary" size="sm" className="w-full">View profile</Button></Link>
        <Link to={`/compose/${f.id}`} className="flex-1"><Button size="sm" className="w-full">Generate email</Button></Link>
        <Button variant="ghost" size="sm" loading={saving} onClick={() => onToggleSave(f.id)} aria-label={saved ? 'Unsave' : 'Save'} title={saved ? 'Saved' : 'Save'}>
          {!saving && (saved ? <BookmarkCheck className="size-4 text-brand-600" /> : <Bookmark className="size-4" />)}
        </Button>
      </div>
    </article>
  )
}

function MiniBar({ label, hint, value, empty }) {
  const v = value ?? 0
  return (
    <div title={hint}>
      <div className="mb-1 flex justify-between text-slate-500">
        <span>{label}</span>
        <span className="font-medium text-slate-700">{v ? `${v}%` : '—'}</span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-slate-900/[.05]">
        <div className={cx('h-full rounded-full', scoreColor(v).bg)} style={{ width: `${v}%` }} />
      </div>
      {!v && empty && <div className="mt-1 text-[11px] text-slate-500">{empty}</div>}
    </div>
  )
}
