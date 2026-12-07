import { lazy, Suspense } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import Layout from './components/Layout'
import { Spinner, Toast } from './components/ui'
import Landing from './pages/Landing'
import { AppProvider, useApp } from './state'

// The landing page ships in the main bundle; every other page is a separate chunk loaded on first visit.
const ComposeEmail = lazy(() => import('./pages/ComposeEmail'))
const Dashboard = lazy(() => import('./pages/Dashboard'))
const DataSources = lazy(() => import('./pages/DataSources'))
const Discover = lazy(() => import('./pages/Discover'))
const FounderProfile = lazy(() => import('./pages/FounderProfile'))
const Onboarding = lazy(() => import('./pages/Onboarding'))
const Outreach = lazy(() => import('./pages/Outreach'))
const Profile = lazy(() => import('./pages/Profile'))

function ToastHost() {
  const { toast, clearToast } = useApp()
  return <Toast toast={toast} onClose={clearToast} />
}

export default function App() {
  return (
    <AppProvider>
      <BrowserRouter>
        <Suspense fallback={<Spinner label="Loading…" />}>
        <Routes>
          <Route path="/" element={<Landing />} />
          <Route path="/onboarding" element={<Onboarding />} />
          <Route element={<Layout />}>
            <Route path="/dashboard" element={<Dashboard />} />
            <Route path="/discover" element={<Discover />} />
            <Route path="/founders/:id" element={<FounderProfile />} />
            <Route path="/compose/:founderId" element={<ComposeEmail />} />
            <Route path="/outreach" element={<Outreach />} />
            <Route path="/profile" element={<Profile />} />
            <Route path="/data" element={<DataSources />} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
        </Suspense>
        <ToastHost />
      </BrowserRouter>
    </AppProvider>
  )
}
