import { Play, X } from 'lucide-react'
import { useEffect, useRef } from 'react'

export const DEMO_VIDEO = '/demo/founderconnect-demo.mp4'
export const DEMO_POSTER = '/demo/founderconnect-demo-poster.jpg'

// Full-screen player for the product walkthrough (recorded from the real app).
export function DemoVideoModal({ open, onClose }) {
  const video = useRef()
  const closeBtn = useRef()
  useEffect(() => {
    if (!open) return
    const onKey = (e) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    closeBtn.current?.focus()
    video.current?.play().catch(() => {})
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])
  if (!open) return null
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-xl" role="dialog" aria-modal="true"
      aria-label="How FounderConnect works" onClick={onClose}>
      <div className="relative w-full max-w-5xl" onClick={(e) => e.stopPropagation()}>
        <button ref={closeBtn} onClick={onClose} aria-label="Close video"
          className="absolute -top-10 right-0 flex items-center gap-1 text-sm text-white/80 hover:text-white">
          <X className="size-5" /> Close
        </button>
        <video ref={video} src={DEMO_VIDEO} poster={DEMO_POSTER} controls autoPlay muted playsInline
          className="aspect-video w-full rounded-3xl bg-black shadow-2xl ring-1 ring-white/20">
          Your browser cannot play this video.
        </video>
        <p className="mt-3 text-center text-xs text-white/60">A two-minute walkthrough recorded from the real app, using the fictional sample CV.</p>
      </div>
    </div>
  )
}

// Clickable preview card that opens the player.
export function DemoVideoThumb({ onOpen }) {
  return (
    <button onClick={onOpen} className="group relative block w-full glass overflow-hidden rounded-[28px] p-1.5"
      aria-label="Watch how it works: two-minute video">
      <img src={DEMO_POSTER} alt="" className="aspect-video w-full rounded-[22px] object-cover" loading="lazy" decoding="async"
        srcSet="/demo/founderconnect-demo-poster-800.webp 800w, /demo/founderconnect-demo-poster-1280.webp 1280w"
        sizes="(min-width: 1024px) 560px, 100vw" width="1280" height="720" />
      <span className="absolute inset-0 flex items-center justify-center bg-slate-900/10 transition group-hover:bg-slate-900/25">
        <span className="flex items-center gap-2 glass-strong rounded-full px-5 py-3 text-sm font-semibold text-brand-700 shadow-lg transition group-hover:scale-105">
          <Play className="size-5 fill-brand-600 text-brand-600" /> Watch how it works
        </span>
      </span>
    </button>
  )
}
