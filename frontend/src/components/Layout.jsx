import { Database, LayoutDashboard, Mail, Menu, Search, Send, UserRound, X } from 'lucide-react'
import { Suspense, useState } from 'react'
import { Link, NavLink, Navigate, Outlet, useLocation } from 'react-router-dom'
import { useApp } from '../state'
import { Avatar, Spinner, cx } from './ui'

const NAV = [
  { to: '/dashboard', label: 'Overview', icon: LayoutDashboard },
  { to: '/discover', label: 'Discover', icon: Search },
  { to: '/outreach', label: 'Outreach', icon: Send },
  { to: '/profile', label: 'My profile', icon: UserRound },
  { to: '/data', label: 'Data & sources', icon: Database },
]

export function Logo({ className }) {
  return (
    <Link to="/" aria-label="FounderConnect home" className={cx('flex items-center gap-2.5 text-ink', className)}>
      <img src="/favicon.svg" alt="" className="size-8 drop-shadow-[0_2px_6px_rgb(11_95_86/.35)]" />
      <span className="font-display text-[1.2rem] font-bold leading-none tracking-[-0.035em]">
        Founder<span className="bg-gradient-to-r from-brand-700 to-brand-500 bg-clip-text text-transparent">Connect</span>
      </span>
    </Link>
  )
}

function Sidebar({ onNavigate }) {
  const { candidate, status } = useApp()
  const llm = status?.llm
  return (
    <div className="flex h-full flex-col">
      <div className="px-5 py-5"><Logo /></div>
      <nav className="flex-1 space-y-1 px-3" aria-label="Main">
        {NAV.map(({ to, label, icon: Icon }) => (
          <NavLink key={to} to={to} onClick={onNavigate}
            className={({ isActive }) => cx('flex items-center gap-3 rounded-3xl px-3 py-2 text-sm font-medium transition',
              isActive ? 'bg-white/80 text-brand-700 shadow-[0_1px_0_rgb(255_255_255),0_4px_14px_-6px_rgb(15_31_29/.18)]' : 'text-slate-600 hover:bg-white/50 hover:text-slate-900')}>
            <Icon className="size-4" />
            {label}
          </NavLink>
        ))}
      </nav>
      <div className="space-y-3 border-t border-white/60 p-4">
        <div className="rounded-xl bg-white/45 p-3 text-xs text-slate-600">
          <div className="mb-1 flex items-center gap-2 font-medium text-slate-700">
            <span className={cx('size-2 rounded-full', llm?.available ? 'bg-green-500' : 'bg-amber-500')} />
            {llm?.available ? `AI: ${llm.model}` : 'AI: template mode'}
          </div>
          <div className="flex items-center gap-2">
            <Mail className="size-3" /> Test inbox only
          </div>
          {status?.storage === 'ephemeral' && (
            <p className="mt-2 text-amber-700">Demo hosting: your profile and drafts may reset after a few minutes of inactivity.</p>
          )}
        </div>
        {candidate && (
          <Link to="/profile" onClick={onNavigate} className="flex items-center gap-3 rounded-xl p-1 hover:bg-white/45">
            <Avatar name={candidate.name} size="sm" />
            <div className="min-w-0">
              <div className="truncate text-sm font-medium">{candidate.name}</div>
              <div className="truncate text-xs text-slate-500">{candidate.preferences?.preferred_role || 'Set preferences'}</div>
            </div>
          </Link>
        )}
      </div>
    </div>
  )
}

export default function Layout() {
  const { candidateId, candidate, loading } = useApp()
  const [open, setOpen] = useState(false)
  const { pathname } = useLocation()
  if (!candidateId && pathname === '/data') {
    // Public view of the dataset for visitors without a profile.
    return (
      <div className="min-h-full">
        <header className="glass sticky top-2 z-30 mx-2 mt-2 rounded-3xl">
          <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
            <Logo />
            <Link to="/onboarding" className="text-sm font-medium text-brand-600">Get started →</Link>
          </div>
        </header>
        <main className="mx-auto max-w-6xl px-4 py-8 sm:px-8"><Suspense fallback={<Spinner />}><Outlet /></Suspense></main>
      </div>
    )
  }
  if (!candidateId) return <Navigate to="/onboarding" replace />
  if (loading || !candidate) return <Spinner label="Loading your workspace…" />
  if (!candidate.preferences) return <Navigate to="/onboarding?step=3" replace />
  return (
    <div className="flex min-h-full">
      <aside className="glass fixed inset-y-3 left-3 hidden w-60 overflow-hidden rounded-[28px] lg:block">
        <Sidebar />
      </aside>
      {open && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-slate-900/20 backdrop-blur-sm" onClick={() => setOpen(false)} />
          <aside className="glass-strong absolute inset-y-2 left-2 w-64 rounded-[28px]">
            <button className="absolute right-3 top-5 text-slate-500" onClick={() => setOpen(false)} aria-label="Close menu"><X className="size-5" /></button>
            <Sidebar onNavigate={() => setOpen(false)} />
          </aside>
        </div>
      )}
      <div className="min-w-0 flex-1 lg:pl-[16.5rem]">
        <header className="sticky top-0 z-30 flex items-center gap-3 glass m-2 rounded-3xl px-4 py-3 lg:hidden">
          <button onClick={() => setOpen(true)} aria-label="Open menu"><Menu className="size-5" /></button>
          <Logo />
        </header>
        <main className="mx-auto max-w-6xl px-4 py-8 sm:px-8">
          <Suspense fallback={<Spinner />}><Outlet /></Suspense>
        </main>
      </div>
    </div>
  )
}
