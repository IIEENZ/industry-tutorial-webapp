import { FileText, Plus, Search } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useSearchParams } from 'react-router'
import type { Category, DocDetail, DocSummary, Tag } from '../../../shared/types.ts'
import { api, messageOf, upload, useLoad } from '../api.ts'
import { Confirm, Dialog } from '../components/Dialog.tsx'
import { Layout } from '../components/Layout.tsx'
import { date } from '../format.ts'
import { useSession } from '../session.ts'
import { t, translateAny } from '../i18n.ts'

export function Library() {
  const { can } = useSession()
  const [params, setParams] = useSearchParams()
  const [adding, setAdding] = useState(false)
  const get = (k: string) => params.get(k) ?? ''
  const set = (k: string, v: string) => setParams((p) => { if (v) p.set(k, v); else p.delete(k); return p })
  const q = get('q'), tag = get('tag'), machine = get('machine'), sort = get('sort') || 'new'

  // พิมพ์แล้วรอสักครู่จึงค้น ส่วนคำค้นที่มาจากที่อื่น (ลิงก์ หรือปุ่มย้อนกลับ) ให้มาแสดงในช่องนี้ด้วย
  const [text, setText] = useState(q)
  const written = useRef(q)
  useEffect(() => { if (q !== written.current) { written.current = q; setText(q) } }, [q])
  useEffect(() => {
    const next = text.trim()
    if (next === written.current) return
    const t = setTimeout(() => {
      written.current = next
      setParams((p) => { if (next) p.set('q', next); else p.delete('q'); return p }, { replace: true })
    }, 250)
    return () => clearTimeout(t)
  }, [text, setParams])
  const clear = () => { written.current = ''; setText(''); setParams({}) }

  const query = new URLSearchParams({ sort, ...(q && { q }), ...(tag && { tag }), ...(machine && { machineId: machine }) })
  const docs = useLoad<DocSummary[]>(`/api/documents?${query}`)
  const tags = useLoad<Tag[]>('/api/tags')
  const catalog = useLoad<Category[]>('/api/catalog')
  const machines = catalog.data?.flatMap((c) => c.machines) ?? []
  const list = docs.data ?? docs.stale
  const filtered = !!(q || tag || machine)
  const changed = () => { docs.reload(); tags.reload() }

  return (
    <Layout title={t('ห้องสมุด')} count={list?.length} ai
      actions={can('addDocument') && <button className="btn primary" onClick={() => setAdding(true)}><Plus aria-hidden /> {t('เพิ่มเอกสาร')}</button>}>
      <div className="filters" role="search">
        <label className="search-box"><Search aria-hidden /><input type="search" aria-label={t('ค้นในห้องสมุด')} placeholder={t('ค้นจากชื่อ เนื้อหา หรือ #แฮชแท็ก')} maxLength={200} value={text} onChange={(e) => setText(e.target.value)} /></label>
        <select aria-label={t('กรองตามแฮชแท็ก')} value={tag} onChange={(e) => set('tag', e.target.value)}><option value="">{t('แฮชแท็ก: ทั้งหมด')}</option>{tags.data?.map((t) => <option key={t.name} value={t.name}>#{t.name} ({t.count})</option>)}</select>
        <select aria-label={t('กรองตามเครื่อง')} value={machine} onChange={(e) => set('machine', e.target.value)}><option value="">{t('เครื่อง: ทั้งหมด')}</option>{machines.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select>
        <select aria-label={t('เรียงลำดับ')} value={sort} onChange={(e) => set('sort', e.target.value === 'new' ? '' : e.target.value)}><option value="new">{t('ใหม่สุดก่อน')}</option><option value="title">{t('ชื่อ ก-ฮ')}</option></select>
        <button className="btn" disabled={!filtered && !text} onClick={clear}>{t('ล้างตัวกรอง')}</button>
      </div>
      {docs.error && <div className="empty"><p>{docs.error}</p><button className="btn primary" onClick={docs.reload}>{t('ลองใหม่')}</button></div>}
      {docs.data?.length === 0 && <div className="empty"><p>{filtered ? t('ไม่พบเอกสารที่ตรงกับตัวกรองนี้') : t('ยังไม่มีเอกสารในห้องสมุด')}</p></div>}
      {!!list?.length && (
        <table className="docs">
          <thead><tr><th>{t('ชื่อเอกสาร')}</th><th>{t('แฮชแท็ก')}</th><th>{t('เครื่อง')}</th><th>{t('วันที่เพิ่ม')}</th></tr></thead>
          <tbody>{list.map((d) => (
            <tr key={d.id}>
              <td><button className="doc-name" onClick={() => set('doc', String(d.id))}><FileText aria-hidden /><span>{d.title}</span></button></td>
              <td><div className="tags">{d.tags.map((t) => <button key={t} className="tag" aria-pressed={tag === t} onClick={() => set('tag', tag === t ? '' : t)}>#{t}</button>)}</div></td>
              <td>{d.machineName ?? <span className="muted">{t('ไม่ระบุ')}</span>}</td>
              <td>{date(d.createdAt)}</td>
            </tr>
          ))}</tbody>
        </table>
      )}
      {get('doc') && <DocumentView key={get('doc')} id={get('doc')} onClose={() => set('doc', '')} onDeleted={() => { set('doc', ''); changed() }} />}
      {adding && <AddDocument tags={tags.data ?? []} categories={catalog.data ?? []} onClose={() => setAdding(false)} onDone={() => { setAdding(false); changed() }} />}
    </Layout>
  )
}

function DocumentView({ id, onClose, onDeleted }: { id: string; onClose: () => void; onDeleted: () => void }) {
  const { data: d, error } = useLoad<DocDetail>(`/api/documents/${id}`)
  const [confirming, setConfirming] = useState(false)
  const [failure, setFailure] = useState('')
  const remove = async () => {
    setConfirming(false)
    try { await api(`/api/documents/${id}`, 'DELETE'); onDeleted() } catch (err) { setFailure(messageOf(err)) }
  }
  const url = d?.fileId && `/api/files/${d.fileId}`
  return (
    <Dialog title={d?.title ?? t('เอกสาร')} onClose={onClose} wide>
      {(error || failure) && <p className="field-error" role="alert">{error ?? failure}</p>}
      {d && <div className="doc-view">
        <div className="tags">{d.tags.map((t) => <span key={t} className="tag">#{t}</span>)}</div>
        {d.summary && <p>{d.summary}</p>}
        {url && d.mime === 'application/pdf' && <iframe src={`${url}#navpanes=0&view=FitH`} title={d.title} />}
        {url && d.mime?.startsWith('image/') && <img src={url} alt={d.title} />}
        {d.body && d.mime !== 'application/pdf' && <div className="doc-text">{d.body}</div>}
        <p className="muted">{t('เพิ่มโดย {name} เมื่อ {date}', { name: translateAny(d.addedBy), date: date(d.createdAt) })}{d.machineName && ` (${d.machineName})`}</p>
        <div className="actions">
          {d.canDelete && <button className="btn quiet" onClick={() => setConfirming(true)}>{t('ลบเอกสาร')}</button>}
          {url && <a className="btn primary" href={url} target="_blank" rel="noreferrer">{t('เปิดไฟล์ {name}', { name: d.fileName ?? '' })}</a>}
        </div>
      </div>}
      {confirming && <Confirm title={t('ลบเอกสารนี้?')} action={t('ลบเอกสาร')} onConfirm={remove} onClose={() => setConfirming(false)}><p>{t('“{title}” จะหายจากห้องสมุดถาวร', { title: d?.title ?? '' })}</p></Confirm>}
    </Dialog>
  )
}

function AddDocument({ tags, categories, onClose, onDone }: { tags: Tag[]; categories: Category[]; onClose: () => void; onDone: () => void }) {
  const [progress, setProgress] = useState<number>()
  const [error, setError] = useState('')
  const [tagText, setTagText] = useState('')
  const used = new Set(tagText.split(/[\s,#]+/).map((t) => t.toLowerCase()))
  const busy = progress !== undefined
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    if (!(form.get('file') as File).size) form.delete('file')
    setError('')
    setProgress(0)
    try { await upload('/api/documents', form, setProgress); onDone() } catch (err) { setError(messageOf(err)); setProgress(undefined) }
  }
  return (
    <Dialog title={t('เพิ่มเอกสาร')} onClose={onClose} locked={busy}>
      <form className="stack" onSubmit={submit}>
        <label>{t('ชื่อเอกสาร')}<input name="title" required maxLength={200} /></label>
        <label>{t('ไฟล์')}<input name="file" type="file" accept=".pdf,.txt,.md,.csv,.docx,.xlsx,.pptx,.png,.jpg,.jpeg,.webp" /><small>{t('PDF และไฟล์ข้อความจะค้นจากเนื้อหาข้างในได้ ไฟล์อื่นค้นจากชื่อ รายละเอียด และแฮชแท็ก')}</small></label>
        <label>{t('รายละเอียด')}<textarea name="summary" rows={3} maxLength={2000} /></label>
        <label>{t('แฮชแท็ก')}<input name="tags" required value={tagText} onChange={(e) => setTagText(e.target.value)} placeholder={t('#เครื่องกลึง #ความปลอดภัย')} /></label>
        {tags.length > 0 && <div className="tags">{tags.filter((t) => !used.has(t.name.toLowerCase())).slice(0, 10).map((t) =>
          <button key={t.name} type="button" className="tag" onClick={() => setTagText(`${tagText.trim()} #${t.name} `.trimStart())}>#{t.name}</button>)}</div>}
        <label>{t('เกี่ยวกับเครื่อง')}<select name="machineId" defaultValue=""><option value="">{t('ไม่ระบุ')}</option>
          {categories.map((c) => <optgroup key={c.id} label={c.name}>{c.machines.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</optgroup>)}</select></label>
        {busy && <label>{t('กำลังบันทึก')} {Math.round(progress * 100)}%<progress value={progress} /></label>}
        {error && <p className="field-error" role="alert">{error}</p>}
        <div className="actions"><button type="button" className="btn quiet" onClick={onClose} disabled={busy}>{t('ยกเลิก')}</button><button className="btn primary" disabled={busy}>{t('เพิ่มเอกสาร')}</button></div>
      </form>
    </Dialog>
  )
}
