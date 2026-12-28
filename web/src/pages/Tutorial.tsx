import { Captions, Clock, PencilLine, Plus, Sparkle, Trash2, Upload, X } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent, type RefObject } from 'react'
import { Link, useParams, useSearchParams } from 'react-router'
import { activeCue, parseCaptions } from '../../../shared/captions.ts'
import type { AiStatus, Clip, Cue, MachineDetail } from '../../../shared/types.ts'
import { api, messageOf, request, upload, useLoad } from '../api.ts'
import { extractAudio } from '../audio.ts'
import { ChatForm, ChatLog } from '../components/Chat.tsx'
import { Confirm, Dialog } from '../components/Dialog.tsx'
import { Layout, machineTabs } from '../components/Layout.tsx'
import { MachineArt } from '../components/MachineArt.tsx'
import { clock } from '../format.ts'
import { useSession } from '../session.ts'
import { useChat } from '../useChat.ts'
import { t, translateAny } from '../i18n.ts'

export function Tutorial() {
  const { slug = '' } = useParams()
  const [params, setParams] = useSearchParams()
  const { user, can } = useSession()
  const { data, error, reload } = useLoad<MachineDetail>(`/api/machines/${slug}`)
  const [uploading, setUploading] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [failure, setFailure] = useState('')
  const video = useRef<HTMLVideoElement>(null)
  const [time, setTime] = useState(0)

  const wanted = Number(params.get('clip'))
  const summary = data?.clips.find((c) => c.id === wanted) ?? data?.clips[0]
  const clip = useLoad<Clip>(summary ? `/api/clips/${summary.id}` : null)
  useEffect(() => setTime(0), [summary?.id])

  const seek = (t: number) => {
    const v = video.current
    if (!v) return
    v.currentTime = t
    v.play().catch(() => {})
  }
  const remove = async () => {
    setDeleting(false)
    try {
      await api(`/api/clips/${summary!.id}`, 'DELETE')
      setParams({}, { replace: true })
      reload()
    } catch (err) { setFailure(messageOf(err)) }
  }

  return (
    <Layout title={data ? `${data.categoryName} : ${data.machine.name}` : t('คลิปสอน')} tabs={machineTabs(slug, 'tutorial')}
      actions={can('uploadClip') && !!data?.clips.length && <button className="btn primary" onClick={() => setUploading(true)}><Upload aria-hidden /> {t('อัปโหลดคลิป')}</button>}>
        {error && <div className="empty"><p>{error}</p><Link className="btn primary" to="/">{t('ไปหน้าแรก')}</Link></div>}
        {data && <>
          {failure && <p className="field-error" role="alert">{failure}</p>}
          {summary ? (
            <div className="tutorial">
              <div className="watch">
                <video key={summary.fileId} ref={video} src={`/api/files/${summary.fileId}`} controls playsInline preload="metadata"
                  onTimeUpdate={(e) => setTime(e.currentTarget.currentTime)} onSeeking={(e) => setTime(e.currentTarget.currentTime)} />
                <div className="clip-title">
                  <h2>{summary.title}</h2>
                  <p className="muted">{t('อัปโหลดโดย {name}', { name: translateAny(summary.addedBy) })}</p>
                  {(summary.addedById === user.id || can('administer')) && can('uploadClip') &&
                    <button className="icon-btn" aria-label={t('ลบคลิปนี้')} title={t('ลบคลิปนี้')} onClick={() => setDeleting(true)}><Trash2 /></button>}
                </div>
                {data.clips.length > 1 && (
                  <nav className="clip-list" aria-label={t('คลิปของเครื่องนี้')}>
                    {data.clips.map((c) => <button key={c.id} className="btn" aria-current={c.id === summary.id} onClick={() => setParams({ clip: String(c.id) }, { replace: true })}>{c.title}</button>)}
                  </nav>
                )}
              </div>
              {clip.data ? <ClipPanel key={clip.data.id} clip={clip.data} time={time} video={video} onSeek={seek} onChange={clip.setData} />
                : <aside className="clip-panel">{clip.error && <p className="field-error">{clip.error}</p>}</aside>}
            </div>
          ) : (
            <div className="empty tall">
              <MachineArt machine={data.machine} />
              <p>{t('ยังไม่มีคลิปสอนของ{name}', { name: data.machine.name })}</p>
              {can('uploadClip') ? <button className="btn primary" onClick={() => setUploading(true)}><Upload aria-hidden /> {t('อัปโหลดคลิปแรก')}</button>
                : <Link className="btn" to={`/library?machine=${data.machine.id}`}>{t('ดูเอกสารของเครื่องนี้')}</Link>}
            </div>
          )}
          {uploading && <UploadClip machineId={data.machine.id} onClose={() => setUploading(false)}
            onDone={(c) => { setUploading(false); setParams({ clip: String(c.id) }, { replace: true }); reload() }} />}
          {deleting && summary && <Confirm title={t('ลบคลิปนี้?')} action={t('ลบคลิป')} onConfirm={remove} onClose={() => setDeleting(false)}><p>{t('“{title}” และข้อความประกอบจะหายไปถาวร', { title: summary.title })}</p></Confirm>}
        </>}
    </Layout>
  )
}

