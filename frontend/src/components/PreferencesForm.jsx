import { BookOpen, Briefcase, Check, GraduationCap } from 'lucide-react'
import Select from './Select'
import { cx } from './ui'

export const INDUSTRIES = ['AI / ML', 'Developer Tools', 'SaaS', 'FinTech', 'E-commerce', 'EdTech', 'HealthTech',
  'ClimateTech', 'SpaceTech', 'Mobility', 'Logistics', 'Consumer Services']
// Grouped for the role picker. Every role maps to a role family in backend matching (ROLE_FAMILIES).
export const ROLE_OPTIONS = [
  ['Engineering', 'Full-Stack Developer', 'Web apps end to end'],
  ['Engineering', 'Backend Engineer', 'APIs, databases, services'],
  ['Engineering', 'Frontend Engineer', 'Interfaces in React and friends'],
  ['Engineering', 'Mobile Engineer', 'Android and iOS apps'],
  ['Engineering', 'DevOps Engineer', 'CI/CD, cloud, infrastructure'],
  ['Engineering', 'SRE / Platform Engineer', 'Reliability and internal platforms'],
  ['Engineering', 'QA / SDET', 'Test automation and quality'],
  ['Engineering', 'Embedded Engineer', 'Firmware and hardware'],
  ['AI & data', 'ML Engineer', 'Train and ship models'],
  ['AI & data', 'AI Engineer', 'LLM apps, RAG and agents'],
  ['AI & data', 'Data Scientist', 'Modelling and experiments'],
  ['AI & data', 'Data Engineer', 'Pipelines and warehouses'],
  ['AI & data', 'Data Analyst', 'Dashboards and insights'],
  ['Product & design', 'Product Manager', 'What to build and why'],
  ['Product & design', 'Product Designer', 'UX and UI design'],
  ['Product & design', 'Developer Advocate', 'Docs, demos and community'],
].map(([group, value, hint]) => ({ group, value, label: value, hint }))
export const ROLES = ROLE_OPTIONS.map((o) => o.value)
const GOALS = [
  { value: 'internship', label: 'An internship', hint: 'Ask to contribute as an intern', icon: GraduationCap },
  { value: 'full-time', label: 'A full-time role', hint: 'Ask whether there is a fit on the team', icon: Briefcase },
  { value: 'advice', label: 'Advice / a conversation', hint: 'Ask for 15 minutes of their advice', icon: BookOpen },
]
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
        <div>
          <span className="label">Preferred role</span>
          <Select label="Preferred role" value={value.preferred_role} onChange={(v) => set('preferred_role', v)} menuWidth={300}
            options={ROLES.includes(value.preferred_role) || !value.preferred_role ? ROLE_OPTIONS
              : [...ROLE_OPTIONS, { value: value.preferred_role, label: value.preferred_role, group: 'Your role' }]} />
        </div>
        <div>
          <span className="label">What are you asking for?</span>
          <Select label="What are you asking for?" value={value.goal} onChange={(v) => set('goal', v)} options={GOALS} menuWidth={290} align="right" />
        </div>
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
