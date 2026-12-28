import { readFile } from 'node:fs/promises'
import type { FastifyInstance } from 'fastify'
import { extractText, getDocumentProxy } from 'unpdf'
import { z } from 'zod'
import { can } from '../../shared/permissions.ts'
import type { DocDetail, Tag, User } from '../../shared/types.ts'
import { requireUser } from '../auth.ts'
import { all, get } from '../db.ts'
import { langOf } from '../lang.ts'
import { deleteDocument, getDocument, insertDocument, parseTags, searchDocuments, toDocSummary } from '../documents.ts'
import { HttpError, notFound } from '../errors.ts'
import { deleteFile, DOCUMENT, filePath, readForm, type StoredFile } from '../files.ts'

const clean = (s: string) => s.replaceAll('\0', '').normalize('NFC').slice(0, 2_000_000)

/** ดึงข้อความออกจากไฟล์เพื่อใช้ค้นหาและให้ Homemade AI อ้างอิง (PDF และไฟล์ข้อความ) */
async function textOf(file: StoredFile): Promise<string> {
  try {
    if (file.mime.startsWith('text/')) return clean(await readFile(filePath(file), 'utf8'))
    if (file.ext === '.pdf') {
      const pdf = await getDocumentProxy(new Uint8Array(await readFile(filePath(file))))
      return clean((await extractText(pdf, { mergePages: true })).text)
    }
  } catch (err) {
    // ไฟล์เสียหรือติดรหัสผ่าน: ยังเก็บเอกสารไว้ได้ แค่ค้นจากเนื้อในไม่ได้
    console.error(`อ่านข้อความจาก ${file.original_name} ไม่ได้`, err)
  }
  return ''
}

const idOf = (req: { params: unknown }) => z.object({ id: z.coerce.number().int() }).parse(req.params).id
const canDelete = (user: User, owner: number) => can(user.role, 'administer') || (can(user.role, 'addDocument') && user.id === owner)

export function libraryRoutes(app: FastifyInstance) {
  app.get('/api/tags', async (req): Promise<Tag[]> => {
    requireUser(req)
    return all<Tag>('SELECT t.name, count(*) count FROM tags t JOIN document_tags dt ON dt.tag_id = t.id GROUP BY t.id ORDER BY count DESC, t.name')
  })

  app.get('/api/documents', async (req) => {
    requireUser(req)
    return searchDocuments(langOf(req), z.object({
      q: z.string().max(200).optional(), tag: z.string().max(60).optional(),
      machineId: z.coerce.number().int().optional(), sort: z.enum(['new', 'title']).optional(),
    }).parse(req.query))
  })

  app.get('/api/documents/:id', async (req): Promise<DocDetail> => {
    const user = requireUser(req)
    const id = idOf(req)
    const row = getDocument(id, langOf(req))
    if (!row) throw notFound('เอกสาร')
    const extra = get<{ body: string; file_id: string | null; created_by: number }>('SELECT body, file_id, created_by FROM documents WHERE id = ?', id)!
    return { ...toDocSummary(row), body: extra.body, fileId: extra.file_id, canDelete: canDelete(user, extra.created_by) }
  })

  app.post('/api/documents', async (req) => {
    const user = requireUser(req, 'addDocument')
    const { fields, file } = await readForm(req, DOCUMENT)
    try {
      const f = z.object({
        title: z.string({ error: 'ใส่ชื่อเอกสาร' }).trim().min(1, 'ใส่ชื่อเอกสาร').max(200), summary: z.string().trim().max(2000).default(''),
        tags: z.string().max(1000).default(''), machineId: z.coerce.number().int().optional(),
      }).parse(Object.fromEntries(Object.entries(fields).filter(([, v]) => v !== '')))
      const tags = parseTags(f.tags)
      if (!tags.length) throw new HttpError(400, 'ใส่แฮชแท็กอย่างน้อย 1 อัน เพื่อให้คนอื่นค้นเจอ')
      if (!file && !f.summary) throw new HttpError(400, 'แนบไฟล์หรือใส่รายละเอียดอย่างน้อยหนึ่งอย่าง')
      if (f.machineId && !get('SELECT 1 FROM machines WHERE id = ?', f.machineId)) throw notFound('เครื่องนี้')
      const id = insertDocument({
        title: f.title, summary: f.summary, tags, machineId: f.machineId ?? null,
        body: file ? await textOf(file) : '', fileId: file?.id ?? null, userId: user.id,
      })
      return toDocSummary(getDocument(id, langOf(req))!)
    } catch (err) {
      await deleteFile(file?.id ?? null)
      throw err
    }
  })

  app.delete('/api/documents/:id', async (req) => {
    const user = requireUser(req, 'addDocument')
    const row = get<{ id: number; file_id: string | null; created_by: number }>('SELECT id, file_id, created_by FROM documents WHERE id = ?', idOf(req))
    if (!row) throw notFound('เอกสาร')
    if (!canDelete(user, row.created_by)) throw new HttpError(403, 'ลบได้เฉพาะเอกสารที่ตัวเองเพิ่ม')
    deleteDocument(row.id)
    await deleteFile(row.file_id)
    return { ok: true }
  })
}
