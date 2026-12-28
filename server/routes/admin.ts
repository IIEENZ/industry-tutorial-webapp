import type { FastifyInstance, FastifyRequest } from 'fastify'
import { z } from 'zod'
import { ROLES } from '../../shared/permissions.ts'
import type { User } from '../../shared/types.ts'
import { aiSettings, chat, deleteAiKey, saveAiSettings } from '../ai.ts'
import { hashPassword, requireUser, toUser } from '../auth.ts'
import { all, get, run, transaction } from '../db.ts'
import { HttpError, notFound } from '../errors.ts'
import { deleteFile, IMAGE, readForm } from '../files.ts'
import { langOf } from '../lang.ts'

const idOf = (req: FastifyRequest) => z.object({ id: z.coerce.number().int() }).parse(req.params).id
const Password = z.string().min(8, 'รหัสผ่านต้องยาวอย่างน้อย 8 ตัวอักษร').max(200)
const isUnique = (err: unknown) => err instanceof Error && err.message.includes('UNIQUE')

const Optional = (max: number) => z.string().trim().max(max).default('')
const CategoryBody = z.object({ name: z.string().trim().min(1, 'ใส่ชื่อประเภท').max(100), nameEn: Optional(100), nameJa: Optional(100) })
const MachineBody = z.object({
  name: z.string().trim().min(1, 'ใส่ชื่อเครื่อง').max(100), description: Optional(500),
  nameEn: Optional(100), nameJa: Optional(100), descriptionEn: Optional(500), descriptionJa: Optional(500),
  categoryId: z.coerce.number().int(), slug: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'รหัสเครื่องใช้ได้เฉพาะ a-z 0-9 และ -').max(60),
})

const TEST_PROMPT = { th: 'ตอบสั้นๆ ว่า พร้อมใช้งาน', en: 'Reply briefly: Ready to use', ja: '「準備完了です」とだけ答えてください' }

