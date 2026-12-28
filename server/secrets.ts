import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { config } from './config.ts'

// กุญแจอยู่นอกโปรเจกต์และนอก data/ โดยตั้งใจ: คนที่ได้แค่โฟลเดอร์โปรเจกต์หรือไฟล์ฐานข้อมูลไป จะถอด API key ไม่ได้
function masterKey(): Buffer {
  if (process.env.APP_SECRET) return createHash('sha256').update(process.env.APP_SECRET).digest()
  const file = config.secretFile
  mkdirSync(path.dirname(file), { recursive: true })
  if (!existsSync(file)) writeFileSync(file, randomBytes(32).toString('hex'), { mode: 0o600 })
  return Buffer.from(readFileSync(file, 'utf8').trim(), 'hex')
}

// AES-256-GCM: iv (12) + tag (16) + ข้อความที่เข้ารหัส
export function encrypt(plain: string): string {
  const iv = randomBytes(12)
  const c = createCipheriv('aes-256-gcm', masterKey(), iv)
  const body = Buffer.concat([c.update(plain, 'utf8'), c.final()])
  return Buffer.concat([iv, c.getAuthTag(), body]).toString('base64')
}
export function decrypt(sealed: string): string {
  const b = Buffer.from(sealed, 'base64')
  const d = createDecipheriv('aes-256-gcm', masterKey(), b.subarray(0, 12))
  d.setAuthTag(b.subarray(12, 28))
  return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8')
}
