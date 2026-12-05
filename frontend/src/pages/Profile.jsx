import { RotateCcw, Save } from 'lucide-react'
import { useEffect, useState } from 'react'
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
      <div className="grid gap-6 lg:grid-cols-5">
        <Card className="p-6 lg:col-span-3"><ProfileForm value={profile} onChange={setProfile} /></Card>
        <div className="lg:col-span-2">
          <Card className="p-6">
            <h2 className="mb-4 font-semibold">Preferences</h2>
            <PreferencesForm value={prefs} onChange={setPrefs} />
          </Card>
        </div>
      </div>
    </div>
  )
}
