import { Check, ChevronDown, Search } from 'lucide-react'
import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { cx } from './ui'

const DOTS = {
  slate: 'bg-slate-400', amber: 'bg-amber-500', blue: 'bg-sky-500', violet: 'bg-violet-500',
  green: 'bg-emerald-500', red: 'bg-red-500', brand: 'bg-brand-500',
}

// Options: strings, or { value, label, hint?, dot?, icon?, group? }.
const normalise = (options) => options.map((o) => (typeof o === 'string' || typeof o === 'number'
  ? { value: o, label: String(o) } : o))

/**
 * Glass dropdown that replaces the native <select>.
 * ARIA "select-only combobox": a button with role=combobox owning a listbox. Keyboard: Enter / Space / arrows
 * open it; arrows, Home, End and type-ahead move; Enter selects; Esc closes. Long lists get a filter box.
 * The list is portalled to <body> so cards, tables and modals with overflow-hidden never clip it.
 */
export default function Select({
  value, onChange, options, label, id, size = 'md', className, placeholder = 'Select…',
  searchable, menuWidth, align = 'left', disabled,
}) {
  const opts = useMemo(() => normalise(options), [options])
  const autoId = useId()
  const listId = `${id || autoId}-list`
  const btn = useRef(null)
  const list = useRef(null)
  const search = useRef(null)
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const [query, setQuery] = useState('')
  const [pos, setPos] = useState(null)
  const typed = useRef({ text: '', t: 0 })
  const canSearch = searchable ?? opts.length > 8

  const selected = opts.find((o) => o.value === value)
  const q = query.trim().toLowerCase()
  // While filtering: name matches first, then matches in the description only (groups are dropped).
  const shown = q
    ? [...opts.filter((o) => o.label.toLowerCase().includes(q)),
       ...opts.filter((o) => !o.label.toLowerCase().includes(q) && (o.hint || '').toLowerCase().includes(q))]
      .map((o) => ({ ...o, group: undefined }))
    : opts

  const place = useCallback(() => {
    const r = btn.current?.getBoundingClientRect()
    if (!r) return
    const width = Math.max(r.width, menuWidth || 0, 180)
    const below = window.innerHeight - r.bottom
    const up = below < 280 && r.top > below
    const maxH = Math.min(340, (up ? r.top : below) - 16)
    let left = align === 'right' ? r.right - width : r.left
    left = Math.max(8, Math.min(left, window.innerWidth - width - 8))
    setPos({ left, width, maxH, ...(up ? { bottom: window.innerHeight - r.top + 6 } : { top: r.bottom + 6 }) })
  }, [menuWidth, align])

  const openMenu = () => {
    if (disabled) return
    setQuery('')
    setActive(Math.max(0, opts.findIndex((o) => o.value === value)))
    place()
    setOpen(true)
  }
  const close = (focus = true) => {
    setOpen(false)
    if (focus) btn.current?.focus()
  }
  const choose = (o) => {
    if (!o) return
    if (o.value !== value) onChange(o.value)
    close()
  }

  useLayoutEffect(() => {
    if (!open) return
    place()
    const onMove = (e) => { if (!list.current?.contains(e.target)) place() }
    window.addEventListener('resize', place)
    window.addEventListener('scroll', onMove, true)
    return () => { window.removeEventListener('resize', place); window.removeEventListener('scroll', onMove, true) }
  }, [open, place])

  useEffect(() => {
    if (!open) return
    if (canSearch) search.current?.focus()
    const onDown = (e) => {
      if (!btn.current?.contains(e.target) && !list.current?.contains(e.target)) close(false)
    }
    document.addEventListener('mousedown', onDown)
    return () => document.removeEventListener('mousedown', onDown)
  }, [open, canSearch])

  useEffect(() => {
    if (open) list.current?.querySelector(`[data-index="${active}"]`)?.scrollIntoView({ block: 'nearest' })
  }, [active, open])

  useEffect(() => { setActive(0) }, [query])

  const onKey = (e) => {
    if (!open) {
      if (['Enter', ' ', 'ArrowDown', 'ArrowUp'].includes(e.key)) { e.preventDefault(); openMenu() }
      return
    }
    const last = shown.length - 1
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive((i) => Math.min(last, i + 1)) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((i) => Math.max(0, i - 1)) }
    else if (e.key === 'Home') { e.preventDefault(); setActive(0) }
    else if (e.key === 'End') { e.preventDefault(); setActive(last) }
    else if (e.key === 'Enter') { e.preventDefault(); choose(shown[active]) }
    else if (e.key === 'Escape') { e.preventDefault(); close() }
    else if (e.key === 'Tab') close(false)
    else if (!canSearch && e.key.length === 1) {
      const now = Date.now()
      typed.current = { text: (now - typed.current.t < 700 ? typed.current.text : '') + e.key.toLowerCase(), t: now }
      const i = shown.findIndex((o) => o.label.toLowerCase().startsWith(typed.current.text))
      if (i >= 0) setActive(i)
    }
  }

  const sizes = size === 'sm'
    ? 'h-8 rounded-full px-3 text-xs gap-1.5'
    : 'h-10 rounded-xl px-3 text-sm gap-2'
  let lastGroup

  return (
    <>
      <button
        ref={btn} id={id} type="button" role="combobox" aria-haspopup="listbox" aria-expanded={open}
        aria-controls={listId} aria-label={label} disabled={disabled}
        aria-activedescendant={open && shown[active] ? `${listId}-${active}` : undefined}
        onClick={() => (open ? close() : openMenu())} onKeyDown={onKey}
        className={cx('group flex w-full items-center justify-between border border-slate-900/10 bg-white/70 text-left text-slate-800',
          'shadow-[inset_0_1px_0_rgb(255_255_255/.9),0_1px_2px_rgb(15_31_29/.04)] outline-none transition',
          'hover:bg-white/90 focus-visible:border-brand-400 focus-visible:ring-4 focus-visible:ring-brand-200/50 disabled:opacity-50',
          open && 'border-brand-400 bg-white/90 ring-4 ring-brand-200/50', sizes, className)}>
        <span className="flex min-w-0 items-center gap-2">
          {selected?.dot && <span className={cx('size-2 shrink-0 rounded-full', DOTS[selected.dot] || selected.dot)} />}
          {selected?.icon && <selected.icon className="size-4 shrink-0 text-brand-600" />}
          <span className={cx('truncate', !selected && 'text-slate-400')}>{selected ? selected.label : placeholder}</span>
        </span>
        <ChevronDown className={cx('size-4 shrink-0 text-slate-400 transition-transform duration-200', open && 'rotate-180 text-brand-600')} />
      </button>

      {open && pos && createPortal(
        <div ref={list} style={{ position: 'fixed', left: pos.left, width: pos.width, top: pos.top, bottom: pos.bottom, zIndex: 60 }}
          className="glass-strong fc-pop overflow-hidden rounded-2xl p-1.5" onKeyDown={onKey}>
          {canSearch && (
            <div className="relative mb-1.5">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-slate-400" />
              <input ref={search} value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Type to filter…"
                aria-label={`Filter ${label || 'options'}`} aria-controls={listId}
                aria-activedescendant={shown[active] ? `${listId}-${active}` : undefined}
                className="h-8 w-full rounded-xl border border-slate-900/10 bg-white/80 pl-8 pr-2 text-sm outline-none focus:border-brand-400" />
            </div>
          )}
          <ul id={listId} role="listbox" aria-label={label} className="overflow-y-auto overscroll-contain" style={{ maxHeight: pos.maxH - (canSearch ? 44 : 0) }}>
            {shown.length === 0 && <li className="px-3 py-2 text-sm text-slate-400">No matches</li>}
            {shown.map((o, i) => {
              const header = o.group && o.group !== lastGroup ? o.group : null
              lastGroup = o.group
              const isSel = o.value === value
              return (
                <li key={`${o.group || ''}${o.value}`} role="presentation">
                  {header && <div className="px-3 pb-1 pt-2 text-[10px] font-semibold uppercase tracking-wider text-slate-400">{header}</div>}
                  <div id={`${listId}-${i}`} data-index={i} role="option" aria-selected={isSel}
                    onMouseEnter={() => setActive(i)} onMouseDown={(e) => e.preventDefault()} onClick={() => choose(o)}
                    className={cx('flex cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-sm transition-colors',
                      i === active ? 'bg-brand-600/10 text-brand-800' : 'text-slate-700',
                      isSel && 'font-semibold text-brand-700')}>
                    {o.dot && <span className={cx('size-2 shrink-0 rounded-full', DOTS[o.dot] || o.dot)} />}
                    {o.icon && <o.icon className={cx('size-4 shrink-0', isSel || i === active ? 'text-brand-600' : 'text-slate-400')} />}
                    <span className="min-w-0 flex-1">
                      <span className="block truncate">{o.label}</span>
                      {o.hint && <span className="block truncate text-xs font-normal text-slate-500">{o.hint}</span>}
                    </span>
                    {isSel && <Check className="size-4 shrink-0 text-brand-600" />}
                  </div>
                </li>
              )
            })}
          </ul>
        </div>,
        document.body,
      )}
    </>
  )
}
