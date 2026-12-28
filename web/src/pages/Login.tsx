import { Sparkle } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { APP_NAME } from '../../../shared/app.ts'
import { ROLE_LABEL, type Role } from '../../../shared/permissions.ts'
import type { User } from '../../../shared/types.ts'
import { api, messageOf } from '../api.ts'
import { LangMenu } from '../components/LangMenu.tsx'
import { t, translateAny } from '../i18n.ts'

const DEMO: [string, Role][] = [['new', 'trainee'], ['senior', 'senior'], ['manager', 'manager'], ['admin', 'admin']]

export function Login({ demo, onLogin }: { demo: boolean; onLogin: (u: User) => void }) {
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const login = async (username: string, password: string) => {
    setBusy(true)
    setError('')
    try {
      onLogin((await api<{ user: User }>('/api/login', 'POST', { username, password })).user)
    } catch (err) {
      setError(messageOf(err))
      setBusy(false)
    }
  }
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    login(String(f.get('username')), String(f.get('password')))
  }
  return (
    <main className="login">
      <header className="top"><span className="brand"><Sparkle aria-hidden />{APP_NAME}</span><LangMenu /></header>
      <div className="login-form">
        <h1>{t('เข้าสู่ระบบ')}</h1>
        <form onSubmit={submit}>
          <label>{t('ชื่อผู้ใช้')}<input name="username" autoComplete="username" autoCapitalize="none" required autoFocus /></label>
          <label>{t('รหัสผ่าน')}<input name="password" type="password" autoComplete="current-password" required /></label>
          {error && <p className="field-error" role="alert">{error}</p>}
          <button className="btn primary" disabled={busy}>{busy ? t('กำลังเข้าสู่ระบบ') : t('เข้าสู่ระบบ')}</button>
        </form>
        {demo && (
          <section className="demo">
            <h2>{t('บัญชีทดลอง')}</h2>
            <div>{DEMO.map(([name, role]) => <button key={name} className="btn" disabled={busy} onClick={() => login(name, 'demo1234')}>{translateAny(ROLE_LABEL[role])}</button>)}</div>
          </section>
        )}
      </div>
    </main>
  )
}