export function adminRoutes(app: FastifyInstance) {
  // ทุกเส้นทาง /api/admin ต้องเป็น Admin
  app.addHook('onRequest', async (req) => { requireUser(req, 'administer') })

  // ---- ผู้ใช้ ----
  app.get('/api/admin/users', async (): Promise<User[]> => all<Parameters<typeof toUser>[0]>('SELECT * FROM users ORDER BY id').map(toUser))
  app.post('/api/admin/users', async (req) => {
    const b = z.object({
      username: z.string().trim().min(2, 'ชื่อผู้ใช้สั้นเกินไป').max(50).regex(/^\S+$/, 'ชื่อผู้ใช้ห้ามมีช่องว่าง'),
      name: z.string().trim().min(1, 'ใส่ชื่อที่แสดง').max(100), role: z.enum(ROLES), password: Password,
    }).parse(req.body)
    try {
      return run('INSERT INTO users (username, name, role, password_hash) VALUES (?,?,?,?)', b.username, b.name, b.role, hashPassword(b.password))
    } catch (err) {
      throw isUnique(err) ? new HttpError(409, 'มีชื่อผู้ใช้นี้แล้ว') : err
    }
  })
  app.patch('/api/admin/users/:id', async (req) => {
    const me = requireUser(req, 'administer')
    const id = idOf(req)
    const b = z.object({ role: z.enum(ROLES).optional(), active: z.boolean().optional(), password: Password.optional() }).parse(req.body)
    if (!get('SELECT 1 FROM users WHERE id = ?', id)) throw notFound('ผู้ใช้')
    // กันล็อกตัวเองออกจากระบบจนไม่เหลือ Admin
    if (id === me.id && (b.active === false || (b.role && b.role !== 'admin'))) throw new HttpError(400, 'เปลี่ยนสิทธิ์หรือปิดบัญชีของตัวเองไม่ได้')
    transaction(() => {
      if (b.role) run('UPDATE users SET role = ? WHERE id = ?', b.role, id)
      if (b.active !== undefined) run('UPDATE users SET active = ? WHERE id = ?', b.active ? 1 : 0, id)
      if (b.password) run('UPDATE users SET password_hash = ? WHERE id = ?', hashPassword(b.password), id)
      if (b.active === false || (b.password && id !== me.id)) run('DELETE FROM sessions WHERE user_id = ?', id)
    })
    return { ok: true }
  })

  // ---- ประเภทและเครื่อง ----
  app.post('/api/admin/categories', async (req) => {
    const b = CategoryBody.parse(req.body)
    return run('INSERT INTO categories (name, name_en, name_ja, sort) SELECT ?, ?, ?, coalesce(max(sort), 0) + 1 FROM categories', b.name, b.nameEn, b.nameJa)
  })
  app.patch('/api/admin/categories/:id', async (req) => {
    const b = CategoryBody.parse(req.body)
    return run('UPDATE categories SET name = ?, name_en = ?, name_ja = ? WHERE id = ?', b.name, b.nameEn, b.nameJa, idOf(req))
  })
  app.delete('/api/admin/categories/:id', async (req) => {
    if (get('SELECT 1 FROM machines WHERE category_id = ?', idOf(req))) throw new HttpError(409, 'ยังมีเครื่องอยู่ในประเภทนี้ ย้ายหรือลบเครื่องก่อน')
    return run('DELETE FROM categories WHERE id = ?', idOf(req))
  })

  async function saveMachine(req: FastifyRequest, id: number | null) {
    const { fields, file } = await readForm(req, IMAGE)
    try {
      const b = MachineBody.parse(fields)
      if (!get('SELECT 1 FROM categories WHERE id = ?', b.categoryId)) throw notFound('ประเภท')
      const values = [b.categoryId, b.slug, b.name, b.nameEn, b.nameJa, b.description, b.descriptionEn, b.descriptionJa]
      if (id === null) {
        return run(`INSERT INTO machines (category_id, slug, name, name_en, name_ja, description, description_en, description_ja, image_id)
          VALUES (?,?,?,?,?,?,?,?,?)`, ...values, file?.id ?? null)
      }
      const old = get<{ image_id: string | null }>('SELECT image_id FROM machines WHERE id = ?', id)
      if (!old) throw notFound('เครื่องนี้')
      const result = run(`UPDATE machines SET category_id = ?, slug = ?, name = ?, name_en = ?, name_ja = ?,
        description = ?, description_en = ?, description_ja = ?, image_id = ? WHERE id = ?`, ...values, file?.id ?? old.image_id, id)
      if (file) await deleteFile(old.image_id)
      return result
    } catch (err) {
      await deleteFile(file?.id ?? null)
      throw isUnique(err) ? new HttpError(409, 'มีรหัสเครื่องนี้แล้ว') : err
    }
  }
  app.post('/api/admin/machines', (req) => saveMachine(req, null))
  app.patch('/api/admin/machines/:id', (req) => saveMachine(req, idOf(req)))
  app.delete('/api/admin/machines/:id', async (req) => {
    const id = idOf(req)
    if (get('SELECT 1 FROM sim_results WHERE machine_id = ?', id)) throw new HttpError(409, 'เครื่องนี้มีคะแนนของพนักงานอยู่ ลบไม่ได้')
    const files = all<{ f: string | null }>('SELECT file_id f FROM clips WHERE machine_id = ? UNION ALL SELECT image_id FROM machines WHERE id = ?', id, id)
    run('DELETE FROM machines WHERE id = ?', id)
    for (const { f } of files) await deleteFile(f)
    return { ok: true }
  })

  // ---- Homemade AI ----
  app.get('/api/admin/ai', async () => aiSettings())
  app.put('/api/admin/ai', async (req) => {
    const { key, ...settings } = z.object({
      baseUrl: z.url({ protocol: /^https?$/, error: 'ที่อยู่ API ไม่ถูกต้อง' }), chatModel: z.string().trim().min(1, 'ใส่ชื่อโมเดลแชต').max(100),
      visionModel: z.string().trim().max(100), speechModel: z.string().trim().min(1, 'ใส่ชื่อโมเดลถอดเสียง').max(100),
      key: z.string().trim().min(1).max(500).optional(),
    }).parse(req.body)
    saveAiSettings(settings, key)
    return aiSettings()
  })
  app.delete('/api/admin/ai/key', async () => {
    deleteAiKey()
    return aiSettings()
  })
  app.post('/api/admin/ai/test', async (req) => {
    let answer = ''
    for await (const t of chat([{ role: 'user', content: TEST_PROMPT[langOf(req)] }])) answer += t
    if (!answer) throw new HttpError(502, 'เชื่อมต่อได้ แต่โมเดลไม่ได้ส่งคำตอบกลับมา')
    return { answer: answer.slice(0, 200) }
  })
}
