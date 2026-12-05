import { ArrowLeft, ArrowRight, CheckCircle2, FileUp, Loader2, PencilLine, ShieldCheck } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { api } from '../api'
import { Logo } from '../components/Layout'
import PreferencesForm, { defaultPreferences } from '../components/PreferencesForm'
import ProfileForm, { cleanProfile, emptyProfile } from '../components/ProfileForm'
import { Button, ErrorBox, cx } from '../components/ui'
import { useApp } from '../state'

const STEPS = ['Upload CV', 'Review profile', 'Preferences']

function Stepper({ step }) {
  return (
    <ol className="mb-8 flex items-center gap-2 text-sm">
      {STEPS.map((s, i) => (
        <li key={s} className="flex flex-1 items-center gap-2">
          <span className={cx('flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold',
            i < step ? 'bg-brand-600 text-white' : i === step ? 'bg-brand-100 text-brand-700 ring-2 ring-brand-600' : 'bg-slate-900/[.05] text-slate-500')}>
            {i < step ? <CheckCircle2 className="size-4" /> : i + 1}
          </span>
          <span className={cx('hidden sm:inline', i === step ? 'font-medium text-ink' : 'text-slate-500')}>{s}</span>
          {i < STEPS.length - 1 && <span className={cx('h-px flex-1', i < step ? 'bg-brand-600' : 'bg-slate-200')} />}
        </li>
      ))}
    </ol>
  )
}

