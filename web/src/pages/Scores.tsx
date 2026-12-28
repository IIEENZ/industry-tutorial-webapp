import { Fragment, useState } from 'react'
import { Link } from 'react-router'
import type { SimResult } from '../../../shared/types.ts'
import { useLoad } from '../api.ts'
import { Layout } from '../components/Layout.tsx'
import { StepList } from '../components/StepList.tsx'
import { dateTime, duration } from '../format.ts'
import { useSession } from '../session.ts'
import { currentLang, t, translateAny } from '../i18n.ts'

const unique = <T,>(items: [T, string][]) => [...new Map(items)].sort((a, b) => a[1].localeCompare(b[1], currentLang()))

/** Manager/Admin เห็นคะแนนทุกคน ส่วนบทบาทอื่นเห็นเฉพาะของตัวเอง */
export function Scores() {
  const everyone = useSession().can('viewAllScores')
  const { data, error, reload } = useLoad<SimResult[]>(everyone ? '/api/sim-results' : '/api/sim-results/mine')
  const [person, setPerson] = useState('')
  const [machine, setMachine] = useState('')
  const [open, setOpen] = useState<number>()
  const rows = data?.filter((r) => (!person || r.userId === Number(person)) && (!machine || r.machineId === Number(machine)))
  return (
    <Layout title={everyone ? t('คะแนนประเมิน') : t('คะแนนของฉัน')} count={rows?.length}>
        {error && <div className="empty"><p>{error}</p><button className="btn primary" onClick={reload}>{t('ลองใหม่')}</button></div>}
        {data?.length === 0 && <div className="empty"><p>{everyone ? t('ยังไม่มีใครทำซิมูเลเตอร์') : t('ยังไม่มีคะแนน ลองทำซิมูเลเตอร์สักเครื่อง')}</p><Link className="btn primary" to="/">{t('เลือกเครื่อง')}</Link></div>}
        {data && rows && data.length > 0 && <>
          <div className="filters">
            {everyone && <label>{t('พนักงาน')}<select value={person} onChange={(e) => setPerson(e.target.value)}><option value="">{t('ทุกคน')}</option>{unique(data.map((r) => [r.userId, translateAny(r.userName)])).map(([id, n]) => <option key={id} value={id}>{n}</option>)}</select></label>}
            <label>{t('เครื่อง')}<select value={machine} onChange={(e) => setMachine(e.target.value)}><option value="">{t('ทุกเครื่อง')}</option>{unique(data.map((r) => [r.machineId, r.machineName])).map(([id, n]) => <option key={id} value={id}>{n}</option>)}</select></label>
            {rows.length > 0 && <p className="average"><strong>{Math.round(rows.reduce((s, r) => s + r.score, 0) / rows.length)}</strong> {t('คะแนนเฉลี่ยจาก {n} ครั้ง', { n: rows.length })}</p>}
          </div>
          {rows.length === 0 ? <div className="empty"><p>{t('ไม่มีคะแนนที่ตรงกับตัวกรองนี้')}</p></div> : (
            <div className="table-wrap"><table>
              <thead><tr>{everyone && <th>{t('พนักงาน')}</th>}<th>{t('เครื่อง')}</th><th>{t('คะแนน')}</th><th>{t('เวลาที่ใช้')}</th><th>{t('วันที่')}</th><th><span className="sr-only">{t('รายละเอียด')}</span></th></tr></thead>
              <tbody>{rows.map((r) => (
                <Fragment key={r.id}>
                  <tr>
                    {everyone && <td>{translateAny(r.userName)}</td>}<td>{r.machineName}</td>
                    <td className="score-cell"><b>{r.score}</b><span className="bar"><i style={{ width: `${r.score}%` }} /></span></td>
                    <td>{duration(r.durationSec)}</td><td>{dateTime(r.createdAt)}</td>
                    <td>{r.steps.length > 0 && <button className="link" aria-expanded={open === r.id} onClick={() => setOpen(open === r.id ? undefined : r.id)}>{open === r.id ? t('ซ่อนขั้นตอน') : t('ดูขั้นตอน')}</button>}</td>
                  </tr>
                  {open === r.id && <tr className="detail"><td colSpan={everyone ? 6 : 5}><StepList steps={r.steps} /></td></tr>}
                </Fragment>
              ))}</tbody>
            </table></div>
          )}
        </>}
    </Layout>
  )
}