/** แผง Homemade AI ข้างคลิป: ไฮไลต์ข้อความที่คลิปกำลังพูดถึง และถามคำถามเกี่ยวกับช่วงนั้นได้ */
function ClipPanel({ clip, time, video, onSeek, onChange }: { clip: Clip; time: number; video: RefObject<HTMLVideoElement | null>; onSeek: (t: number) => void; onChange: (c: Clip) => void }) {
  const { can } = useSession()
  const { data: status } = useLoad<AiStatus>('/api/ai/status')
  const chat = useChat(() => ({ id: clip.id, time: video.current?.currentTime ?? 0 }))
  const [editing, setEditing] = useState(false)
  const list = useRef<HTMLOListElement>(null)
  const active = activeCue(clip.cues, time)
  const asking = chat.messages.length > 0 || !!chat.error

  useEffect(() => {
    const box = list.current
    const line = box?.children[active] as HTMLElement | undefined
    if (!box || !line) return
    // เลื่อนเฉพาะในกล่อง ไม่ให้ทั้งหน้าขยับตาม
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches
    box.scrollTo({ top: line.offsetTop - box.clientHeight / 2 + line.offsetHeight / 2, behavior: still ? 'auto' : 'smooth' })
  }, [active, asking])

  if (editing) return <CueEditor clip={clip} video={video} onClose={() => setEditing(false)} onSaved={(c) => { onChange(c); setEditing(false) }} />
  return (
    <aside className="clip-panel" aria-label="Homemade AI">
      <header>
        <Sparkle className="spark" aria-hidden /><h2>Homemade AI</h2>
        {can('uploadClip') && clip.cues.length > 0 && <button className="icon-btn" aria-label={t('แก้ข้อความและเวลา')} title={t('แก้ข้อความและเวลา')} onClick={() => setEditing(true)}><PencilLine /></button>}
      </header>
      {clip.cues.length ? <>
        {clip.cuesEstimated && can('uploadClip') && <p className="estimated">{t('เวลาของข้อความเป็นค่าประมาณ')} <button className="link" onClick={() => setEditing(true)}>{t('ตรวจและแก้เวลา')}</button></p>}
        <ol className="cues" ref={list}>
          {clip.cues.map((c, i) => (
            <li key={i} aria-current={i === active ? 'true' : undefined}><button onClick={() => onSeek(c.start)}><time>{clock(c.start)}</time><span>{c.text}</span></button></li>
          ))}
        </ol>
      </> : can('uploadClip') ? <AddCues clip={clip} aiReady={!!status?.ready} onChange={onChange} onManual={() => setEditing(true)} />
        : <div className="cues-empty"><p>{t('คลิปนี้ยังไม่มีข้อความประกอบ')}</p></div>}
      {asking && (
        <div className="ask-log">
          <button className="icon-btn small" aria-label={t('ปิดคำตอบ')} onClick={chat.clear}><X /></button>
          <ChatLog chat={chat} />
        </div>
      )}
      <ChatForm chat={chat} status={status} placeholder={status && !status.ready ? t('ยังไม่ได้เชื่อมต่อ Homemade AI') : t('ถามเกี่ยวกับช่วงที่กำลังดู')} />
    </aside>
  )
}

