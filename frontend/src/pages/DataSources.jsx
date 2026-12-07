import { CheckCircle2, ExternalLink, Search } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../api'
import { matchesWords } from '../search'
import { Badge, Card, ErrorBox, PageHeader, Spinner } from '../components/ui'
import { useApp } from '../state'

const day = (iso) => (iso ? new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : 'not recorded')

const STEPS = [
  ['Official domain', 'Taken from the sourced company website in our dataset.'],
  ['Candidate addresses', 'Common founder patterns: first@, first.last@, firstlast@, flast@ …'],
  ['Syntax check', 'RFC validation with email-validator.'],
  ['Domain check', 'Live DNS MX lookup: does the domain accept mail, and which provider hosts it?'],
  ['Mailbox check', (g, n) => `Not run here: probing from a home IP is unreliable (port 25 is usually blocked) and pings real people’s inboxes. ${g} of ${n} domains use Google Workspace, which rejects unknown mailboxes, so a paid verifier (~$2–8 per 1,000) can confirm them in production.`],
]
const shortProvider = (p) => (p || 'Unknown').replace(/ \(.*\)$/, '')

export default function DataSources() {
  const [founders, setFounders] = useState(null)
  const [error, setError] = useState('')
  const [q, setQ] = useState('')
  const { status } = useApp()
  useEffect(() => { api.founders().then(setFounders).catch((e) => setError(e.message)) }, [])

  const startups = useMemo(() => {
    if (!founders) return []
    const map = new Map()
    founders.forEach((f) => {
      const s = map.get(f.startup.id) || { ...f.startup, founders: [] }
      s.founders.push(f)
      map.set(f.startup.id, s)
    })
    return [...map.values()].filter((s) => matchesWords(
      [s.name, s.industry, s.location, s.stage, ...(s.tags || []), ...s.founders.flatMap((f) => [f.name, f.role])].join(' '), q))
  }, [founders, q])

  if (error) return <ErrorBox>{error}</ErrorBox>
  if (!founders) return <Spinner label="Loading dataset…" />
  const statusCounts = founders.reduce((a, f) => ({ ...a, [f.contact.status_label]: (a[f.contact.status_label] || 0) + 1 }), {})
  // One vote per company domain, classified by its primary MX host (backend mail_provider).
  const domainProvider = new Map(founders.map((f) => [f.startup.domain, shortProvider(f.contact.provider)]))
  const providerCounts = [...domainProvider.values()].reduce((a, p) => ({ ...a, [p]: (a[p] || 0) + 1 }), {})
  const providers = Object.entries(providerCounts).sort((a, b) => b[1] - a[1])

  return (
    <div>
      <PageHeader title="Data & sources" subtitle="The startup and founder database the tool recommends from, with a public source for every fact." />
      <p className="-mt-3 mb-6 flex flex-wrap gap-x-6 gap-y-1 text-xs text-slate-500">
        <span><CheckCircle2 className="mr-1 inline size-3.5 text-green-600" />Sources last verified: <span className="font-medium text-slate-700">{day(status?.data?.sources_checked_at)}</span> (every URL resolves, every founder is named in their source)</span>
        <span><CheckCircle2 className="mr-1 inline size-3.5 text-green-600" />Mail domains last checked: <span className="font-medium text-slate-700">{day(status?.data?.emails_checked_at)}</span></span>
      </p>

      <div className="mb-6 grid gap-4 md:grid-cols-3">
        <Card className="p-5"><div className="text-sm text-slate-500">Startups</div><div className="text-3xl font-semibold">{new Set(founders.map((f) => f.startup.id)).size}</div><div className="text-xs text-slate-500">Indian startups, hand-picked</div></Card>
        <Card className="p-5"><div className="text-sm text-slate-500">Founders</div><div className="text-3xl font-semibold">{founders.length}</div><div className="text-xs text-slate-500">every one with a source link</div></Card>
        <Card className="p-5">
          <div className="text-sm text-slate-500">Email pipeline results</div>
          {Object.entries(statusCounts).map(([k, v]) => <div key={k} className="mt-1 text-sm"><span className="font-semibold">{v}</span> · {k}</div>)}
          <div className="mt-1 text-xs text-slate-500">Mail providers (by domain): {providers.map(([p, n]) => `${p} (${n})`).join(' · ')}</div>
        </Card>
      </div>

      <Card className="mb-6 p-5">
        <h2 className="mb-3 font-semibold">How founder emails are found and checked</h2>
        <ol className="grid gap-3 md:grid-cols-5">
          {STEPS.map(([t, d], i) => (
            <li key={t} className="rounded-xl bg-white/45 p-3">
              <div className="flex items-center gap-2 text-sm font-medium"><span className="flex size-5 items-center justify-center rounded-full bg-brand-600 text-[11px] text-white">{i + 1}</span>{t}</div>
              <p className="mt-1 text-xs text-slate-600">{typeof d === 'function' ? d(providerCounts['Google Workspace'] || 0, domainProvider.size) : d}</p>
            </li>
          ))}
        </ol>
      </Card>

      <div className="relative mb-4 max-w-sm">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
        <input className="input pl-9" placeholder="Filter startups or founders" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Filter" />
      </div>

      <div className="space-y-3">
        {startups.map((s) => (
          <Card key={s.id} className="offscreen-lazy p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-semibold">{s.name}</h3>
                  <Badge color="brand">{s.industry}</Badge><Badge>{s.stage}</Badge>
                  <span className="text-xs text-slate-500">{s.location} · founded {s.founded}</span>
                </div>
                <p className="mt-1 max-w-3xl text-sm text-slate-600">{s.description}</p>
                <p className="mt-1 text-xs text-slate-500"><span className="font-medium">Why I'd want to work here:</span> {s.selection_reason}</p>
              </div>
              <a href={s.source_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs text-brand-600 hover:underline">Source <ExternalLink className="size-3" /></a>
            </div>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full min-w-[560px] text-sm">
                <caption className="sr-only">Founders of {s.name}, their education and email-finding result</caption>
                <thead>
                  <tr className="text-left text-[11px] font-medium uppercase tracking-wide text-slate-500">
                    <th scope="col" className="pb-1 pr-4 font-medium">Founder</th>
                    <th scope="col" className="pb-1 pr-4 font-medium">Education</th>
                    <th scope="col" className="pb-1 pr-4 font-medium">Best-guess email</th>
                    <th scope="col" className="pb-1 text-right font-medium">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {s.founders.map((f) => (
                    <tr key={f.id}>
                      <td className="py-2 pr-4"><Link to={`/founders/${f.id}`} className="font-medium hover:text-brand-700">{f.name}</Link><div className="text-xs text-slate-500">{f.role}</div></td>
                      <td className="py-2 pr-4 text-xs text-slate-600">{f.education || <span className="text-slate-500">education not in source</span>}</td>
                      <td className="py-2 pr-4 font-mono text-xs">{f.contact.best_guess}</td>
                      <td className="py-2 text-right"><Badge color={f.contact.status === 'domain_valid' ? 'amber' : 'slate'}><CheckCircle2 className="size-3" />{f.contact.status_label}</Badge></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        ))}
      </div>
    </div>
  )
}
