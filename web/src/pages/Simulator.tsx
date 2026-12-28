import { Maximize2, Minimize2 } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router'
import type { MachineDetail, SimResult } from '../../../shared/types.ts'
import { api, messageOf, useLoad } from '../api.ts'
import { Layout, machineTabs } from '../components/Layout.tsx'
import { MachineArt } from '../components/MachineArt.tsx'
import { StepList } from '../components/StepList.tsx'
import { duration } from '../format.ts'
import { t } from '../i18n.ts'

type Outcome = { state: 'saving' } | { state: 'saved'; result: SimResult } | { state: 'failed'; message: string; payload: object }

export function Simulator() {
  const { slug = '' } = useParams()
  const { data, error } = useLoad<MachineDetail>(`/api/machines/${slug}`)
  const stage = useRef<HTMLDivElement>(null)
  const frame = useRef<HTMLIFrameElement>(null)
  const [full, setFull] = useState(false)
  const [round, setRound] = useState(0)
  const [outcome, setOutcome] = useState<Outcome>()
  const machine = data?.machine

  const save = useCallback(async (payload: object) => {
    setOutcome({ state: 'saving' })
    try {
      setOutcome({ state: 'saved', result: await api<SimResult>('/api/sim-results', 'POST', payload) })
    } catch (err) {
      setOutcome({ state: 'failed', message: messageOf(err), payload })
    }
  }, [])

  // รับคะแนนจากโปรแกรมจำลอง (รูปแบบอยู่ใน sims/README.md)
  useEffect(() => {
    if (!machine) return
    const receive = (e: MessageEvent) => {
      if (e.origin !== location.origin || e.source !== frame.current?.contentWindow || e.data?.type !== 'sim:complete') return
      const { score, durationSec, steps } = e.data
      save({ machineId: machine.id, score, durationSec, steps })
    }
    window.addEventListener('message', receive)
    return () => window.removeEventListener('message', receive)
  }, [machine, save])

  useEffect(() => {
    const sync = () => setFull(document.fullscreenElement === stage.current)
    document.addEventListener('fullscreenchange', sync)
    return () => document.removeEventListener('fullscreenchange', sync)
  }, [])
  const toggleFull = () => (full ? document.exitFullscreen() : stage.current!.requestFullscreen()).catch(() => {})
  const again = () => { setOutcome(undefined); setRound((r) => r + 1) }

  return (
    <Layout title={data ? `${data.categoryName} : ${data.machine.name}` : t('ซิมูเลเตอร์')} tabs={machineTabs(slug, 'simulator')}>
        {error && <div className="empty"><p>{error}</p><Link className="btn primary" to="/">{t('ไปหน้าแรก')}</Link></div>}
        {machine && (
          <div className="stage" ref={stage}>
            {machine.hasSim
              ? <iframe key={round} ref={frame} src={`/sims/${slug}/index.html`} title={`${t('ซิมูเลเตอร์')} ${machine.name}`} allow="fullscreen; gamepad; xr-spatial-tracking" />
              : <div className="stage-empty">
                  <MachineArt machine={machine} />
                  <p>{t('ยังไม่มีโปรแกรมจำลองของ{name}', { name: machine.name })}</p>
                </div>}
            {machine.hasSim && <button className="icon-btn expand" aria-label={full ? t('ออกจากเต็มจอ') : t('เต็มจอ')} title={full ? t('ออกจากเต็มจอ') : t('เต็มจอ')} onClick={toggleFull}>{full ? <Minimize2 /> : <Maximize2 />}</button>}
            {outcome && (
              <div className="outcome" role="status">
                <div>
                  {outcome.state === 'saving' && <p>{t('กำลังบันทึกคะแนน')}</p>}
                  {outcome.state === 'failed' && <>
                    <h3>{t('บันทึกคะแนนไม่สำเร็จ')}</h3><p>{outcome.message}</p>
                    <div className="actions"><button className="btn" onClick={again}>{t('เริ่มใหม่')}</button><button className="btn primary" onClick={() => save(outcome.payload)}>{t('บันทึกอีกครั้ง')}</button></div>
                  </>}
                  {outcome.state === 'saved' && <>
                    <p className="score"><strong>{outcome.result.score}</strong> {t('/ 100 คะแนน')}</p>
                    <p>{t('ใช้เวลา {time} บันทึกคะแนนแล้ว', { time: duration(outcome.result.durationSec) })}</p>
                    {outcome.result.steps.length > 0 && <StepList steps={outcome.result.steps} />}
                    <div className="actions"><Link className="btn" to="/">{t('กลับหน้าแรก')}</Link><button className="btn primary" onClick={again}>{t('ทำอีกครั้ง')}</button></div>
                  </>}
                </div>
              </div>
            )}
          </div>
        )}
    </Layout>
  )
}
