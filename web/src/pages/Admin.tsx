import { Fragment, useState, type FormEvent, type ReactNode } from 'react'
import { Navigate, useParams } from 'react-router'
import { ROLE_LABEL, ROLES } from '../../../shared/permissions.ts'
import type { AiSettings, Category, Machine, User } from '../../../shared/types.ts'
import { api, messageOf, useLoad } from '../api.ts'
import { Confirm, Dialog } from '../components/Dialog.tsx'
import { Layout } from '../components/Layout.tsx'
import { MachineArt } from '../components/MachineArt.tsx'
import { useSession } from '../session.ts'
import { t, translateAny } from '../i18n.ts'

export function Admin() {
  const { can } = useSession()
  const { tab } = useParams()
  if (!can('administer')) return <Navigate to="/" replace />
  return (
    <Layout title={t('จัดการระบบ')} tabs={[['users', t('ผู้ใช้')], ['machines', t('เครื่องจักร')], ['ai', 'Homemade AI']].map(([id, label]) => ({ label, to: `/admin/${id}`, current: id === tab }))}>
      {tab === 'machines' ? <Machines /> : tab === 'ai' ? <Ai /> : <Users />}
    </Layout>
  )
}

/** ฟอร์มในกล่องโต้ตอบ: จัดการสถานะกำลังบันทึกและข้อความผิดพลาดให้ */
function FormDialog({ title, action, children, onSubmit, onClose }: { title: string; action: string; children: ReactNode; onSubmit: (f: FormData) => Promise<unknown>; onClose: () => void }) {
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    setBusy(true)
    setError('')
    try { await onSubmit(new FormData(e.currentTarget)) } catch (err) { setError(messageOf(err)); setBusy(false) }
  }
  return (
    <Dialog title={title} onClose={onClose}>
      <form className="stack" onSubmit={submit}>
        {children}
        {error && <p className="field-error" role="alert">{error}</p>}
        <div className="actions"><button type="button" className="btn quiet" onClick={onClose}>{t('ยกเลิก')}</button><button className="btn primary" disabled={busy}>{action}</button></div>
      </form>
    </Dialog>
  )
}

