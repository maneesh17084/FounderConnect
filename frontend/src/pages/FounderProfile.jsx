import { ArrowLeft, Bookmark, BookmarkCheck, Building2, ExternalLink, GraduationCap, Info, Mail, MapPin, RefreshCw, Sparkles, Users } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { api } from '../api'
import { Avatar, Badge, Bar, Button, Card, ErrorBox, ScoreRing, Spinner, StatusBadge, scoreColor } from '../components/ui'
import { useApp } from '../state'

const COMPONENTS = [
  ['skills', 'Technical skills', 35],
  ['common', 'Common ground', 15],
  ['semantic', 'Profile similarity', 15],
  ['industry', 'Industry relevance', 15],
  ['role', 'Role relevance', 10],
  ['location', 'Location preference', 5],
  ['stage', 'Stage preference', 5],
]

const EMAIL_STATUS_COLOR = { published: 'green', mailbox_verified: 'green', domain_valid: 'amber', no_mx: 'red', invalid: 'red', unchecked: 'slate' }

function Section({ title, icon: Icon, children, aside }) {
  return (
    <Card className="p-5">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="flex items-center gap-2 font-semibold">{Icon && <Icon className="size-4 text-brand-600" />}{title}</h2>
        {aside}
      </div>
      {children}
    </Card>
  )
}

