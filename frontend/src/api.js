// Tiny fetch wrapper. In dev, Vite proxies /api to the FastAPI server;
// in production the API serves the built frontend from the same origin.
const BASE = import.meta.env.VITE_API_URL || ''
export const TOKEN_KEY = 'founderconnect.session'

// Anonymous session token returned when the profile was created. The backend
// only serves a profile, its drafts and its outreach to requests carrying it.
const authHeaders = () => {
  const t = localStorage.getItem(TOKEN_KEY)
  return t ? { 'X-Session-Token': t } : {}
}

export class ApiError extends Error {
  constructor(message, status) {
    super(message)
    this.status = status
  }
}

async function request(path, { method = 'GET', body, form } = {}) {
  let res
  try {
    res = await fetch(`${BASE}/api${path}`, {
      method,
      headers: { ...authHeaders(), ...(!form && body ? { 'Content-Type': 'application/json' } : {}) },
      body: form || (body ? JSON.stringify(body) : undefined),
    })
  } catch {
    throw new ApiError('Cannot reach the FounderConnect API. Is the backend running on port 8000?', 0)
  }
  const text = await res.text()
  const data = text ? JSON.parse(text) : null
  if (!res.ok) {
    let msg = data?.detail ?? res.statusText
    if (Array.isArray(msg)) msg = msg.map((d) => `${d.loc?.slice(-1)[0]}: ${d.msg}`).join('; ')
    throw new ApiError(msg, res.status)
  }
  return data
}

const qs = (params) => {
  const p = new URLSearchParams()
  Object.entries(params).forEach(([k, v]) => v !== '' && v !== undefined && v !== null && p.set(k, v))
  const s = p.toString()
  return s ? `?${s}` : ''
}

export const api = {
  status: () => request('/system/status'),
  uploadResume: (file) => {
    const form = new FormData()
    form.append('file', file)
    return request('/profile/upload', { method: 'POST', form })
  },
  createProfile: (p) => request('/profile', { method: 'POST', body: p }),
  startDemo: () => request('/demo', { method: 'POST' }),
  deleteProfile: (id) => request(`/profile/${id}`, { method: 'DELETE' }),
  // Keep the CV file with the profile so it can be attached to test emails.
  attachResumeFile: (id, file) => {
    const form = new FormData()
    form.append('file', file)
    return request(`/profile/${id}/resume`, { method: 'PUT', form })
  },
  removeResumeFile: (id) => request(`/profile/${id}/resume`, { method: 'DELETE' }),
  downloadResumeFile: async (id, filename) => {
    const res = await fetch(`${BASE}/api/profile/${id}/resume`, { headers: authHeaders() })
    if (!res.ok) throw new ApiError('Download failed', res.status)
    const url = URL.createObjectURL(await res.blob())
    Object.assign(document.createElement('a'), { href: url, download: filename }).click()
    URL.revokeObjectURL(url)
  },
  getProfile: (id) => request(`/profile/${id}`),
  updateProfile: (id, p) => request(`/profile/${id}`, { method: 'PUT', body: p }),
  savePreferences: (id, p) => request(`/profile/${id}/preferences`, { method: 'PUT', body: p }),
  matches: (cid, params = {}) => request(`/matches/${cid}${qs(params)}`),
  founders: (params = {}) => request(`/founders${qs(params)}`),
  founder: (id, cid) => request(`/founders/${id}${qs({ candidate_id: cid })}`),
  recheckEmail: (id) => request(`/founders/${id}/recheck-email`, { method: 'POST' }),
  toggleSaved: (cid, fid) => request('/saved', { method: 'POST', body: { candidate_id: cid, founder_id: fid } }),
  generateEmail: (cid, fid, tone) =>
    request('/emails/generate', { method: 'POST', body: { candidate_id: cid, founder_id: fid, tone } }),
  batchGenerate: (cid, founderIds, tone, overwrite = false) =>
    request('/emails/batch', { method: 'POST', body: { candidate_id: cid, founder_ids: founderIds, tone, overwrite } }),
  generateMessage: (oid, kind, tone) => request(`/emails/${oid}/messages`, { method: 'POST', body: { kind, tone } }),
  updateMessage: (oid, kind, d) => request(`/emails/${oid}/messages/${kind}`, { method: 'PUT', body: d }),
  sendMessage: (oid, kind, attachResume = false) =>
    request(`/emails/${oid}/messages/${kind}/test-send`, { method: 'POST', body: { attach_resume: attachResume } }),
  analytics: (cid, days) => request(`/analytics/${cid}?days=${days}`),
  getDraft: (oid) => request(`/emails/${oid}`),
  updateDraft: (oid, d) => request(`/emails/${oid}`, { method: 'PUT', body: d }),
  testSend: (oid, attachResume = true) => request(`/emails/${oid}/test-send`, { method: 'POST', body: { attach_resume: attachResume } }),
  outreach: (cid) => request(`/outreach/${cid}`),
  setStatus: (oid, status, note = '') => request(`/outreach/${oid}/status`, { method: 'PATCH', body: { status, note } }),
  deleteOutreach: (oid) => request(`/outreach/${oid}`, { method: 'DELETE' }),
  dashboard: (cid) => request(`/dashboard/${cid}`),
  devInbox: () => request('/dev/inbox'),
  exportOutreach: async (cid) => {
    const res = await fetch(`${BASE}/api/outreach/${cid}/export.csv`, { headers: authHeaders() })
    if (!res.ok) throw new ApiError('Export failed', res.status)
    const url = URL.createObjectURL(await res.blob())
    const a = Object.assign(document.createElement('a'), { href: url, download: 'founderconnect-outreach.csv' })
    a.click()
    URL.revokeObjectURL(url)
  },
}
