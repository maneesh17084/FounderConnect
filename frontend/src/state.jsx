import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { TOKEN_KEY, api } from './api'

const Ctx = createContext(null)
const KEY = 'founderconnect.candidateId'

// Only a profile id is kept in localStorage. All resume-derived data and
// outreach records live in the backend database.
export function AppProvider({ children }) {
  const [candidateId, setCandidateIdState] = useState(() => Number(localStorage.getItem(KEY)) || null)
  const [candidate, setCandidate] = useState(null)
  const [status, setStatus] = useState(null)
  const [loading, setLoading] = useState(!!candidateId)
  const [toast, setToast] = useState(null)

  // setCandidateId(id, token): token is given once, when the profile is created.
  const setCandidateId = useCallback((id, token) => {
    if (id) localStorage.setItem(KEY, String(id))
    else localStorage.removeItem(KEY)
    if (token) localStorage.setItem(TOKEN_KEY, token)
    if (!id) localStorage.removeItem(TOKEN_KEY)
    setCandidateIdState(id)
  }, [])

  const refreshCandidate = useCallback(async () => {
    if (!candidateId) {
      setCandidate(null)
      setLoading(false)
      return null
    }
    try {
      const c = await api.getProfile(candidateId)
      setCandidate(c)
      return c
    } catch (e) {
      if (e.status === 404) setCandidateId(null)
      return null
    } finally {
      setLoading(false)
    }
  }, [candidateId, setCandidateId])

  useEffect(() => {
    refreshCandidate()
  }, [refreshCandidate])

  useEffect(() => {
    api.status().then(setStatus).catch(() => setStatus(null))
  }, [])

  const notify = useCallback((message, kind = 'success') => {
    const id = Date.now() + Math.random()
    setToast({ message, kind, id })
    setTimeout(() => setToast((t) => (t?.id === id ? null : t)), kind === 'error' ? 7000 : 4000)
  }, [])

  return (
    <Ctx.Provider
      value={{ candidateId, setCandidateId, candidate, setCandidate, refreshCandidate, loading, status, toast, notify,
        clearToast: () => setToast(null) }}
    >
      {children}
    </Ctx.Provider>
  )
}

export const useApp = () => useContext(Ctx)
