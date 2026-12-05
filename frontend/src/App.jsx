import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import Layout from './components/Layout'
import { Toast } from './components/ui'
import ComposeEmail from './pages/ComposeEmail'
import Dashboard from './pages/Dashboard'
import DataSources from './pages/DataSources'
import Discover from './pages/Discover'
import FounderProfile from './pages/FounderProfile'
import Landing from './pages/Landing'
import Onboarding from './pages/Onboarding'
import Outreach from './pages/Outreach'
import Profile from './pages/Profile'
import { AppProvider, useApp } from './state'

function ToastHost() {
  const { toast, clearToast } = useApp()
  return <Toast toast={toast} onClose={clearToast} />
}

export default function App() {
  return (
    <AppProvider>
      <BrowserRouter>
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
        <ToastHost />
      </BrowserRouter>
    </AppProvider>
  )
}