function Users() {
  const { user: me } = useSession()
  const { data, stale, error, reload } = useLoad<User[]>('/api/admin/users')
  const [dialog, setDialog] = useState<'new' | User>()
  const [failure, setFailure] = useState('')
  const patch = async (u: User, body: object) => {
    setFailure('')
    try { await api(`/api/admin/users/${u.id}`, 'PATCH', body) } catch (err) { setFailure(messageOf(err)) }
    reload()
  }
  const done = () => { setDialog(undefined); reload() }
  return (
    <>
      <div className="toolbar"><button className="btn primary" onClick={() => setDialog('new')}>{t('เพิ่มผู้ใช้')}</button></div>
      {(error || failure) && <p className="field-error" role="alert">{error ?? failure}</p>}
      <div className="table-wrap"><table>
        <thead><tr><th>{t('ชื่อ')}</th><th>{t('ชื่อผู้ใช้')}</th><th>{t('บทบาท')}</th><th>{t('สถานะ')}</th><th><span className="sr-only">{t('คำสั่ง')}</span></th></tr></thead>
        <tbody>{(data ?? stale)?.map((u) => (
          <tr key={u.id} className={u.active ? undefined : 'off'}>
            <td>{translateAny(u.name)}</td><td>{u.username}</td>
            <td><select aria-label={t('บทบาทของ {name}', { name: translateAny(u.name) })} value={u.role} disabled={u.id === me.id} onChange={(e) => patch(u, { role: e.target.value })}>{ROLES.map((r) => <option key={r} value={r}>{translateAny(ROLE_LABEL[r])}</option>)}</select></td>
            <td>{u.active ? t('ใช้งานอยู่') : t('ปิดอยู่')}</td>
            <td className="row-actions"><button className="link" onClick={() => setDialog(u)}>{t('ตั้งรหัสผ่านใหม่')}</button>
              {u.id !== me.id && <button className="link" onClick={() => patch(u, { active: !u.active })}>{u.active ? t('ปิดบัญชี') : t('เปิดบัญชี')}</button>}</td>
          </tr>
        ))}</tbody>
      </table></div>
      {dialog === 'new' && <FormDialog title={t('เพิ่มผู้ใช้')} action={t('เพิ่มผู้ใช้')} onClose={() => setDialog(undefined)} onSubmit={async (f) => { await api('/api/admin/users', 'POST', Object.fromEntries(f)); done() }}>
        <label>{t('ชื่อที่แสดง')}<input name="name" required maxLength={100} /></label>
        <label>{t('ชื่อผู้ใช้')}<input name="username" required maxLength={50} autoCapitalize="none" autoComplete="off" /></label>
        <label>{t('รหัสผ่านเริ่มต้น')}<input name="password" type="password" required minLength={8} autoComplete="new-password" /><small>{t('อย่างน้อย 8 ตัวอักษร')}</small></label>
        <label>{t('บทบาท')}<select name="role" defaultValue="trainee">{ROLES.map((r) => <option key={r} value={r}>{translateAny(ROLE_LABEL[r])}</option>)}</select></label>
      </FormDialog>}
      {typeof dialog === 'object' && <FormDialog title={t('ตั้งรหัสผ่านใหม่ให้ {name}', { name: translateAny(dialog.name) })} action={t('บันทึก')} onClose={() => setDialog(undefined)} onSubmit={async (f) => { await api(`/api/admin/users/${dialog.id}`, 'PATCH', Object.fromEntries(f)); done() }}>
        <label>{t('รหัสผ่านใหม่')}<input name="password" type="password" required minLength={8} autoComplete="new-password" /><small>{t('อย่างน้อย 8 ตัวอักษร ผู้ใช้จะต้องเข้าสู่ระบบใหม่')}</small></label>
      </FormDialog>}
    </>
  )
}

/** ช่องคำแปล พับไว้เพราะไม่บังคับ */
function Translations({ children }: { children: ReactNode }) {
  return (
    <details className="translations">
      <summary>{t('ชื่อภาษาอังกฤษและญี่ปุ่น')}</summary>
      <div className="stack"><p className="muted">{t('เว้นว่างได้ หน้าเว็บจะใช้ข้อความภาษาไทยแทน')}</p>{children}</div>
    </details>
  )
}

type MachineDialog = { kind: 'category'; category?: Category } | { kind: 'machine'; machine?: Machine; categoryId?: number }
  | { kind: 'delete'; path: string; name: string }

