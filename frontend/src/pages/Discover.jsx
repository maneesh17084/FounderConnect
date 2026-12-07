import { Search, SlidersHorizontal, Sparkles, UserX } from 'lucide-react'
import Select from '../components/Select'
import { useEffect, useMemo, useRef, useState } from 'react'
import { api } from '../api'
import BatchDraft from '../components/BatchDraft'
import FounderCard from '../components/FounderCard'
import { INDUSTRIES } from '../components/PreferencesForm'
import { Button, Empty, ErrorBox, PageHeader, Spinner } from '../components/ui'
import { useApp } from '../state'

const LOCATIONS = ['Bengaluru', 'Mumbai', 'Gurugram', 'Noida', 'Hyderabad', 'Chennai']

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
  const [sort, setSort] = useState('match')
  const [batch, setBatch] = useState(null)
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(null)
  const [loading, setLoading] = useState(false)
  const latest = useRef(0)
  const dq = useDebounced(q)

  const params = useMemo(() => ({ q: dq, industry, location, stage, min_score: minScore || '', saved_only: savedOnly || '',
    shared_only: sharedOnly || '', sort }), [dq, industry, location, stage, minScore, savedOnly, sharedOnly, sort])

  // Filters can change faster than the server answers. Only the newest request may update the list,
  // so a slow earlier answer (say, SpaceTech) never replaces the results for the filter now chosen.
  const load = () => {
    const ticket = ++latest.current
    setError('')
    setLoading(true)
    api.matches(candidateId, params)
      .then((d) => { if (ticket === latest.current) setData(d) })
      .catch((e) => { if (ticket === latest.current) setError(e.message) })
      .finally(() => { if (ticket === latest.current) setLoading(false) })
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
      <PageHeader title="Discover founders" subtitle={`Personalised recommendations based on your profile · ranked with ${status?.semantic_method || 'hybrid scoring'}`}
        actions={data?.results?.length > 0 && (
          <Button icon={Sparkles} onClick={() => {
            const saved = data.results.filter((r) => r.outreach?.saved)
            const pick = (saved.length ? saved : data.results.slice(0, 5)).slice(0, 20)
            setBatch(pick.map((r) => ({ id: r.founder_id, name: r.founder.name, startup: r.founder.startup.name })))
          }}>
            {data.results.some((r) => r.outreach?.saved) ? `Draft emails for saved (${Math.min(20, data.results.filter((r) => r.outreach?.saved).length)})` : 'Draft emails for top 5'}
          </Button>
        )} />
      {batch && <BatchDraft founders={batch} onClose={() => { setBatch(null); load() }} />}

      <div className="card mb-6 p-4">
        <div className="grid gap-3 md:grid-cols-12">
          <label className="relative md:col-span-3">
            <span className="sr-only">Search</span>
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
            <input className="input pl-9" placeholder="Name, company, industry…" aria-label="Search by name, company, industry, city or topic" value={q} onChange={(e) => setQ(e.target.value)} />
          </label>
          <div className="md:col-span-2">
            <Select label="Industry" value={industry} onChange={setIndustry} menuWidth={220}
              options={[{ value: '', label: 'All industries' }, ...INDUSTRIES]} />
          </div>
          <div className="md:col-span-2">
            <Select label="Location" value={location} onChange={setLocation}
              options={[{ value: '', label: 'All locations' }, ...LOCATIONS]} />
          </div>
          <div className="md:col-span-2">
            <Select label="Stage" value={stage} onChange={setStage} menuWidth={220} options={[{ value: '', label: 'All stages' },
              { value: 'Early-stage', label: 'Early-stage', hint: 'Seed to Series A' },
              { value: 'Growth', label: 'Growth', hint: 'Series B and C' },
              { value: 'Late-stage', label: 'Late-stage', hint: 'Series D+, unicorns, listed' }]} />
          </div>
          <div className="md:col-span-3">
            <Select label="Minimum match score" value={minScore} onChange={setMinScore} options={[
              { value: 0, label: 'All match scores' },
              { value: 75, label: 'High match', hint: '75% and above', dot: 'brand' },
              { value: 55, label: 'Good match', hint: '55% and above', dot: 'bg-brand-300' },
              { value: 35, label: 'Partial match', hint: '35% and above', dot: 'amber' }]} />
          </div>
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
              {data.count} of {data.total} founders · sorted by
              <span className="w-48"><Select id="sort" label="Sort" size="sm" align="right" menuWidth={260} value={sort} onChange={setSort} options={[
                { value: 'match', label: 'best overall match', hint: 'Career fit and personal connection' },
                { value: 'connection', label: 'personal connection', hint: 'Shared college, employer, city, interests' },
                { value: 'fit', label: 'career fit', hint: 'Skills, role and industry' }]} /></span>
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
        <div className={`grid gap-4 transition-opacity md:grid-cols-2 ${loading ? 'opacity-60' : ''}`} aria-busy={loading}>
          {data.results.map((m) => <FounderCard key={m.founder_id} m={m} onToggleSave={toggleSave} saving={saving === m.founder_id} />)}
        </div>
      )}
    </div>
  )
}
