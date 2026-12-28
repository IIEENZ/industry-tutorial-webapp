import { Orbit, SquarePlay } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import type { Category, Machine } from '../../../shared/types.ts'
import { useLoad } from '../api.ts'
import { Layout } from '../components/Layout.tsx'
import { MachineArt } from '../components/MachineArt.tsx'
import { useSession } from '../session.ts'
import { t } from '../i18n.ts'

export function Home() {
  const { can } = useSession()
  const { data, error, reload } = useLoad<Category[]>('/api/catalog')
  const [params] = useSearchParams()
  const [openCard, setOpenCard] = useState<number>()
  const categories = data?.filter((c) => c.machines.length) ?? []
  const picked = categories.find((c) => String(c.id) === params.get('category'))
  const shown = picked ? [picked] : categories
  // แตะนอกการ์ดเพื่อพับกลับ (สำหรับจอสัมผัสที่ไม่มี hover)
  useEffect(() => {
    const close = (e: PointerEvent) => !(e.target as Element).closest('.machine') && setOpenCard(undefined)
    document.addEventListener('pointerdown', close)
    return () => document.removeEventListener('pointerdown', close)
  }, [])
  return (
    <Layout title={t('เครื่องมือและเครื่องจักร')} count={data && shown.reduce((n, c) => n + c.machines.length, 0)} ai
      tabs={[{ label: t('ทั้งหมด'), to: '/', current: !picked }, ...categories.map((c) => ({ label: c.name, to: `/?category=${c.id}`, current: c === picked }))]}>
          {error && <div className="empty"><p>{error}</p><button className="btn primary" onClick={reload}>{t('ลองใหม่')}</button></div>}
          {data && !categories.length && (
            <div className="empty"><p>{t('ยังไม่มีเครื่องในระบบ')}</p>{can('administer') && <Link className="btn primary" to="/admin/machines">{t('เพิ่มประเภทและเครื่อง')}</Link>}</div>
          )}
          {shown.map((c) => (
            <section key={c.id} className="category">
              {!picked && <h2>{c.name}</h2>}
              <div className="machines">
                {c.machines.map((m) => <MachineCard key={m.id} machine={m} open={openCard === m.id} onOpen={() => setOpenCard(m.id)} />)}
              </div>
            </section>
          ))}
    </Layout>
  )
}

function MachineCard({ machine: m, open, onOpen }: { machine: Machine; open: boolean; onOpen: () => void }) {
  return (
    <article className={open ? 'machine open' : 'machine'}>
      <div className="card" onClick={onOpen}>
        <MachineArt machine={m} />
        <div className="choices">
          <Link to={`/machines/${m.slug}/simulator`} aria-label={`${t('ซิมูเลเตอร์')} ${m.name}`}><Orbit aria-hidden />{t('ซิมูเลเตอร์')}</Link>
          <Link to={`/machines/${m.slug}/tutorial`} aria-label={`${t('คลิปสอน')} ${m.name}`}><SquarePlay aria-hidden />{t('คลิปสอน')}</Link>
        </div>
      </div>
      <h3>{m.name}</h3>
      <p>{m.description}</p>
    </article>
  )
}
