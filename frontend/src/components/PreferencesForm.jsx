import { Check } from 'lucide-react'
import { cx } from './ui'

export const INDUSTRIES = ['AI / ML', 'Developer Tools', 'SaaS', 'FinTech', 'E-commerce', 'EdTech', 'HealthTech',
  'ClimateTech', 'SpaceTech', 'Mobility', 'Consumer Services']
export const ROLES = ['Full-Stack Developer', 'Backend Engineer', 'Frontend Engineer', 'ML Engineer', 'Data Scientist',
  'Mobile Engineer', 'Embedded Engineer', 'Product Manager', 'Product Designer', 'DevOps Engineer']
export const CITIES = ['Anywhere in India', 'Bengaluru', 'Mumbai', 'Delhi NCR', 'Gurugram', 'Noida', 'Hyderabad', 'Chennai', 'Pune']
const STAGES = ['Early-stage', 'Growth', 'Late-stage']

export const defaultPreferences = () => ({
  preferred_role: 'Full-Stack Developer', industries: [], locations: ['Anywhere in India'], work_mode: 'Any', stages: [], goal: 'internship',
})

function Chip({ active, onClick, children }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={active}
      className={cx('inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-sm transition',
        active ? 'border-brand-600 bg-brand-50 font-medium text-brand-700' : 'border-slate-900/15 bg-white/60 text-slate-600 hover:border-slate-400')}>
      {active && <Check className="size-3.5" />}
      {children}
    </button>
  )
}

export default function PreferencesForm({ value, onChange }) {
  const set = (k, v) => onChange({ ...value, [k]: v })
  const toggle = (k, item) => set(k, value[k].includes(item) ? value[k].filter((x) => x !== item) : [...value[k], item])
  const toggleCity = (c) => {
    if (c === 'Anywhere in India') return set('locations', ['Anywhere in India'])
    const rest = value.locations.filter((x) => x !== 'Anywhere in India')
    const next = rest.includes(c) ? rest.filter((x) => x !== c) : [...rest, c]
    set('locations', next.length ? next.map((x) => (x === 'Delhi NCR' ? 'Delhi NCR' : x)) : ['Anywhere in India'])
  }
  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2">
        <label>
          <span className="label">Preferred role</span>
          <select className="input" value={value.preferred_role} onChange={(e) => set('preferred_role', e.target.value)}>
            {ROLES.map((r) => <option key={r}>{r}</option>)}
          </select>
        </label>
        <label>
          <span className="label">What are you asking for?</span>
          <select className="input" value={value.goal} onChange={(e) => set('goal', e.target.value)}>
            <option value="internship">An internship</option>
            <option value="full-time">A full-time role</option>
            <option value="advice">Advice / a conversation</option>
          </select>
        </label>
      </div>
      <div>
        <span className="label">Preferred industries</span>
        <div className="flex flex-wrap gap-2">
          {INDUSTRIES.map((i) => <Chip key={i} active={value.industries.includes(i)} onClick={() => toggle('industries', i)}>{i}</Chip>)}
        </div>
      </div>
      <div>
        <span className="label">Preferred location</span>
        <div className="flex flex-wrap gap-2">
          {CITIES.map((c) => <Chip key={c} active={value.locations.includes(c)} onClick={() => toggleCity(c)}>{c}</Chip>)}
        </div>
      </div>
      <div className="grid gap-6 sm:grid-cols-2">
        <div>
          <span className="label">Work preference</span>
          <div className="flex flex-wrap gap-2">
            {['Any', 'Remote', 'Hybrid', 'On-site'].map((m) => <Chip key={m} active={value.work_mode === m} onClick={() => set('work_mode', m)}>{m}</Chip>)}
          </div>
        </div>
        <div>
          <span className="label">Company stage (optional)</span>
          <div className="flex flex-wrap gap-2">
            {STAGES.map((s) => <Chip key={s} active={value.stages.includes(s)} onClick={() => toggle('stages', s)}>{s}</Chip>)}
          </div>
        </div>
      </div>
    </div>
  )
}