function Source({ url }) {
  if (!url) return null
  return (
    <a href={url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs text-brand-600 hover:underline">
      Source: {new URL(url).hostname.replace('www.', '')} <ExternalLink className="size-3" />
    </a>
  )
}

export default function FounderProfile() {
  const { id } = useParams()
  const { candidateId, notify } = useApp()
  const nav = useNavigate()
  const [f, setF] = useState(null)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [checking, setChecking] = useState(false)

  const load = () => {
    setError('')
    api.founder(id, candidateId).then(setF).catch((e) => setError(e.message))
  }
  useEffect(load, [id, candidateId])

  if (error) return <ErrorBox onRetry={load}>{error}</ErrorBox>
  if (!f) return <Spinner label="Loading profile…" />
  const s = f.startup
  const m = f.match
  const saved = f.outreach?.saved

  const toggleSave = async () => {
    setSaving(true)
    try {
      const o = await api.toggleSaved(candidateId, f.id)
      setF({ ...f, outreach: o })
      notify(o.saved ? 'Saved to your outreach list.' : 'Removed from saved.')
    } catch (e) {
      notify(e.message, 'error')
    } finally {
      setSaving(false)
    }
  }
  const recheck = async () => {
    setChecking(true)
    try {
      const contact = await api.recheckEmail(f.id)
      setF({ ...f, contact })
      notify('Email checks re-run.')
    } catch (e) {
      notify(e.message, 'error')
    } finally {
      setChecking(false)
    }
  }

  return (
    <div>
      <button onClick={() => nav(-1)} className="mb-4 inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-800">
        <ArrowLeft className="size-4" /> Back
      </button>

      <Card className="mb-6 p-6">
        <div className="flex flex-wrap items-center gap-5">
          <Avatar name={f.name} size="lg" />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-semibold tracking-tight">{f.name}</h1>
              {f.outreach && f.outreach.status !== 'saved' && <StatusBadge status={f.outreach.status} />}
            </div>
            <p className="text-slate-600">{f.role} · <span className="font-medium text-slate-800">{s.name}</span></p>
            <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-slate-500">
              <span className="inline-flex items-center gap-1"><MapPin className="size-3.5" />{s.location}</span>
              {f.education && <span className="inline-flex items-center gap-1"><GraduationCap className="size-3.5" />{f.education}</span>}
              <Badge color="brand">{s.industry}</Badge>
              <Badge>{s.stage}</Badge>
            </p>
          </div>
          {m && (
            <div className="flex items-center gap-4">
              <div className="text-right">
                <div className={`text-sm font-semibold ${scoreColor(m.match_score).text}`}>{scoreColor(m.match_score).label}</div>
                <div className="text-xs text-slate-500">#{f.rank} of {f.total} founders</div>
              </div>
              <ScoreRing score={m.match_score} size={84} stroke={7} />
            </div>
          )}
        </div>
        <div className="mt-5 flex flex-wrap gap-2 border-t border-slate-900/[.06] pt-5">
          <Link to={`/compose/${f.id}`}><Button icon={Sparkles}>{f.outreach?.body ? 'Open email draft' : 'Generate email'}</Button></Link>
          <Button variant="secondary" loading={saving} onClick={toggleSave} icon={saved ? BookmarkCheck : Bookmark}>
            {saved ? 'Saved' : 'Save founder'}
          </Button>
        </div>
      </Card>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          {m && (
            <Section title="Why you match" icon={Sparkles}>
              {m.common_ground.length > 0 && (
                <div className="mb-3 rounded-xl bg-green-50 p-3">
                  <p className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-green-800"><Users className="size-3.5" />What you have in common</p>
                  <ul className="space-y-1 text-sm text-green-900">{m.common_ground.map((c) => <li key={c}>• {c}</li>)}</ul>
                </div>
              )}
              <ul className="space-y-2 text-sm text-slate-700">
                {m.reasons.filter((r) => !m.common_ground.includes(r)).map((r) => <li key={r} className="flex gap-2"><span className="text-brand-500">✓</span>{r}</li>)}
              </ul>
              {(m.matching_skills.length > 0 || m.related_skills.length > 0) && (
                <div className="mt-4 flex flex-wrap gap-1.5">
                  {m.matching_skills.map((sk) => <Badge key={sk} color="green">{sk}</Badge>)}
                  {m.related_skills.map((sk) => <Badge key={sk} color="amber">{sk}</Badge>)}
                </div>
              )}
            </Section>
          )}

          <Section title="About the founder" icon={Users} aside={<Source url={f.source_url} />}>
            <p className="text-sm leading-relaxed text-slate-700">{f.background}</p>
            <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
              <div><dt className="text-xs text-slate-500">Education</dt><dd>{f.education || <span className="text-slate-500">Not stated in source</span>}</dd></div>
              <div><dt className="text-xs text-slate-500">Previously</dt><dd>{f.previous_companies.join(', ') || <span className="text-slate-500">Not stated in source</span>}</dd></div>
            </dl>
            {f.cofounders?.length > 0 && (
              <div className="mt-4 border-t border-slate-900/[.06] pt-3 text-sm">
                <span className="text-xs text-slate-500">Co-founders: </span>
                {f.cofounders.map((c, i) => (
                  <span key={c.id}>{i > 0 && ', '}<Link to={`/founders/${c.id}`} className="text-brand-600 hover:underline">{c.name}</Link></span>
                ))}
              </div>
            )}
          </Section>

          <Section title="About the company" icon={Building2} aside={<Source url={s.source_url} />}>
            <p className="text-sm leading-relaxed text-slate-700">{s.description}</p>
            <div className="mt-3 flex flex-wrap gap-1.5">{s.tags.map((t) => <Badge key={t}>{t}</Badge>)}</div>
            <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-3">
              <div><dt className="text-xs text-slate-500">Founded</dt><dd>{s.founded}</dd></div>
              <div><dt className="text-xs text-slate-500">Stage</dt><dd>{s.stage}</dd></div>
              <div><dt className="text-xs text-slate-500">Website</dt><dd><a className="text-brand-600 hover:underline" href={s.website} target="_blank" rel="noreferrer">{s.domain}</a></dd></div>
            </dl>
            <div className="mt-4 rounded-xl bg-white/45 p-3 text-sm">
              <p className="text-xs font-semibold text-slate-700">Why it's in our database</p>
              <p className="text-slate-600">{s.selection_reason}</p>
            </div>
            <div className="mt-4">
              <p className="mb-1.5 flex items-center gap-1 text-xs text-slate-500"><Info className="size-3" />Skills & roles inferred from the product domain (not from job posts)</p>
              <div className="flex flex-wrap gap-1.5">
                {s.skills.map((sk) => <Badge key={sk} color={m?.matching_skills.includes(sk) ? 'green' : 'slate'}>{sk}</Badge>)}
              </div>
              <p className="mt-2 text-xs text-slate-500">Typical roles: {s.roles.join(', ')}</p>
            </div>
          </Section>
        </div>

        <div className="space-y-6">
          {m && (
            <Section title="Match breakdown">
              <div className="space-y-3">
                {COMPONENTS.map(([k, label, w]) => (
                  <div key={k}>
                    <div className="mb-1 flex justify-between text-xs">
                      <span className="text-slate-600">{label} <span className="text-slate-500">({w}%)</span></span>
                      <span className="font-medium">{m.components[k] == null ? <span className="text-slate-500">n/a</span> : m.components[k]}</span>
                    </div>
                    <Bar value={m.components[k]} />
                  </div>
                ))}
              </div>
              <p className="mt-4 text-xs text-slate-500">
                Evidence completeness: <span className="font-medium text-slate-700">{m.evidence}%</span>. Components marked n/a (no preference set) are excluded and the other weights rescaled.
              </p>
            </Section>
          )}

          <Section title="Contact information" icon={Mail}
            aside={<button onClick={recheck} disabled={checking} className="inline-flex items-center gap-1 text-xs text-brand-600 hover:underline disabled:opacity-50">
              <RefreshCw className={`size-3 ${checking ? 'animate-spin' : ''}`} />Re-check</button>}>
            <Badge color={EMAIL_STATUS_COLOR[f.contact.status]}>{f.contact.status_label}</Badge>
            {f.contact.best_guess && (
              <div className="mt-3">
                <p className="text-xs text-slate-500">Most likely address (pattern guess)</p>
                <p className="font-mono text-sm">{f.contact.best_guess}</p>
              </div>
            )}
            <dl className="mt-3 space-y-1 text-xs">
              {f.contact.source_label && <div className="flex gap-2"><dt className="w-16 shrink-0 text-slate-500">Source</dt><dd className="text-slate-700">{f.contact.source_label}</dd></div>}
              {f.contact.method && <div className="flex gap-2"><dt className="w-16 shrink-0 text-slate-500">Method</dt><dd className="text-slate-700">{f.contact.method}</dd></div>}
              <div className="flex gap-2"><dt className="w-16 shrink-0 text-slate-500">Checked</dt><dd className="text-slate-700">{f.contact.checked_at ? new Date(f.contact.checked_at).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : 'not yet'}</dd></div>
            </dl>
            {f.contact.mx_hosts.length > 0 && (
              <p className="mt-2 text-xs text-slate-500">Mail servers: <span className="font-mono">{f.contact.mx_hosts.slice(0, 2).join(', ')}</span></p>
            )}
            <p className="mt-2 text-xs leading-relaxed text-slate-500">{f.contact.notes}</p>
            {f.contact.candidates.length > 1 && (
              <details className="mt-2 text-xs text-slate-600">
                <summary className="cursor-pointer text-slate-500">Other candidate patterns ({f.contact.candidates.length - 1})</summary>
                <ul className="mt-1 space-y-0.5 font-mono">{f.contact.candidates.slice(1).map((c) => <li key={c.email}>{c.email}</li>)}</ul>
              </details>
            )}
            <p className="mt-3 rounded-xl bg-amber-50 p-2 text-xs text-amber-800">
              Assignment mode: emails are never sent to this address, only to your test inbox.
            </p>
          </Section>
        </div>
      </div>
    </div>
  )
}