export default function Onboarding() {
  const { candidateId, candidate, setCandidateId, setCandidate, notify } = useApp()
  const [params] = useSearchParams()
  const nav = useNavigate()
  const [step, setStep] = useState(Number(params.get('step') || 1) - 1)
  const [profile, setProfile] = useState(emptyProfile())
  const [prefs, setPrefs] = useState(defaultPreferences())
  const [meta, setMeta] = useState(null)
  const [resumeFile, setResumeFile] = useState(null)
  const [keepCv, setKeepCv] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [drag, setDrag] = useState(false)
  const fileRef = useRef()

  // Returning to step 3 for an existing profile: preload what we have.
  useEffect(() => {
    if (candidate && step === 2) {
      setProfile({ ...emptyProfile(), ...candidate })
      if (candidate.preferences) setPrefs(candidate.preferences)
    }
  }, [candidate, step])

  const upload = async (file) => {
    if (!file) return
    setError('')
    if (!/\.(pdf|docx)$/i.test(file.name)) return setError('Please upload a PDF or DOCX file.')
    if (file.size > 4 * 1024 * 1024) return setError('That file is larger than 4 MB.')
    setBusy(true)
    try {
      const parsed = await api.uploadResume(file)
      const { _meta, ...rest } = parsed
      setMeta({ ..._meta, filename: file.name })
      setResumeFile(file)
      setProfile({ ...emptyProfile(), ...rest, education: rest.education.length ? rest.education : emptyProfile().education })
      setStep(1)
    } catch (e) {
      setError(`${e.message} You can try another file or enter your details manually.`)
    } finally {
      setBusy(false)
    }
  }

  const confirmProfile = async () => {
    setError('')
    if (!profile.name.trim()) return setError('Please add your name.')
    if (!profile.skills.length && !profile.projects.length && !profile.summary)
      return setError('Add at least a few skills, a project or a short "about you" so we can match you.')
    setBusy(true)
    try {
      const body = cleanProfile(profile)
      const saved = candidateId && candidate ? await api.updateProfile(candidateId, body) : await api.createProfile(body)
      setCandidateId(saved.id, saved.session_token)
      let current = saved
      if (keepCv && resumeFile) {
        try {
          current = await api.attachResumeFile(saved.id, resumeFile)
        } catch (e) {
          notify(`Profile saved, but the CV file could not be kept for attachments: ${e.message}`, 'error')
        }
      }
      setCandidate(current)
      if (saved.preferences) setPrefs(saved.preferences)
      else if (saved.interests?.length) {
        // pre-select industries that appear in the user's interests
        const inds = ['AI / ML', 'FinTech', 'SaaS', 'Developer Tools', 'EdTech', 'HealthTech', 'ClimateTech', 'SpaceTech', 'E-commerce']
        setPrefs((p) => ({ ...p, industries: inds.filter((i) => saved.interests.includes(i)) }))
      }
      setStep(2)
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }

  const savePrefs = async () => {
    setBusy(true)
    setError('')
    try {
      const c = await api.savePreferences(candidateId, prefs)
      setCandidate(c)
      notify('Profile saved. Here are your matches.')
      nav('/discover')
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="min-h-full bg-white/45">
      <header className="border-b border-slate-900/10 bg-white/60">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-6 py-4">
          <Logo />
          <span className="text-sm text-slate-500">Step {step + 1} of 3</span>
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-6 py-10">
        <Stepper step={step} />

        {step === 0 && (
          <section>
            <h1 className="text-3xl font-semibold tracking-tight">Tell us about yourself</h1>
            <p className="mt-2 text-slate-600">Upload your resume and we'll build your profile from it. You can review and fix everything next.</p>
            <div
              onDragOver={(e) => { e.preventDefault(); setDrag(true) }}
              onDragLeave={() => setDrag(false)}
              onDrop={(e) => { e.preventDefault(); setDrag(false); upload(e.dataTransfer.files[0]) }}
              className={cx('mt-8 flex flex-col items-center rounded-3xl border-2 border-dashed bg-white/60 px-6 py-14 text-center transition',
                drag ? 'border-brand-500 bg-brand-50' : 'border-slate-900/15')}
            >
              {busy ? (
                <>
                  <Loader2 className="size-10 animate-spin text-brand-600" />
                  <p className="mt-4 font-medium">Reading your resume…</p>
                  <p className="text-sm text-slate-500">Extracting education, experience, projects and skills</p>
                </>
              ) : (
                <>
                  <div className="rounded-full bg-brand-50 p-4"><FileUp className="size-8 text-brand-600" /></div>
                  <p className="mt-4 font-semibold">Drag and drop your resume</p>
                  <p className="text-sm text-slate-500">PDF or DOCX · up to 4 MB</p>
                  <Button className="mt-5" onClick={() => fileRef.current.click()}>Browse files</Button>
                  <input ref={fileRef} type="file" accept=".pdf,.docx" className="sr-only" aria-label="Upload resume"
                    onChange={(e) => upload(e.target.files[0])} />
                </>
              )}
            </div>
            <div className="mt-4"><ErrorBox>{error}</ErrorBox></div>
            <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
              <button className="inline-flex items-center gap-2 text-sm font-medium text-brand-600 hover:text-brand-700"
                onClick={() => { setProfile(emptyProfile()); setMeta(null); setStep(1) }}>
                <PencilLine className="size-4" /> Enter my details manually instead
              </button>
              <p className="flex items-center gap-1.5 text-xs text-slate-500">
                <ShieldCheck className="size-4" /> Parsed in memory. The file is kept only if you choose to attach it to your emails (next step).
              </p>
            </div>
          </section>
        )}

        {step === 1 && (
          <section>
            <h1 className="text-3xl font-semibold tracking-tight">Your professional profile</h1>
            <p className="mt-2 text-slate-600">
              {meta ? <>We extracted this from <span className="font-medium">{meta.filename}</span>. Check it carefully; automatic parsing makes mistakes.</>
                : 'Fill in your details. The more specific you are, the better your matches and emails.'}
            </p>
            {meta && (
              <p className="mt-2 text-xs text-slate-500">
                Parsed with {meta.method === 'rules+llm' ? 'rules + local AI' : 'rule-based parser'} · sections found: {meta.sections_found.join(', ') || 'none'}
              </p>
            )}
            {resumeFile && (
              <label className="mt-4 flex items-start gap-3 rounded-xl border border-slate-900/10 bg-white/60 p-3 text-sm">
                <input type="checkbox" className="mt-0.5 size-4 accent-brand-600" checked={keepCv} onChange={(e) => setKeepCv(e.target.checked)} />
                <span>
                  <span className="font-medium">Attach {resumeFile.name} to my emails</span>
                  <span className="block text-xs text-slate-500">The file is kept with your profile only for this, protected by your session. You can remove it any time in My profile.</span>
                </span>
              </label>
            )}
            <div className="card mt-6 p-6"><ProfileForm value={profile} onChange={setProfile} /></div>
            <div className="mt-4"><ErrorBox>{error}</ErrorBox></div>
            <div className="mt-6 flex justify-between">
              <Button variant="secondary" icon={ArrowLeft} onClick={() => setStep(0)}>Back</Button>
              <Button loading={busy} onClick={confirmProfile}>Confirm profile <ArrowRight className="size-4" /></Button>
            </div>
          </section>
        )}

        {step === 2 && (
          <section>
            <h1 className="text-3xl font-semibold tracking-tight">What are you looking for?</h1>
            <p className="mt-2 text-slate-600">We use this to rank founders and to write the ask in each email.</p>
            <div className="card mt-6 p-6"><PreferencesForm value={prefs} onChange={setPrefs} /></div>
            <div className="mt-4 rounded-xl bg-brand-50 px-4 py-3 text-sm text-brand-800">
              <span className="font-medium">Your selection: </span>
              {[prefs.preferred_role, prefs.industries.join(', ') || 'any industry', prefs.locations.join(', '), prefs.work_mode].filter(Boolean).join(' · ')}
            </div>
            <div className="mt-4"><ErrorBox>{error}</ErrorBox></div>
            <div className="mt-6 flex justify-between">
              <Button variant="secondary" icon={ArrowLeft} onClick={() => setStep(1)}>Back</Button>
              <Button loading={busy} onClick={savePrefs}>Find my matches <ArrowRight className="size-4" /></Button>
            </div>
          </section>
        )}
      </main>
    </div>
  )
}