function Machines() {
  const { data, stale, error, reload } = useLoad<Category[]>('/api/catalog')
  const [dialog, setDialog] = useState<MachineDialog>()
  const [failure, setFailure] = useState('')
  const categories = data ?? stale
  const close = () => setDialog(undefined)
  const done = () => { close(); reload() }
  const remove = async (path: string) => {
    close()
    setFailure('')
    try { await api(path, 'DELETE'); reload() } catch (err) { setFailure(messageOf(err)) }
  }
  return (
    <>
      <div className="toolbar"><button className="btn primary" onClick={() => setDialog({ kind: 'category' })}>{t('เพิ่มประเภท')}</button></div>
      {(error || failure) && <p className="field-error" role="alert">{error ?? failure}</p>}
      {categories?.map((c) => (
        <section key={c.id} className="admin-category">
          <header><h2>{c.name}</h2>
            <button className="link" onClick={() => setDialog({ kind: 'category', category: c })}>{t('เปลี่ยนชื่อ')}</button>
            {c.machines.length === 0 && <button className="link" onClick={() => setDialog({ kind: 'delete', path: `/api/admin/categories/${c.id}`, name: c.name })}>{t('ลบประเภท')}</button>}
            <button className="btn" onClick={() => setDialog({ kind: 'machine', categoryId: c.id })}>{t('เพิ่มเครื่อง')}</button></header>
          <ul>{c.machines.map((m) => (
            <li key={m.id}><MachineArt machine={m} />
              <div><strong>{m.name}</strong><span className="muted">{t('รหัส {slug}', { slug: m.slug })}</span><span className="muted">{t('{n} คลิป', { n: m.clipCount })} {m.hasSim ? t('มีโปรแกรมจำลอง') : t('ยังไม่มีโปรแกรมจำลอง')}</span></div>
              <div className="row-actions"><button className="link" onClick={() => setDialog({ kind: 'machine', machine: m })}>{t('แก้ไข')}</button>
                <button className="link" onClick={() => setDialog({ kind: 'delete', path: `/api/admin/machines/${m.id}`, name: m.name })}>{t('ลบ')}</button></div></li>
          ))}</ul>
        </section>
      ))}
      {dialog?.kind === 'category' && <FormDialog title={dialog.category ? t('เปลี่ยนชื่อประเภท') : t('เพิ่มประเภท')} action={t('บันทึก')} onClose={close} onSubmit={async (f) => {
        await api(dialog.category ? `/api/admin/categories/${dialog.category.id}` : '/api/admin/categories', dialog.category ? 'PATCH' : 'POST', Object.fromEntries(f)); done()
      }}>
        <label>{t('ชื่อประเภท')} (ไทย)<input name="name" required maxLength={100} defaultValue={dialog.category?.names.th} /></label>
        <Translations><label>English<input name="nameEn" lang="en" maxLength={100} defaultValue={dialog.category?.names.en} /></label>
          <label>日本語<input name="nameJa" lang="ja" maxLength={100} defaultValue={dialog.category?.names.ja} /></label></Translations>
      </FormDialog>}
      {dialog?.kind === 'machine' && <FormDialog title={dialog.machine ? t('แก้ไข {name}', { name: dialog.machine.name }) : t('เพิ่มเครื่อง')} action={t('บันทึก')} onClose={close} onSubmit={async (f) => {
        if (!(f.get('image') as File).size) f.delete('image')
        await api(dialog.machine ? `/api/admin/machines/${dialog.machine.id}` : '/api/admin/machines', dialog.machine ? 'PATCH' : 'POST', f); done()
      }}>
        <label>{t('ชื่อเครื่อง')} (ไทย)<input name="name" required maxLength={100} defaultValue={dialog.machine?.names.th} /></label>
        <label>{t('รหัสเครื่อง')}<input name="slug" required maxLength={60} pattern="[a-z0-9]+(-[a-z0-9]+)*" autoCapitalize="none" defaultValue={dialog.machine?.slug} /><small>{t('a-z 0-9 และ - ใช้เป็นชื่อโฟลเดอร์ของโปรแกรมจำลองใน sims/')}</small></label>
        <label>{t('คำอธิบายสั้นๆ')} (ไทย)<textarea name="description" rows={2} maxLength={500} defaultValue={dialog.machine?.descriptions.th} /></label>
        <Translations>{([['En', 'en', 'English'], ['Ja', 'ja', '日本語']] as const).map(([key, lang, label]) => <Fragment key={key}>
          <label>{t('ชื่อเครื่อง')} ({label})<input name={`name${key}`} lang={lang} maxLength={100} defaultValue={dialog.machine?.names[lang]} /></label>
          <label>{t('คำอธิบายสั้นๆ')} ({label})<textarea name={`description${key}`} lang={lang} rows={2} maxLength={500} defaultValue={dialog.machine?.descriptions[lang]} /></label>
        </Fragment>)}</Translations>
        <label>{t('ประเภท')}<select name="categoryId" defaultValue={dialog.machine?.categoryId ?? dialog.categoryId}>{categories?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
        <label>{t('รูปเครื่อง')}<input name="image" type="file" accept=".png,.jpg,.jpeg,.webp" /><small>{t('ไม่เลือก = ใช้รูปเดิม')}</small></label>
      </FormDialog>}
      {dialog?.kind === 'delete' && <Confirm title={t('ลบ {name}?', { name: dialog.name })} action={t('ลบ')} onClose={close} onConfirm={() => remove(dialog.path)}><p>{t('คลิปสอนที่อยู่ในรายการนี้จะถูกลบไปด้วย และกู้คืนไม่ได้')}</p></Confirm>}
    </>
  )
}

function Ai() {
  const { data, error, setData } = useLoad<AiSettings>('/api/admin/ai')
  const [note, setNote] = useState<{ ok: boolean; text: string }>()
  const [busy, setBusy] = useState('')
  const [removing, setRemoving] = useState(false)
  const act = async (name: string, work: () => Promise<string>) => {
    setBusy(name)
    setNote(undefined)
    try { setNote({ ok: true, text: await work() }) } catch (err) { setNote({ ok: false, text: messageOf(err) }) }
    setBusy('')
  }
  const save = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const form = e.currentTarget
    const body = Object.fromEntries([...new FormData(form)].filter(([k, v]) => k !== 'key' || v !== ''))
    act('save', async () => {
      setData(await api<AiSettings>('/api/admin/ai', 'PUT', body))
      ;(form.elements.namedItem('key') as HTMLInputElement).value = ''
      return t('บันทึกแล้ว')
    })
  }
  if (error) return <p className="field-error">{error}</p>
  if (!data) return null
  return (
    <form className="stack ai-form" onSubmit={save}>
      <label>API key<input name="key" className="masked" autoComplete="off" spellCheck={false} placeholder={data.keySaved ? t('บันทึกไว้แล้ว') : t('วาง key จากผู้ให้บริการ AI')} />
        <small>{t('บันทึกแล้วเปิดดูไม่ได้อีก แม้แต่ Admin')}{data.keySaved && ` ${t('ใส่ใหม่เฉพาะตอนต้องการเปลี่ยน')}`}</small></label>
      <label>{t('ที่อยู่ API')}<input name="baseUrl" type="url" required defaultValue={data.baseUrl} /><small>{t('ใช้กับบริการอื่นที่รองรับรูปแบบ OpenAI ได้ด้วย')}</small></label>
      <label>{t('โมเดลแชต')}<input name="chatModel" required defaultValue={data.chatModel} /></label>
      <label>{t('โมเดลถอดเสียง')}<input name="speechModel" required defaultValue={data.speechModel} /><small>{t('ใช้ถอดข้อความจากคลิปสอน')}</small></label>
      <label>{t('โมเดลที่อ่านรูปได้')}<input name="visionModel" defaultValue={data.visionModel} /><small>{t('ไม่บังคับ ใส่แล้วปุ่ม + ในช่องแชตจะแนบรูปได้ ดูชื่อโมเดลจากผู้ให้บริการ AI')}</small></label>
      {note && <p className={note.ok ? 'field-ok' : 'field-error'} role="status">{note.text}</p>}
      <div className="actions">
        {data.keySaved && <button type="button" className="btn quiet" disabled={!!busy} onClick={() => setRemoving(true)}>{t('ลบ key')}</button>}
        {data.keySaved && <button type="button" className="btn" disabled={!!busy} onClick={() => act('test', async () => t('เชื่อมต่อได้ Homemade AI ตอบว่า “{answer}”', await api<{ answer: string }>('/api/admin/ai/test', 'POST')))}>{busy === 'test' ? t('กำลังทดสอบ') : t('ทดสอบการเชื่อมต่อ')}</button>}
        <button className="btn primary" disabled={!!busy}>{t('บันทึก')}</button>
      </div>
      {removing && <Confirm title={t('ลบ API key?')} action={t('ลบ key')} onClose={() => setRemoving(false)} onConfirm={() => { setRemoving(false); act('remove', async () => { setData(await api<AiSettings>('/api/admin/ai/key', 'DELETE')); return t('ลบ key แล้ว') }) }}><p>{t('Homemade AI จะใช้งานไม่ได้จนกว่าจะใส่ key ใหม่')}</p></Confirm>}
    </form>
  )
}
