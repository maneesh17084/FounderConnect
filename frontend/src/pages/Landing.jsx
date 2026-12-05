import { ArrowRight, FileText, MailCheck, PlayCircle, Search, ShieldCheck, Sparkles, Target } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { api } from '../api'
import { DemoVideoModal, DemoVideoThumb } from '../components/DemoVideo'
import { Logo } from '../components/Layout'
import { Button } from '../components/ui'
import { useApp } from '../state'

const STEPS = [
  { icon: FileText, title: 'Add your background', text: 'Upload your CV. We pull out education, experience, projects and skills, and you correct anything we got wrong.' },
  { icon: Search, title: 'Find the right founders', text: 'Founders of Indian startups, ranked by what you actually share: skills, college, past companies, interests.' },
  { icon: MailCheck, title: 'Send a personal email', text: 'A short, fact-checked draft for each person. Edit it, send it, and track what happens next.' },
]

const POINTS = [
  { icon: Target, title: 'Explainable ranking', text: 'Every match shows why: shared skills, alma mater, past companies, and a score breakdown.' },
  { icon: ShieldCheck, title: 'Source-backed data', text: 'Every founder fact links to a public source. Unknowns stay unknown and are never guessed.' },
  { icon: Sparkles, title: 'Runs free and locally', text: 'Open-source local model (Ollama) with a template fallback. No API keys, no paid services.' },
]

export default function Landing() {
  const { candidateId, setCandidateId, setCandidate, status, notify } = useApp()
  const nav = useNavigate()
  const [demoBusy, setDemoBusy] = useState(false)
  const [video, setVideo] = useState(false)
  const start = () => nav(candidateId ? '/dashboard' : '/onboarding')

  // One click: a fresh session for the fictional sample candidate (bundled sample CV,
  // parsed by the same pipeline as a real upload), straight to the ranked founders.
  const demo = async () => {
    if (candidateId && !window.confirm('Start the demo as the sample candidate? You will switch away from your current profile on this device.')) return
    setDemoBusy(true)
    try {
      const c = await api.startDemo()
      setCandidateId(c.id, c.session_token)
      setCandidate(c)
      nav('/discover')
    } catch (e) {
      notify(e.message, 'error')
    } finally {
      setDemoBusy(false)
    }
  }
  return (
    <div className="min-h-full bg-white">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-6 py-5">
        <Logo />
        <nav className="flex items-center gap-2">
          <button onClick={() => setVideo(true)} className="hidden px-3 text-sm text-slate-600 hover:text-slate-900 sm:block">How it works</button>
          <Link to="/data" className="hidden px-3 text-sm text-slate-600 hover:text-slate-900 sm:block">Our data</Link>
          <Button size="sm" onClick={start}>{candidateId ? 'Open dashboard' : 'Get started'}</Button>
        </nav>
      </header>

      <section className="relative isolate overflow-hidden">
        <div className="absolute inset-x-0 top-0 -z-10 h-[520px] bg-[radial-gradient(60%_60%_at_15%_0%,var(--color-accent-100),transparent_70%),radial-gradient(55%_70%_at_90%_10%,var(--color-brand-100),transparent_70%)]" />
        <div className="mx-auto max-w-4xl px-6 pb-16 pt-16 text-center sm:pt-24">
          <span className="inline-flex items-center gap-2 rounded-full border border-accent-400/40 bg-white px-3 py-1 text-xs font-medium text-accent-600">
            <Sparkles className="size-3.5" /> AI-powered startup outreach for India
          </span>
          <h1 className="mt-6 text-4xl font-extrabold tracking-tight text-ink sm:text-6xl">
            Your next opportunity starts with the <span className="relative whitespace-nowrap text-brand-600">right connection.<span aria-hidden="true" className="absolute inset-x-0 -bottom-1 h-2 rounded-full bg-accent-400/50" /></span>
          </h1>
          <p className="mx-auto mt-6 max-w-2xl text-lg text-slate-600">
            Find the Indian startup founders you have the most in common with, see exactly why they're relevant,
            and send each one a short, honest, personal email.
          </p>
          <div className="mt-10 flex flex-wrap justify-center gap-3">
            <Button size="lg" onClick={start}>{candidateId ? 'Open my dashboard' : 'Upload my CV'} <ArrowRight className="size-4" /></Button>
            <Button size="lg" variant="secondary" icon={PlayCircle} loading={demoBusy} onClick={demo}>Try the demo</Button>
          </div>
          <button onClick={() => setVideo(true)} className="mt-4 inline-flex items-center gap-1.5 text-sm font-medium text-brand-700 hover:text-brand-800">
            <PlayCircle className="size-4" /> Watch how it works (2 min)
          </button>
          <p className="mt-2 text-xs text-slate-500">The demo uses a fictional sample CV. No sign-up, no API keys.</p>
          {status?.data && (
            <div className="mx-auto mt-10 grid max-w-lg grid-cols-3 gap-4">
              {[[status.data.startups, 'Indian startups'], [status.data.founders, 'founders, all sourced'], ['₹0', 'API cost']].map(([v, l]) => (
                <div key={l} className="rounded-xl border border-slate-200 bg-white px-3 py-4">
                  <div className="text-2xl font-semibold text-ink">{v}</div>
                  <div className="text-xs text-slate-500">{l}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      <section id="how" className="mx-auto max-w-6xl px-6 py-16">
        <h2 className="text-center text-sm font-semibold uppercase tracking-wider text-brand-600">How it works</h2>
        <div className="mx-auto mt-8 max-w-4xl"><DemoVideoThumb onOpen={() => setVideo(true)} /></div>
        <div className="mt-8 grid gap-6 md:grid-cols-3">
          {STEPS.map((s, i) => (
            <div key={s.title} className="card p-6">
              <div className="flex items-center gap-3">
                <div className="flex size-10 items-center justify-center rounded-lg bg-brand-600 text-white"><s.icon className="size-5" /></div>
                <span className="text-sm font-medium text-slate-400">Step {i + 1}</span>
              </div>
              <h3 className="mt-4 font-semibold">{s.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">{s.text}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="border-t border-slate-100 bg-canvas">
        <div className="mx-auto grid max-w-6xl gap-8 px-6 py-16 md:grid-cols-3">
          {POINTS.map((p) => (
            <div key={p.title} className="flex gap-4">
              <p.icon className="mt-1 size-5 shrink-0 text-brand-600" />
              <div>
                <h3 className="font-semibold">{p.title}</h3>
                <p className="mt-1 text-sm text-slate-600">{p.text}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      <DemoVideoModal open={video} onClose={() => setVideo(false)} />

      <footer className="border-t border-slate-200">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-6 py-6 text-xs text-slate-500">
          <span>FounderConnect: a cold-outreach tool built for the Proofr assignment. Test mode: emails go only to your own inbox.</span>
          <Link to="/data" className="hover:text-slate-800">Data sources & methodology</Link>
        </div>
      </footer>
    </div>
  )
}
