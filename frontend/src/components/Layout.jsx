import { Database, LayoutDashboard, Mail, Menu, Search, Send, UserRound, X } from 'lucide-react'
import { useState } from 'react'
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
    <Link to="/" className={cx('flex items-center gap-2 font-semibold text-ink', className)}>
      <img src="/favicon.svg" alt="" className="size-7" />
      <span>FounderConnect</span>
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
            className={({ isActive }) => cx('flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition',
              isActive ? 'bg-brand-50 text-brand-700' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900')}>
            <Icon className="size-4" />
            {label}
          </NavLink>
        ))}
      </nav>
      <div className="space-y-3 border-t border-slate-200 p-4">
        <div className="rounded-lg bg-slate-50 p-3 text-xs text-slate-600">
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
          <Link to="/profile" onClick={onNavigate} className="flex items-center gap-3 rounded-lg p-1 hover:bg-slate-50">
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
        <header className="border-b border-slate-200 bg-white">
          <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
            <Logo />
            <Link to="/onboarding" className="text-sm font-medium text-brand-600">Get started →</Link>
          </div>
        </header>
        <main className="mx-auto max-w-6xl px-4 py-8 sm:px-8"><Outlet /></main>
      </div>
    )
  }
  if (!candidateId) return <Navigate to="/onboarding" replace />
  if (loading || !candidate) return <Spinner label="Loading your workspace…" />
  if (!candidate.preferences) return <Navigate to="/onboarding?step=3" replace />
  return (
    <div className="flex min-h-full">
      <aside className="fixed inset-y-0 left-0 hidden w-60 border-r border-slate-200 bg-white lg:block">
        <Sidebar />
      </aside>
      {open && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-slate-900/30" onClick={() => setOpen(false)} />
          <aside className="absolute inset-y-0 left-0 w-64 bg-white shadow-xl">
            <button className="absolute right-3 top-5 text-slate-500" onClick={() => setOpen(false)} aria-label="Close menu"><X className="size-5" /></button>
            <Sidebar onNavigate={() => setOpen(false)} />
          </aside>
        </div>
      )}
      <div className="flex-1 lg:pl-60">
        <header className="sticky top-0 z-30 flex items-center gap-3 border-b border-slate-200 bg-white/90 px-4 py-3 backdrop-blur lg:hidden">
          <button onClick={() => setOpen(true)} aria-label="Open menu"><Menu className="size-5" /></button>
          <Logo />
        </header>
        <main className="mx-auto max-w-6xl px-4 py-8 sm:px-8">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
