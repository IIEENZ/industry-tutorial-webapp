import { ArrowUp, Plus, Sparkle, Square, X } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import Markdown from 'react-markdown'
import { Link } from 'react-router'
import type { AiStatus } from '../../../shared/types.ts'
import { useLoad } from '../api.ts'
import { useSession } from '../session.ts'
import type { Chat } from '../useChat.ts'
import { t } from '../i18n.ts'

const IMAGE_SIDE = 1280

async function shrinkImage(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file)
  const scale = Math.min(1, IMAGE_SIDE / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bitmap.width * scale)
  canvas.height = Math.round(bitmap.height * scale)
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  return canvas.toDataURL('image/jpeg', 0.85)
}

export function ChatLog({ chat }: { chat: Chat }) {
  const log = useRef<HTMLDivElement>(null)
  useEffect(() => { log.current?.scrollTo({ top: log.current.scrollHeight }) }, [chat.messages, chat.error])
  return (
    <div className="chat-log" ref={log} role="log" aria-label={t('บทสนทนากับ Homemade AI')}>
      {chat.messages.map((m, i) => {
        const cited = m.sources?.map((s, n) => ({ ...s, n: n + 1 })).filter((s) => m.content.includes(`[${s.n}]`))
        return (
          <div key={i} className={`bubble ${m.role}`}>
            {m.image && <img src={m.image} alt={t('รูปที่แนบ')} />}
            {m.role === 'user' ? <p>{m.content}</p>
              : m.content ? <Markdown>{m.content}</Markdown>
                : <p className="typing">{t('กำลังคิด')}</p>}
            {!!cited?.length && (
              <ul className="sources" aria-label={t('เอกสารที่อ้างอิง')}>
                {cited.map((s) => <li key={s.id}><Link to={`/library?doc=${s.id}`}>[{s.n}] {s.title}</Link></li>)}
              </ul>
            )}
          </div>
        )
      })}
      {chat.error && (
        <div className="chat-error" role="alert">
          <p>{chat.error}</p>
          {chat.messages.at(-1)?.role === 'user' && <button className="link" onClick={chat.retry}>{t('ลองอีกครั้ง')}</button>}
        </div>
      )}
    </div>
  )
}

export function ChatForm({ chat, placeholder, status, autoFocus }: { chat: Chat; placeholder: string; status?: AiStatus; autoFocus?: boolean }) {
  const [text, setText] = useState('')
  const [image, setImage] = useState<string>()
  const [imageError, setImageError] = useState('')
  const file = useRef<HTMLInputElement>(null)
  const disabled = !status?.ready

  const submit = (e?: FormEvent) => {
    e?.preventDefault()
    const content = text.trim() || (image ? t('ช่วยดูรูปนี้ให้หน่อย') : '')
    if (!content || chat.busy || disabled) return
    chat.send(content, image)
    setText('')
    setImage(undefined)
  }
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); submit() }
  }
  return (
    <form className="chat-form" onSubmit={submit}>
      {imageError && <p className="field-error" role="alert">{imageError}</p>}
      {image && (
        <div className="attached">
          <img src={image} alt={t('รูปที่จะส่ง')} />
          <button type="button" className="icon-btn small" aria-label={t('เอารูปออก')} onClick={() => setImage(undefined)}><X /></button>
        </div>
      )}
      <div className="chat-input">
        <input ref={file} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={async (e) => {
          const f = e.target.files?.[0]
          e.target.value = ''
          if (!f) return
          setImageError('')
          try { setImage(await shrinkImage(f)) } catch { setImageError(t('เปิดรูปนี้ไม่ได้ ลองใช้ไฟล์ JPG หรือ PNG')) }
        }} />
        <button type="button" className="icon-btn" disabled={disabled || !status?.vision} onClick={() => file.current?.click()}
          aria-label={t('แนบรูป')} title={status?.vision ? t('แนบรูป') : t('แนบรูปได้เมื่อ Admin ตั้งโมเดลที่อ่านรูปได้')}><Plus /></button>
        <textarea rows={1} value={text} onChange={(e) => setText(e.target.value)} onKeyDown={onKey}
          placeholder={placeholder} aria-label={placeholder} disabled={disabled} autoFocus={autoFocus} maxLength={4000} />
        {chat.busy
          ? <button type="button" className="icon-btn solid" aria-label={t('หยุดตอบ')} onClick={chat.stop}><Square /></button>
          : <button className="icon-btn solid" aria-label={t('ส่ง')} disabled={disabled || (!text.trim() && !image)}><ArrowUp /></button>}
      </div>
    </form>
  )
}

export function AiNotReady() {
  const { can } = useSession()
  return (
    <div className="notice">
      <p>{t('ยังไม่ได้เชื่อมต่อ Homemade AI')}</p>
      {can('administer') ? <Link to="/admin/ai">{t('ใส่ API key ในหน้าจัดการระบบ')}</Link> : <p>{t('แจ้ง Admin ให้ใส่ API key ก่อนจึงจะถามได้')}</p>}
    </div>
  )
}

export function ChatPanel({ chat, onClose }: { chat: Chat; onClose: () => void }) {
  const { data: status } = useLoad<AiStatus>('/api/ai/status')
  const examples = [t('ก่อนเปิดเครื่องกลึงต้องตรวจอะไรบ้าง'), t('อ่านค่าเวอร์เนียร์ยังไง'), t('เลือกใบเจียรให้ถูกงานดูตรงไหน')]
  return (
    <aside className="chat-panel" aria-label="Homemade AI" onKeyDown={(e) => e.key === 'Escape' && onClose()}>
      <header>
        <Sparkle className="spark" aria-hidden /><h2>Homemade AI</h2>
        {chat.messages.length > 0 && <button className="link" onClick={chat.clear}>{t('เริ่มใหม่')}</button>}
        <button className="icon-btn" aria-label={t('ปิด Homemade AI')} onClick={onClose}><X /></button>
      </header>
      {chat.messages.length ? <ChatLog chat={chat} /> : (
        <div className="chat-empty">
          <p>{t('ถามเรื่องเครื่องมือและเครื่องจักร คำตอบจะอ้างอิงจากเอกสารในห้องสมุด')}</p>
          {status?.ready && examples.map((q) => <button key={q} onClick={() => chat.send(q)}>{q}</button>)}
          {status && !status.ready && <AiNotReady />}
        </div>
      )}
      <ChatForm chat={chat} status={status} placeholder={t('ถามเกี่ยวกับเครื่องจักร')} autoFocus />
    </aside>
  )
}