function AddCues({ clip, aiReady, onChange, onManual }: { clip: Clip; aiReady: boolean; onChange: (c: Clip) => void; onManual: () => void }) {
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const file = useRef<HTMLInputElement>(null)
  const attempt = async (label: string, work: () => Promise<Clip>) => {
    setBusy(label)
    setError('')
    try { onChange(await work()) } catch (err) { setError(messageOf(err)); setBusy('') }
  }
  const transcribe = () => attempt(t('กำลังถอดข้อความจากเสียง อาจใช้เวลาสักครู่'), async () => {
    const { wav, duration } = await extractAudio(`/api/files/${clip.fileId}`)
    const res = await request(`/api/clips/${clip.id}/transcribe?duration=${duration}`, { method: 'POST', body: wav, headers: { 'content-type': 'audio/wav' } })
    return res.json()
  })
  const fromFile = (f: File) => attempt(t('กำลังอ่านไฟล์คำบรรยาย'), async () => {
    const cues = parseCaptions(await f.text())
    if (!cues.length) throw new Error(t('อ่านไฟล์นี้ไม่ได้ ต้องเป็นไฟล์ .vtt หรือ .srt ที่มีเวลากำกับ'))
    return api(`/api/clips/${clip.id}/cues`, 'PUT', cues)
  })
  return (
    <div className="cues-empty">
      <p>{t('ใส่ข้อความที่คลิปพูด เพื่อให้ไฮไลต์ตามช่วงที่กำลังเล่น')}</p>
      {busy ? <p role="status">{busy}</p> : <>
        <button className="btn primary" disabled={!aiReady} onClick={transcribe}><Sparkle aria-hidden /> {t('ให้ Homemade AI ถอดข้อความ')}</button>
        {!aiReady && <p className="muted">{t('ใช้ได้เมื่อ Admin ใส่ API key แล้ว')}</p>}
        <button className="btn" onClick={() => file.current?.click()}><Captions aria-hidden /> {t('ใช้ไฟล์ .vtt หรือ .srt')}</button>
        <button className="btn" onClick={onManual}><PencilLine aria-hidden /> {t('พิมพ์เอง')}</button>
        <input ref={file} type="file" accept=".vtt,.srt" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) fromFile(f) }} />
      </>}
      {error && <p className="field-error" role="alert">{error}</p>}
    </div>
  )
}

interface Draft { key: number; start: number; text: string }
let nextKey = 0

