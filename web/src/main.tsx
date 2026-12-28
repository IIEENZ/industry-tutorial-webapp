import '@fontsource/ibm-plex-sans-thai/400.css'
import '@fontsource/ibm-plex-sans-thai/600.css'
import './styles.css'
import { StrictMode, useEffect, useMemo, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Link, Navigate, Route, Routes } from 'react-router'
import type { User } from '../../shared/types.ts'
import { api, messageOf } from './api.ts'
import { Layout } from './components/Layout.tsx'
import { Admin } from './pages/Admin.tsx'
import { Home } from './pages/Home.tsx'
import { Library } from './pages/Library.tsx'
import { Login } from './pages/Login.tsx'
import { Scores } from './pages/Scores.tsx'
import { Simulator } from './pages/Simulator.tsx'
import { Tutorial } from './pages/Tutorial.tsx'
import { SessionContext } from './session.ts'
import { t, useLang } from './i18n.ts'

function App() {
  useLang()
  const [me, setMe] = useState<{ user: User | null; demo: boolean }>()
  const [error, setError] = useState('')
  const load = () => {
    setError('')
    api<{ user: User | null; demo: boolean }>('/api/me').then(setMe, (err) => setError(messageOf(err)))
  }
  useEffect(load, [])
  useEffect(() => {
    const out = () => setMe((m) => m && { ...m, user: null })
    window.addEventListener('signed-out', out)
    return () => window.removeEventListener('signed-out', out)
  }, [])
  const session = useMemo(() => me?.user && {
    user: me.user,
    signOut: () => { api('/api/logout', 'POST').finally(() => setMe((m) => m && { ...m, user: null })) },
  }, [me?.user])

  if (error) return <main className="page"><div className="empty"><p>{error}</p><button className="btn primary" onClick={load}>{t('ลองใหม่')}</button></div></main>
  if (!me) return null
  if (!session) return <Login demo={me.demo} onLogin={(user) => setMe({ ...me, user })} />
  return (
    <SessionContext value={session}>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/machines/:slug/simulator" element={<Simulator />} />
        <Route path="/machines/:slug/tutorial" element={<Tutorial />} />
        <Route path="/library" element={<Library />} />
        <Route path="/scores" element={<Scores />} />
        <Route path="/admin" element={<Navigate to="/admin/users" replace />} />
        <Route path="/admin/:tab" element={<Admin />} />
        <Route path="*" element={<Layout title={t('ไม่พบหน้านี้')}><div className="empty"><p>{t('ลิงก์นี้ไม่มีอยู่ในระบบ')}</p><Link className="btn primary" to="/">{t('ไปหน้าแรก')}</Link></div></Layout>} />
      </Routes>
    </SessionContext>
  )
}

createRoot(document.getElementById('root')!).render(<StrictMode><BrowserRouter><App /></BrowserRouter></StrictMode>)
