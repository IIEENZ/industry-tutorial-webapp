import { BookText, ChevronDown, ClipboardList, House, LogOut, Menu as Lines, Settings, Sparkle, UserRound } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { Link, NavLink, useLocation } from 'react-router'
import { APP_NAME } from '../../../shared/app.ts'
import { ROLE_LABEL } from '../../../shared/permissions.ts'
import { useSession } from '../session.ts'
import { useChat } from '../useChat.ts'
import { ChatPanel } from './Chat.tsx'
import { LangMenu } from './LangMenu.tsx'
import { Menu } from './Menu.tsx'
import { t, translateAny } from '../i18n.ts'

export interface Tab { label: string; to: string; current: boolean }

interface Props {
  title: ReactNode
  /** จำนวนรายการ แสดงในวงเล็บต่อท้ายหัวข้อ */
  count?: number
  /** ปุ่มทางขวาของหัวข้อ */
  actions?: ReactNode
  tabs?: Tab[]
  /** มีปุ่มรูปดาวสำหรับเปิดแผง Homemade AI (ซ่อนไว้ก่อน) */
  ai?: boolean
  children: ReactNode
}

/** โครงของทุกหน้าหลังเข้าสู่ระบบ: แถบบน เมนูซ้าย หัวข้อ แท็บ และเนื้อหา */
export function Layout({ title, count, actions, tabs, ai, children }: Props) {
  const { user, signOut } = useSession()
  const [chatOpen, setChatOpen] = useState(false)
  const chat = useChat()
  return (
    <>
      <header className="top">
        <div className="narrow-only"><Menu label={t('เมนูหลัก')} icon={<Lines />}><NavItems /></Menu></div>
        <Link className="brand" to="/"><Sparkle aria-hidden />{APP_NAME}</Link>
        <div className="top-tools">
          {ai && <button className="icon-btn with-text" aria-label="Homemade AI" aria-expanded={chatOpen} onClick={() => setChatOpen((o) => !o)}><Sparkle className="spark" aria-hidden /><span className="wide-only">Homemade AI</span></button>}
          <Menu label={t('บัญชีของฉัน')} icon={<UserRound aria-hidden />} align="right" text={<><span className="wide-only">{translateAny(user.name)}</span><ChevronDown aria-hidden /></>}>
            <div className="who"><strong>{translateAny(user.name)}</strong><span>{translateAny(ROLE_LABEL[user.role])}</span></div>
            <button onClick={signOut}><LogOut aria-hidden /> {t('ออกจากระบบ')}</button>
          </Menu>
          <LangMenu />
        </div>
      </header>
      <div className={ai && chatOpen ? 'frame with-chat' : 'frame'}>
        <nav className="side" aria-label={t('เมนูหลัก')}><NavItems /></nav>
        <main>
          <div className="page-head">
            <h1>{title}{count !== undefined && <span className="count"> ({count})</span>}</h1>
            {actions && <div className="actions">{actions}</div>}
          </div>
          {tabs && (
            <nav className="tabs" aria-label={t('หมวดในหน้านี้')}>
              {tabs.map((t) => <Link key={t.to} to={t.to} replace aria-current={t.current ? 'page' : undefined}>{t.label}</Link>)}
            </nav>
          )}
          <div className="page">{children}</div>
        </main>
        {ai && chatOpen && <ChatPanel chat={chat} onClose={() => setChatOpen(false)} />}
      </div>
    </>
  )
}

function NavItems() {
  const { can } = useSession()
  const inMachine = useLocation().pathname.startsWith('/machines/')
  return (
    <>
      <NavLink to="/" end data-close className={({ isActive }) => (isActive || inMachine ? 'active' : undefined)}><House aria-hidden />{t('หน้าแรก')}</NavLink>
      <NavLink to="/library" data-close><BookText aria-hidden />{t('ห้องสมุด')}</NavLink>
      <NavLink to="/scores" data-close><ClipboardList aria-hidden />{can('viewAllScores') ? t('คะแนนประเมิน') : t('คะแนนของฉัน')}</NavLink>
      {can('administer') && <><hr /><NavLink to="/admin" data-close><Settings aria-hidden />{t('จัดการระบบ')}</NavLink></>}
    </>
  )
}

export const machineTabs = (slug: string, current: 'tutorial' | 'simulator'): Tab[] => [
  { label: t('คลิปสอน'), to: `/machines/${slug}/tutorial`, current: current === 'tutorial' },
  { label: t('ซิมูเลเตอร์'), to: `/machines/${slug}/simulator`, current: current === 'simulator' },
]
