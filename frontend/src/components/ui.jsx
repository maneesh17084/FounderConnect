import { AlertCircle, CheckCircle2, Loader2, X } from 'lucide-react'
import { useState } from 'react'

const cx = (...c) => c.filter(Boolean).join(' ')
export { cx }

export function Button({ variant = 'primary', size = 'md', loading, icon: Icon, className, children, ...props }) {
  const base = 'inline-flex items-center justify-center gap-2 rounded-full font-medium transition active:scale-[.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-1 disabled:cursor-not-allowed disabled:opacity-50'
  const sizes = { sm: 'h-8 px-3 text-xs', md: 'h-10 px-4 text-sm', lg: 'h-12 px-6 text-base' }
  const variants = {
    primary: 'bg-gradient-to-b from-brand-500 to-brand-700 text-white shadow-[inset_0_1px_0_rgb(255_255_255/.35),0_6px_16px_-6px_rgb(11_95_86/.6)] hover:from-brand-600 hover:to-brand-800',
    secondary: 'glass text-slate-800 hover:bg-white/80',
    ghost: 'text-slate-600 hover:bg-white/60',
    danger: 'glass text-red-600 hover:bg-red-50/80',
    dark: 'bg-ink text-white hover:bg-slate-800',
  }
  return (
    <button className={cx(base, sizes[size], variants[variant], className)} disabled={loading || props.disabled} {...props}>
      {loading ? <Loader2 className="size-4 animate-spin" /> : Icon ? <Icon className="size-4" /> : null}
      {children}
    </button>
  )
}

export function Card({ className, children, ...props }) {
  return <div className={cx('card', className)} {...props}>{children}</div>
}

const BADGE = {
  slate: 'bg-slate-900/[.05] text-slate-700',
  brand: 'bg-brand-50 text-brand-700',
  accent: 'bg-accent-50 text-accent-600',
  green: 'bg-green-50 text-green-700',
  amber: 'bg-amber-50 text-amber-700',
  red: 'bg-red-50 text-red-700',
  blue: 'bg-sky-50 text-sky-700',
  violet: 'bg-violet-50 text-violet-700',
}
export function Badge({ color = 'slate', className, children }) {
  return <span className={cx('inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-medium', BADGE[color], className)}>{children}</span>
}

export const STATUS = {
  saved: { label: 'Saved', color: 'slate' },
  draft: { label: 'Draft', color: 'amber' },
  test_sent: { label: 'Test sent', color: 'blue' },
  follow_up: { label: 'Follow up', color: 'violet' },
  replied: { label: 'Replied', color: 'green' },
  meeting: { label: 'Meeting booked', color: 'green' },
  no_response: { label: 'No response', color: 'slate' },
  closed: { label: 'Closed', color: 'slate' },
}
export function StatusBadge({ status }) {
  const s = STATUS[status] || { label: status, color: 'slate' }
  return <Badge color={s.color}>{s.label}</Badge>
}

export function scoreColor(score) {
  if (score >= 75) return { text: 'text-brand-700', stroke: '#0B5F56', bg: 'bg-brand-700', label: 'High match' }
  if (score >= 55) return { text: 'text-brand-600', stroke: '#3FAE9F', bg: 'bg-brand-400', label: 'Good match' }
  if (score >= 35) return { text: 'text-amber-600', stroke: '#F59E0B', bg: 'bg-amber-500', label: 'Partial match' }
  return { text: 'text-slate-500', stroke: '#94A3B8', bg: 'bg-slate-400', label: 'Low match' }
}

export function ScoreRing({ score, size = 56, stroke = 5, label = true }) {
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r
  const col = scoreColor(score)
  return (
    <div className="relative inline-flex shrink-0 items-center justify-center" style={{ width: size, height: size }}
      role="img" aria-label={`${score}% match`}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} stroke="#E2E8F0" strokeWidth={stroke} fill="none" />
        <circle cx={size / 2} cy={size / 2} r={r} stroke={col.stroke} strokeWidth={stroke} fill="none"
          strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - score / 100)} className="transition-all duration-700" />
      </svg>
      {label && <span className={cx('absolute font-semibold', size > 70 ? 'text-xl' : 'text-sm', col.text)}>{score}%</span>}
    </div>
  )
}

export function Bar({ value, className }) {
  const v = value ?? 0
  return (
    <div className={cx('h-2 w-full overflow-hidden rounded-full bg-slate-900/[.05]', className)}>
      <div className={cx('h-full rounded-full transition-all duration-700', scoreColor(v).bg)} style={{ width: `${v}%` }} />
    </div>
  )
}

export function Spinner({ label }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-16 text-slate-500">
      <Loader2 className="size-6 animate-spin text-brand-600" />
      {label && <p className="text-sm">{label}</p>}
    </div>
  )
}

export function Empty({ icon: Icon, title, children, action }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-900/15 bg-white/60 px-6 py-14 text-center">
      {Icon && <div className="mb-3 rounded-full bg-slate-900/[.05] p-3"><Icon className="size-6 text-slate-500" /></div>}
      <h3 className="font-semibold text-slate-800">{title}</h3>
      {children && <p className="mt-1 max-w-sm text-sm text-slate-500">{children}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  )
}

