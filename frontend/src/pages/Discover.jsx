import { Search, SlidersHorizontal, UserX } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { api } from '../api'
import FounderCard from '../components/FounderCard'
import { INDUSTRIES } from '../components/PreferencesForm'
import { Button, Empty, ErrorBox, PageHeader, Spinner } from '../components/ui'
import { useApp } from '../state'

const LOCATIONS = ['Bengaluru', 'Mumbai', 'Gurugram', 'Noida', 'Hyderabad', 'Chennai']
const STAGES = ['Early-stage', 'Growth', 'Late-stage']

function useDebounced(value, ms = 250) {
  const [v, setV] = useState(value)
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms)
    return () => clearTimeout(t)
  }, [value, ms])
  return v
}

export default function Discover() {
  const { candidateId, notify, status } = useApp()
  const [q, setQ] = useState('')
  const [industry, setIndustry] = useState('')
  const [location, setLocation] = useState('')
  const [minScore, setMinScore] = useState(0)
  const [savedOnly, setSavedOnly] = useState(false)
  const [stage, setStage] = useState('')
  const [sharedOnly, setSharedOnly] = useState(false)
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(null)
  const dq = useDebounced(q)

  const params = useMemo(() => ({ q: dq, industry, location, stage, min_score: minScore || '', saved_only: savedOnly || '',
    shared_only: sharedOnly || '' }), [dq, industry, location, stage, minScore, savedOnly, sharedOnly])

  const load = () => {
    setError('')
    api.matches(candidateId, params).then(setData).catch((e) => setError(e.message))
  }
  useEffect(load, [candidateId, params])

  const toggleSave = async (fid) => {
    setSaving(fid)
    try {
      const o = await api.toggleSaved(candidateId, fid)
      setData((d) => ({ ...d, results: d.results.map((r) => (r.founder_id === fid ? { ...r, outreach: { id: o.id, status: o.status, saved: o.saved } } : r)) }))
      notify(o.saved ? 'Founder saved to your outreach list.' : 'Removed from saved.')
    } catch (e) {
      notify(e.message, 'error')
    } finally {
      setSaving(null)
    }
  }

  const reset = () => { setQ(''); setIndustry(''); setLocation(''); setStage(''); setMinScore(0); setSavedOnly(false); setSharedOnly(false) }
  const filtered = q || industry || location || stage || minScore || savedOnly || sharedOnly

  return (
    <div>
      <PageHeader title="Discover founders" subtitle={`Personalised recommendations based on your profile · ranked with ${status?.semantic_method || 'hybrid scoring'}`} />

      <div className="card mb-6 p-4">
        <div className="grid gap-3 md:grid-cols-12">
          <label className="relative md:col-span-3">
            <span className="sr-only">Search</span>
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
            <input className="input pl-9" placeholder="Search founder, company or topic" value={q} onChange={(e) => setQ(e.target.value)} />
          </label>
          <label className="md:col-span-2">
            <span className="sr-only">Industry</span>
            <select className="input" value={industry} onChange={(e) => setIndustry(e.target.value)}>
              <option value="">All industries</option>
              {INDUSTRIES.map((i) => <option key={i}>{i}</option>)}
            </select>
          </label>
          <label className="md:col-span-2">
            <span className="sr-only">Location</span>
            <select className="input" value={location} onChange={(e) => setLocation(e.target.value)}>
              <option value="">All locations</option>
              {LOCATIONS.map((l) => <option key={l}>{l}</option>)}
            </select>
          </label>
          <label className="md:col-span-2">
            <span className="sr-only">Stage</span>
            <select className="input" value={stage} onChange={(e) => setStage(e.target.value)}>
              <option value="">All stages</option>
              {STAGES.map((st) => <option key={st}>{st}</option>)}
            </select>
          </label>
          <label className="md:col-span-3">
            <span className="sr-only">Minimum match score</span>
            <select className="input" value={minScore} onChange={(e) => setMinScore(Number(e.target.value))}>
              <option value={0}>All match scores</option>
              <option value={75}>High match (75%+)</option>
              <option value={55}>Good match (55%+)</option>
              <option value={35}>Partial match (35%+)</option>
            </select>
          </label>
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-sm">
          <div className="flex flex-wrap items-center gap-4">
            <label className="flex items-center gap-2 text-slate-600">
              <input type="checkbox" className="size-4 accent-brand-600" checked={sharedOnly} onChange={(e) => setSharedOnly(e.target.checked)} />
              Shared college or employer only
            </label>
            <label className="flex items-center gap-2 text-slate-600">
              <input type="checkbox" className="size-4 accent-brand-600" checked={savedOnly} onChange={(e) => setSavedOnly(e.target.checked)} />
              Saved founders only
            </label>
          </div>
          {data && (
            <span className="flex items-center gap-2 text-slate-500">
              <SlidersHorizontal className="size-4" />
              {data.count} of {data.total} founders · sorted by relevance
              {filtered && <button className="font-medium text-brand-600" onClick={reset}>Clear filters</button>}
            </span>
          )}
        </div>
      </div>

      <ErrorBox onRetry={load}>{error}</ErrorBox>
      {!data && !error && <Spinner label="Finding relevant founders…" />}
      {data && data.results.length === 0 && (
        <Empty icon={UserX} title="No founders match your filters" action={<Button variant="secondary" onClick={reset}>Clear filters</Button>}>
          Try a broader search or lower the minimum match score.
        </Empty>
      )}
      {data && data.results.length > 0 && (
        <div className="grid gap-4 md:grid-cols-2">
          {data.results.map((m) => <FounderCard key={m.founder_id} m={m} onToggleSave={toggleSave} saving={saving === m.founder_id} />)}
        </div>
      )}
    </div>
  )
}
