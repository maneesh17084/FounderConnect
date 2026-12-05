import { Plus, Trash2 } from 'lucide-react'
import { TagInput } from './ui'

export const SKILL_SUGGESTIONS = ['Python', 'JavaScript', 'TypeScript', 'React', 'Node.js', 'SQL', 'FastAPI', 'Django', 'Java',
  'Go', 'Machine Learning', 'Docker', 'AWS', 'Git', 'Android', 'C++', 'Data Science', 'NLP', 'Embedded Systems',
  'Next.js', 'Spring Boot', 'Kotlin', 'Swift', 'Flutter', 'Rust', 'PostgreSQL', 'MongoDB', 'Redis', 'Kubernetes',
  'GCP', 'Azure', 'Terraform', 'CI/CD', 'PyTorch', 'TensorFlow', 'LLMs', 'LangChain', 'Computer Vision',
  'Data Engineering', 'Spark', 'Figma', 'System Design', 'GraphQL', 'Linux']
export const INTEREST_SUGGESTIONS = ['AI / ML', 'Generative AI', 'FinTech', 'SaaS', 'Developer Tools', 'EdTech', 'HealthTech',
  'ClimateTech', 'SpaceTech', 'E-commerce', 'Open source', 'Cybersecurity', 'Data & analytics', 'Robotics',
  'IoT / Hardware', 'Mobility', 'Logistics', 'AgriTech', 'Gaming', 'Consumer apps', 'Creator economy', 'Web3',
  'Deep tech', 'Semiconductors', 'B2B marketplaces', 'Social impact', 'Indic languages', 'Quick commerce']

export const emptyProfile = () => ({
  name: '', email: '', phone: '', location: '', headline: '', summary: '',
  education: [{ degree: '', institution: '', year: '' }],
  experience: [], projects: [], skills: [], interests: [], links: [],
  hometown: '', high_school: '', activities: [],
})
export const ACTIVITY_SUGGESTIONS = ['Chess', 'Cricket', 'Football', 'Running', 'Music', 'Hackathons', 'Open-source contributions',
  'Debate', 'Volunteering', 'Photography', 'Writing', 'Quizzing', 'Badminton', 'Basketball', 'Swimming', 'Cycling',
  'Trekking', 'Yoga', 'Gym', 'Reading', 'Blogging', 'Public speaking', 'Theatre', 'Dance', 'Painting', 'Gaming',
  'Robotics club', 'Competitive programming', 'Teaching', 'NSS / NCC', 'Entrepreneurship cell', 'Travel', 'Cooking']

function Field({ label, children, className }) {
  return (
    <label className={className}>
      <span className="label">{label}</span>
      {children}
    </label>
  )
}

function ListEditor({ title, items, onChange, fields, blank, addLabel }) {
  const update = (i, k, v) => onChange(items.map((it, j) => (j === i ? { ...it, [k]: v } : it)))
  return (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <h3 className="text-sm font-semibold text-slate-800">{title}</h3>
        <button type="button" onClick={() => onChange([...items, blank()])}
          className="inline-flex items-center gap-1 text-xs font-medium text-brand-600 hover:text-brand-700">
          <Plus className="size-3.5" /> {addLabel}
        </button>
      </div>
      {items.length === 0 && <p className="rounded-xl border border-dashed border-slate-900/15 p-3 text-xs text-slate-500">None added.</p>}
      <div className="space-y-3">
        {items.map((it, i) => (
          <div key={i} className="relative rounded-xl border border-slate-900/10 bg-white/30 p-3 pr-10">
            <button type="button" onClick={() => onChange(items.filter((_, j) => j !== i))} aria-label={`Remove ${title} ${i + 1}`}
              className="absolute right-3 top-3 text-slate-400 hover:text-red-600"><Trash2 className="size-4" /></button>
            <div className="grid gap-2 sm:grid-cols-3">
              {fields.map(([k, label, wide]) => (
                <Field key={k} label={label} className={wide ? 'sm:col-span-3' : ''}>
                  {wide ? (
                    <textarea className="input min-h-16" value={it[k] || ''} onChange={(e) => update(i, k, e.target.value)} />
                  ) : (
                    <input className="input" value={it[k] || ''} onChange={(e) => update(i, k, e.target.value)} />
                  )}
                </Field>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

export default function ProfileForm({ value, onChange }) {
  const set = (k) => (v) => onChange({ ...value, [k]: v })
  const input = (k) => ({ value: value[k] || '', onChange: (e) => set(k)(e.target.value), className: 'input' })
  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Full name *"><input required {...input('name')} /></Field>
        <Field label="Email"><input type="email" {...input('email')} /></Field>
        <Field label="Location (city)"><input placeholder="e.g. Bengaluru" {...input('location')} /></Field>
        <Field label="Headline"><input placeholder="e.g. Final-year CS student" {...input('headline')} /></Field>
        <Field label="About you (used for matching)" className="sm:col-span-2">
          <textarea className="input min-h-20" placeholder="What do you like building? What kind of team do you want to join?"
            value={value.summary || ''} onChange={(e) => set('summary')(e.target.value)} />
        </Field>
      </div>
      <div>
        <h3 className="mb-2 text-sm font-semibold text-slate-800">Technical skills</h3>
        <TagInput value={value.skills} onChange={set('skills')} placeholder="Type a skill and press Enter" suggestions={SKILL_SUGGESTIONS} />
      </div>
      <ListEditor title="Education" items={value.education} onChange={set('education')} addLabel="Add education"
        blank={() => ({ degree: '', institution: '', year: '' })}
        fields={[['degree', 'Degree'], ['institution', 'Institution'], ['year', 'Years']]} />
      <ListEditor title="Experience" items={value.experience} onChange={set('experience')} addLabel="Add experience"
        blank={() => ({ title: '', company: '', duration: '', summary: '' })}
        fields={[['title', 'Title'], ['company', 'Company'], ['duration', 'Duration'], ['summary', 'What you did', true]]} />
      <ListEditor title="Projects" items={value.projects} onChange={set('projects')} addLabel="Add project"
        blank={() => ({ name: '', description: '' })}
        fields={[['name', 'Project name'], ['description', 'Description (what it does, tech used)', true]]} />
      <div className="rounded-2xl border border-brand-100 bg-brand-50/40 p-4">
        <h3 className="text-sm font-semibold text-slate-800">Personal background</h3>
        <p className="mb-3 text-xs text-slate-500">
          Not on most CVs, but often the best way in. Used as common ground when a founder's source mentions the same place
          or school, and to add a genuine personal line to friendly emails.
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Where did you grow up?"><input placeholder="e.g. Chennai" {...input('hometown')} /></Field>
          <Field label="Where did you go to high school?"><input placeholder="e.g. Kendriya Vidyalaya, Chennai" {...input('high_school')} /></Field>
          <div className="sm:col-span-2">
            <span className="label">What do you spend real time on outside school or work?</span>
            <TagInput value={value.activities || []} onChange={set('activities')} placeholder="e.g. Chess, Running" suggestions={ACTIVITY_SUGGESTIONS} />
          </div>
        </div>
      </div>
      <div>
        <h3 className="mb-2 text-sm font-semibold text-slate-800">Interests</h3>
        <TagInput value={value.interests} onChange={set('interests')} placeholder="e.g. Generative AI" suggestions={INTEREST_SUGGESTIONS} />
      </div>
    </div>
  )
}

export function cleanProfile(p) {
  return {
    ...p,
    education: p.education.filter((e) => e.degree || e.institution),
    experience: p.experience.filter((e) => e.title || e.company),
    projects: p.projects.filter((x) => x.name),
  }
}