export function ErrorBox({ children, onRetry }) {
  if (!children) return null
  return (
    <div role="alert" className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
      <AlertCircle className="mt-0.5 size-4 shrink-0" />
      <div className="flex-1">{children}</div>
      {onRetry && <button className="font-medium underline" onClick={onRetry}>Retry</button>}
    </div>
  )
}

export function Toast({ toast, onClose }) {
  if (!toast) return null
  const ok = toast.kind !== 'error'
  return (
    <div role="status" className="fixed bottom-6 right-6 z-50 flex max-w-sm items-start gap-3 rounded-2xl border border-slate-900/10 bg-white/60 p-4 shadow-lg">
      {ok ? <CheckCircle2 className="mt-0.5 size-5 text-green-600" /> : <AlertCircle className="mt-0.5 size-5 text-red-600" />}
      <p className="flex-1 text-sm text-slate-700">{toast.message}</p>
      <button onClick={onClose} aria-label="Dismiss" className="text-slate-500 hover:text-slate-600"><X className="size-4" /></button>
    </div>
  )
}

export function TagInput({ value, onChange, placeholder = 'Add…', suggestions = [] }) {
  const [text, setText] = useState('')
  const [showAll, setShowAll] = useState(false)
  const add = (t) => {
    const v = t.trim()
    if (v && !value.some((x) => x.toLowerCase() === v.toLowerCase())) onChange([...value, v])
    setText('')
  }
  // Unused suggestions; while typing, only those that match. Collapsed to one row's worth until "more" is clicked.
  const LIMIT = 10
  const q = text.trim().toLowerCase()
  const unused = suggestions.filter((s) => !value.some((v) => v.toLowerCase() === s.toLowerCase()))
  const matching = q ? unused.filter((s) => s.toLowerCase().includes(q)) : unused
  const remaining = q || showAll ? matching : matching.slice(0, LIMIT)
  const hidden = matching.length - remaining.length
  return (
    <div>
      <div className="flex min-h-10 flex-wrap items-center gap-1.5 rounded-xl border border-slate-900/15 bg-white/60 p-1.5 focus-within:border-brand-500 focus-within:ring-2 focus-within:ring-brand-100">
        {value.map((t) => (
          <span key={t} className="inline-flex items-center gap-1 rounded-md bg-brand-50 px-2 py-1 text-xs font-medium text-brand-700">
            {t}
            <button type="button" aria-label={`Remove ${t}`} onClick={() => onChange(value.filter((x) => x !== t))} className="hover:text-brand-900">
              <X className="size-3" />
            </button>
          </span>
        ))}
        <input
          className="min-w-24 flex-1 bg-transparent px-1 text-sm outline-none"
          value={text}
          placeholder={placeholder}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); add(text) }
            if (e.key === 'Backspace' && !text && value.length) onChange(value.slice(0, -1))
          }}
          onBlur={() => text && add(text)}
        />
      </div>
      {remaining.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {remaining.map((s) => (
            <button type="button" key={s} onMouseDown={(e) => e.preventDefault()} onClick={() => add(s)} className="rounded-md border border-dashed border-slate-900/15 px-2 py-0.5 text-xs text-slate-500 hover:border-brand-500 hover:text-brand-600">
              + {s}
            </button>
          ))}
          {hidden > 0 && (
            <button type="button" onClick={() => setShowAll(true)} className="rounded-md px-2 py-0.5 text-xs font-medium text-brand-700 hover:underline">
              Show {hidden} more
            </button>
          )}
          {showAll && !q && matching.length > LIMIT && (
            <button type="button" onClick={() => setShowAll(false)} className="rounded-md px-2 py-0.5 text-xs font-medium text-slate-500 hover:underline">
              Show less
            </button>
          )}
        </div>
      )}
    </div>
  )
}

export function PageHeader({ title, subtitle, actions }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-ink">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-slate-500">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  )
}

export function initials(name = '') {
  return name.split(' ').filter(Boolean).slice(0, 2).map((p) => p[0]).join('').toUpperCase()
}

const AVATAR_COLORS = ['bg-brand-100 text-brand-800', 'bg-emerald-100 text-emerald-700', 'bg-amber-100 text-amber-700',
  'bg-sky-100 text-sky-700', 'bg-rose-100 text-rose-700', 'bg-violet-100 text-violet-700', 'bg-teal-100 text-teal-700']
export function Avatar({ name, size = 'md' }) {
  const n = [...(name || '')].reduce((a, ch) => a + ch.charCodeAt(0), 0)
  const s = { sm: 'size-8 text-xs', md: 'size-11 text-sm', lg: 'size-16 text-xl' }[size]
  return <div className={cx('flex shrink-0 items-center justify-center rounded-full font-semibold', s, AVATAR_COLORS[n % AVATAR_COLORS.length])}>{initials(name)}</div>
}
