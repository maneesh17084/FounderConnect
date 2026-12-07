import { Download, FileText, Paperclip, RotateCcw, Save, Trash2, Upload } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api } from '../api'
import PreferencesForm from '../components/PreferencesForm'
import ProfileForm, { cleanProfile, emptyProfile } from '../components/ProfileForm'
import { Button, Card, ErrorBox, PageHeader } from '../components/ui'
import { useApp } from '../state'

export default function Profile() {
  const { candidate, candidateId, setCandidate, setCandidateId, notify } = useApp()
  const nav = useNavigate()
  const [profile, setProfile] = useState(null)
  const [prefs, setPrefs] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (candidate) {
      const { preferences, id: _id, ...rest } = candidate
      setProfile({ ...emptyProfile(), ...rest })
      setPrefs(preferences)
    }
  }, [candidate])

  if (!profile) return null

  const save = async () => {
    setError('')
    if (!profile.name.trim()) return setError('Name is required.')
    setBusy(true)
    try {
      await api.updateProfile(candidateId, cleanProfile(profile))
      const c = await api.savePreferences(candidateId, prefs)
      setCandidate(c)
      notify('Profile updated. Your matches have been re-ranked.')
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }

  const startOver = async () => {
    if (!window.confirm('Delete this profile, its drafts and its outreach history, and start again from a new upload?')) return
    try {
      await api.deleteProfile(candidateId)
    } catch (e) {
      if (e.status !== 404) return notify(e.message, 'error')
    }
    setCandidateId(null)
    setCandidate(null)
    nav('/onboarding')
  }

  return (
    <div>
      <PageHeader title="My profile" subtitle="Changes re-rank your matches and are used in new email drafts."
        actions={<>
          <Button variant="ghost" icon={RotateCcw} onClick={startOver}>Start over with a new CV</Button>
          <Button icon={Save} loading={busy} onClick={save}>Save changes</Button>
        </>} />
      <div className="mb-4"><ErrorBox>{error}</ErrorBox></div>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
        <Card className="min-w-0 p-6 lg:col-span-3"><ProfileForm value={profile} onChange={setProfile} /></Card>
        <div className="min-w-0 space-y-6 lg:col-span-2">
          <ResumeCard />
          <Card className="p-6">
            <h2 className="mb-4 font-semibold">Preferences</h2>
            <PreferencesForm value={prefs} onChange={setPrefs} />
          </Card>
        </div>
      </div>
    </div>
  )
}

function ResumeCard() {
  const { candidate, candidateId, setCandidate, notify } = useApp()
  const [busy, setBusy] = useState('')
  const input = useRef()
  const cv = candidate?.resume

  const replace = async (file) => {
    if (!file) return
    if (!/\.(pdf|docx)$/i.test(file.name)) return notify('Please choose a PDF or DOCX file.', 'error')
    if (file.size > 4 * 1024 * 1024) return notify('That file is larger than 4 MB.', 'error')
    setBusy('upload')
    try {
      setCandidate(await api.attachResumeFile(candidateId, file))
      notify('CV saved. It will be attached to your test emails.')
    } catch (e) {
      notify(e.message, 'error')
    } finally {
      setBusy('')
      input.current.value = ''
    }
  }
  const remove = async () => {
    if (!window.confirm('Remove the stored CV file? Emails will be sent without an attachment.')) return
    setBusy('remove')
    try {
      setCandidate(await api.removeResumeFile(candidateId))
      notify('CV file removed.')
    } catch (e) {
      notify(e.message, 'error')
    } finally {
      setBusy('')
    }
  }

  return (
    <Card className="p-6">
      <h2 className="mb-1 flex items-center gap-2 font-semibold"><Paperclip className="size-4 text-brand-600" />CV attachment</h2>
      <p className="mb-4 text-xs text-slate-500">Attached to your test emails. Only your session can read it.</p>
      {cv ? (
        <div className="flex items-center gap-3 rounded-xl border border-slate-900/10 p-3">
          <FileText className="size-5 shrink-0 text-slate-400" />
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-medium">{cv.filename}</div>
            <div className="text-xs text-slate-500">{(cv.size / 1024).toFixed(0)} KB</div>
          </div>
          <button className="text-slate-500 hover:text-slate-700" aria-label="Download CV" title="Download"
            onClick={() => api.downloadResumeFile(candidateId, cv.filename).catch((e) => notify(e.message, 'error'))}>
            <Download className="size-4" />
          </button>
          <button className="text-slate-500 hover:text-red-600 disabled:opacity-50" aria-label="Remove CV" title="Remove" disabled={!!busy} onClick={remove}>
            <Trash2 className="size-4" />
          </button>
        </div>
      ) : (
        <p className="rounded-xl bg-white/45 p-3 text-sm text-slate-600">No CV file stored. Emails are sent without an attachment.</p>
      )}
      <input ref={input} type="file" accept=".pdf,.docx" className="hidden" onChange={(e) => replace(e.target.files[0])} />
      <Button className="mt-3" variant="secondary" size="sm" icon={Upload} loading={busy === 'upload'} onClick={() => input.current.click()}>
        {cv ? 'Replace file' : 'Upload CV file'}
      </Button>
    </Card>
  )
}
