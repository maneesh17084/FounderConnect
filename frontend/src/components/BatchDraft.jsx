import { CheckCircle2, Circle, Loader2, Sparkles, X } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../api'
import { Button, cx } from './ui'
import { useApp } from '../state'

const TONES = [['professional', 'Professional'], ['friendly', 'Friendly'], ['concise', 'Concise']]
const CHUNK = 3 // small requests: visible progress, and each stays well inside serverless time limits

// Draft first emails for several founders in one go. Existing drafts are kept.
export default function BatchDraft({ founders, onClose, onDone }) {
  const { candidateId, status } = useApp()
  const [tone, setTone] = useState('professional')
  const [state, setState] = useState({}) // founder id -> 'pending' | 'drafted' | 'kept' | 'error'
  const [running, setRunning] = useState(false)
  const [error, setError] = useState('')
  const done = Object.values(state).filter((s) => s !== 'pending').length
  const finished = running === false && done > 0

  const run = async () => {
    setRunning(true)
    setError('')
    setState(Object.fromEntries(founders.map((f) => [f.id, 'pending'])))
    try {
      for (let i = 0; i < founders.length; i += CHUNK) {
        const ids = founders.slice(i, i + CHUNK).map((f) => f.id)
        const r = await api.batchGenerate(candidateId, ids, tone)
        setState((s) => ({ ...s, ...Object.fromEntries(r.results.map((x) => [x.founder_id, x.status])) }))
      }
      onDone?.()
    } catch (e) {
      setError(e.message)
    } finally {
      setRunning(false)
    }
  }

  const drafted = Object.values(state).filter((s) => s === 'drafted').length
  const kept = Object.values(state).filter((s) => s === 'kept').length
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/25 p-4 backdrop-blur-md" role="dialog" aria-modal="true" aria-labelledby="batch-title">
      <div className="glass-strong max-h-[85vh] w-full max-w-lg overflow-hidden rounded-3xl">
        <div className="flex items-center justify-between border-b border-slate-900/[.06] px-5 py-4">
          <h2 id="batch-title" className="flex items-center gap-2 font-semibold"><Sparkles className="size-4 text-brand-600" />Draft emails for {founders.length} founder{founders.length !== 1 && 's'}</h2>
          <button onClick={onClose} disabled={running} className="text-slate-400 hover:text-slate-700 disabled:opacity-40" aria-label="Close"><X className="size-5" /></button>
        </div>
        <div className="space-y-4 px-5 py-4">
          {!done && !running && (
            <>
              <p className="text-sm text-slate-600">
                Each founder gets a personal first email written from your profile and their sourced facts
                ({status?.llm?.available ? `local AI: ${status.llm.model}` : 'fact-based template'}). Drafts you already have are kept.
                You review and edit every one before sending.
              </p>
              <div role="radiogroup" aria-label="Tone" className="inline-flex rounded-full bg-slate-900/[.06] p-1">
                {TONES.map(([k, label]) => (
                  <button key={k} role="radio" aria-checked={tone === k} onClick={() => setTone(k)}
                    className={cx('rounded-full px-3 py-1.5 text-sm font-medium transition', tone === k ? 'bg-white text-brand-700 shadow-[0_1px_0_rgb(255_255_255),0_2px_8px_-2px_rgb(15_31_29/.2)]' : 'text-slate-600')}>{label}</button>
                ))}
              </div>
            </>
          )}
          {(running || done > 0) && (
            <div>
              <div className="mb-1 flex justify-between text-sm">
                <span className="font-medium">{running ? 'Your emails are generating…' : 'Done'}</span>
                <span className="text-slate-500">{done} of {founders.length}</span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-slate-900/[.05]">
                <div className="h-full rounded-full bg-brand-600 transition-all" style={{ width: `${(done / founders.length) * 100}%` }} />
              </div>
            </div>
          )}
          <ul className="max-h-64 space-y-1.5 overflow-y-auto text-sm">
            {founders.map((f) => {
              const st = state[f.id]
              return (
                <li key={f.id} className="flex items-center gap-2">
                  {st === 'pending' ? <Loader2 className="size-4 animate-spin text-brand-500" />
                    : st === 'drafted' || st === 'kept' ? <CheckCircle2 className="size-4 text-green-600" />
                      : <Circle className="size-4 text-slate-300" />}
                  <span className="flex-1 truncate">{f.name} <span className="text-slate-400">· {f.startup}</span></span>
                  {st === 'kept' && <span className="text-xs text-slate-400">existing draft kept</span>}
                  {st === 'drafted' && <span className="text-xs text-green-700">drafted</span>}
                </li>
              )
            })}
          </ul>
          {error && <p className="rounded-xl bg-red-50 p-2 text-sm text-red-700">{error}</p>}
        </div>
        <div className="flex items-center justify-end gap-2 border-t border-slate-900/[.06] px-5 py-3">
          {finished ? (
            <>
              <span className="mr-auto text-xs text-slate-500">{drafted} drafted{kept ? `, ${kept} kept` : ''}</span>
              <Button variant="secondary" onClick={onClose}>Close</Button>
              <Link to="/outreach?view=board"><Button>Review drafts</Button></Link>
            </>
          ) : (
            <>
              <Button variant="secondary" onClick={onClose} disabled={running}>Cancel</Button>
              <Button icon={Sparkles} loading={running} onClick={run}>Generate {founders.length} draft{founders.length !== 1 && 's'}</Button>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