function CueEditor({ clip, video, onClose, onSaved }: { clip: Clip; video: RefObject<HTMLVideoElement | null>; onClose: () => void; onSaved: (c: Clip) => void }) {
  const [rows, setRows] = useState<Draft[]>(() => (clip.cues.length ? clip.cues : [{ start: 0, text: '' }]).map((c) => ({ key: nextKey++, start: c.start, text: c.text })))
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const now = () => Math.round((video.current?.currentTime ?? 0) * 10) / 10
  const patch = (key: number, p: Partial<Draft>) => setRows((all) => all.map((r) => (r.key === key ? { ...r, ...p } : r)))
  const save = async () => {
    const sorted = rows.filter((r) => r.text.trim()).sort((a, b) => a.start - b.start)
    if (!sorted.length) return setError(t('พิมพ์ข้อความอย่างน้อยหนึ่งบรรทัด'))
    // เวลาจบของแต่ละบรรทัดคือเวลาเริ่มของบรรทัดถัดไป
    const end = Math.max(video.current?.duration || 0, sorted.at(-1)!.start + 1)
    const cues: Cue[] = sorted.map((r, i) => ({ start: r.start, end: sorted[i + 1]?.start ?? end, text: r.text.trim() }))
    setBusy(true)
    try { onSaved(await api<Clip>(`/api/clips/${clip.id}/cues`, 'PUT', cues)) } catch (err) { setError(messageOf(err)); setBusy(false) }
  }
  return (
    <aside className="clip-panel" aria-label={t('แก้ข้อความในคลิป')}>
      <header><h2>{t('แก้ข้อความและเวลา')}</h2></header>
      <p className="estimated">{t('เล่นคลิปไปถึงช่วงที่ต้องการ แล้วกดที่เวลาของบรรทัดนั้น')}</p>
      <ol className="cue-rows">
        {rows.map((r, i) => (
          <li key={r.key}>
            <button className="btn" onClick={() => patch(r.key, { start: now() })} aria-label={t('บรรทัด {n} เริ่มที่ {time} กดเพื่อใช้เวลาปัจจุบันของคลิป', { n: i + 1, time: clock(r.start) })}><Clock aria-hidden />{clock(r.start)}</button>
            <textarea rows={2} maxLength={500} value={r.text} aria-label={t('ข้อความบรรทัด {n}', { n: i + 1 })} onChange={(e) => patch(r.key, { text: e.target.value })} />
            <button className="icon-btn" aria-label={t('ลบบรรทัด {n}', { n: i + 1 })} onClick={() => setRows(rows.filter((x) => x.key !== r.key))}><X /></button>
          </li>
        ))}
      </ol>
      <button className="btn add" onClick={() => setRows([...rows, { key: nextKey++, start: now(), text: '' }])}><Plus aria-hidden /> {t('เพิ่มบรรทัดที่เวลาปัจจุบัน')}</button>
      {error && <p className="field-error" role="alert">{error}</p>}
      <div className="actions"><button className="btn quiet" onClick={onClose} disabled={busy}>{t('ยกเลิก')}</button><button className="btn primary" onClick={save} disabled={busy}>{t('บันทึก')}</button></div>
    </aside>
  )
}

function UploadClip({ machineId, onClose, onDone }: { machineId: number; onClose: () => void; onDone: (c: Clip) => void }) {
  const [progress, setProgress] = useState<number>()
  const [error, setError] = useState('')
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    setError('')
    setProgress(0)
    try { onDone(await upload<Clip>(`/api/machines/${machineId}/clips`, form, setProgress)) } catch (err) { setError(messageOf(err)); setProgress(undefined) }
  }
  const busy = progress !== undefined
  return (
    <Dialog title={t('อัปโหลดคลิปสอน')} onClose={onClose} locked={busy}>
      <form className="stack" onSubmit={submit}>
        <label>{t('ชื่อคลิป')}<input name="title" required maxLength={200} placeholder={t('เช่น วิธีเปลี่ยนใบมีด')} /></label>
        <label>{t('ไฟล์วิดีโอ')}<input name="video" type="file" required accept=".mp4,.webm,.mov,.m4v" /><small>{t('MP4, WebM หรือ MOV แนะนำ MP4 (H.264) เพราะเปิดได้ทุกเครื่อง')}</small></label>
        {busy && <label>{t('กำลังอัปโหลด')} {Math.round(progress * 100)}%<progress value={progress} /></label>}
        {error && <p className="field-error" role="alert">{error}</p>}
        <div className="actions"><button type="button" className="btn quiet" onClick={onClose} disabled={busy}>{t('ยกเลิก')}</button><button className="btn primary" disabled={busy}>{t('อัปโหลด')}</button></div>
      </form>
    </Dialog>
  )
}
