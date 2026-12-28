import { randomUUID } from 'node:crypto'
import { createWriteStream } from 'node:fs'
import { rm, stat } from 'node:fs/promises'
import path from 'node:path'
import { pipeline } from 'node:stream/promises'
import type { MultipartFile } from '@fastify/multipart'
import type { FastifyRequest } from 'fastify'
import { config } from './config.ts'
import { get, run } from './db.ts'
import { HttpError } from './errors.ts'

// รับเฉพาะนามสกุลในรายการ และ server เป็นคนกำหนด mime เอง ไม่เชื่อค่าที่ browser ส่งมา
// (กันคนอัปโหลด .html/.svg ที่ฝังสคริปต์แล้วให้คนอื่นเปิด)
const MIME: Record<string, string> = {
  '.mp4': 'video/mp4', '.webm': 'video/webm', '.mov': 'video/quicktime', '.m4v': 'video/mp4',
  '.pdf': 'application/pdf', '.txt': 'text/plain; charset=utf-8', '.md': 'text/plain; charset=utf-8', '.csv': 'text/plain; charset=utf-8',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  '.pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp',
}
export const VIDEO = ['.mp4', '.webm', '.mov', '.m4v']
export const IMAGE = ['.png', '.jpg', '.jpeg', '.webp']
export const DOCUMENT = ['.pdf', '.txt', '.md', '.csv', '.docx', '.xlsx', '.pptx', ...IMAGE]

export interface StoredFile { id: string; original_name: string; ext: string; mime: string; size: number }

export const filePath = (f: Pick<StoredFile, 'id' | 'ext'>) => path.join(config.filesDir, f.id + f.ext)

async function storeStream(part: MultipartFile, allowed: string[]): Promise<StoredFile> {
  const ext = path.extname(part.filename).toLowerCase()
  if (!allowed.includes(ext)) throw new HttpError(400, `ไฟล์ ${ext || '?'} ใช้ไม่ได้ รองรับ ${allowed.join(' ')}`)
  const file: StoredFile = { id: randomUUID(), original_name: part.filename, ext, mime: MIME[ext], size: 0 }
  const target = filePath(file)
  try {
    await pipeline(part.file, createWriteStream(target))
    if (part.file.truncated) throw new HttpError(413, `ไฟล์ใหญ่เกิน ${Math.round(config.maxUploadBytes / 1048576)} MB`)
  } catch (err) {
    await rm(target, { force: true })
    throw err
  }
  file.size = (await stat(target)).size
  run('INSERT INTO files VALUES (?,?,?,?,?)', file.id, file.original_name, file.ext, file.mime, file.size)
  return file
}

export async function deleteFile(id: string | null) {
  if (!id) return
  const f = get<StoredFile>('SELECT * FROM files WHERE id = ?', id)
  if (!f) return
  run('DELETE FROM files WHERE id = ?', id)
  await rm(filePath(f), { force: true })
}

/** อ่านฟอร์มที่มีไฟล์: คืนค่าช่องข้อความและไฟล์ที่เก็บลงดิสก์แล้ว */
export async function readForm(req: FastifyRequest, allowed: string[]) {
  if (!req.isMultipart()) throw new HttpError(400, 'รูปแบบข้อมูลไม่ถูกต้อง')
  const fields: Record<string, string> = {}
  let file: StoredFile | null = null
  try {
    for await (const part of req.parts()) {
      if (part.type === 'field') fields[part.fieldname] = String(part.value)
      else if (part.filename && !file) file = await storeStream(part, allowed)
      else part.file.resume()
    }
  } catch (err) {
    await deleteFile(file?.id ?? null)
    throw err
  }
  return { fields, file }
}
