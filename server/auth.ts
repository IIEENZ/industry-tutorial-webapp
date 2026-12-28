import { createHash, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto'
import type { FastifyReply, FastifyRequest } from 'fastify'
import { can, type Permission, type Role } from '../shared/permissions.ts'
import type { User } from '../shared/types.ts'
import { get, run } from './db.ts'
import { HttpError } from './errors.ts'

const COOKIE = 'session'
const SESSION_DAYS = 7

export function hashPassword(password: string): string {
  const salt = randomBytes(16)
  return `${salt.toString('hex')}:${scryptSync(password, salt, 32).toString('hex')}`
}
function passwordMatches(password: string, stored: string): boolean {
  const [salt, hash] = stored.split(':')
  return timingSafeEqual(scryptSync(password, Buffer.from(salt, 'hex'), 32), Buffer.from(hash, 'hex'))
}
// ใช้เทียบเมื่อไม่พบชื่อผู้ใช้ เพื่อไม่ให้เวลาตอบกลับบอกใบ้ว่าชื่อนั้นมีอยู่จริงหรือไม่
const DUMMY_HASH = hashPassword(randomBytes(16).toString('hex'))

const sha256 = (s: string) => createHash('sha256').update(s).digest('hex')

type UserRow = { id: number; username: string; name: string; role: Role; active: number }
export const toUser = (r: UserRow): User => ({ id: r.id, username: r.username, name: r.name, role: r.role, active: r.active === 1 })

// กันเดารหัสผ่าน: ผิดครบ 10 ครั้งใน 15 นาที ต้องรอ
const failures = new Map<string, { count: number; until: number }>()
const WINDOW = 15 * 60_000

export function login(req: FastifyRequest, reply: FastifyReply, username: string, password: string): User {
  const now = Date.now()
  for (const [k, f] of failures) if (f.until < now) failures.delete(k)
  const key = `${req.ip}|${username.toLowerCase()}`
  const failed = failures.get(key)
  if (failed && failed.count >= 10) throw new HttpError(429, 'ใส่รหัสผ่านผิดหลายครั้งเกินไป รอ 15 นาทีแล้วลองใหม่')

  const row = get<UserRow & { password_hash: string }>('SELECT * FROM users WHERE username = ?', username)
  const ok = passwordMatches(password, row?.password_hash ?? DUMMY_HASH)
  if (!row || !ok || !row.active) {
    failures.set(key, { count: (failed?.count ?? 0) + 1, until: now + WINDOW })
    throw new HttpError(401, 'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง')
  }
  failures.delete(key)

  const token = randomBytes(32).toString('base64url')
  const maxAge = SESSION_DAYS * 86400
  run('DELETE FROM sessions WHERE expires_at < ?', now)
  run('INSERT INTO sessions VALUES (?,?,?)', sha256(token), row.id, now + maxAge * 1000)
  reply.setCookie(COOKIE, token, { path: '/', httpOnly: true, sameSite: 'lax', secure: req.protocol === 'https', maxAge })
  return toUser(row)
}

export function logout(req: FastifyRequest, reply: FastifyReply) {
  const token = req.cookies[COOKIE]
  if (token) run('DELETE FROM sessions WHERE token_hash = ?', sha256(token))
  reply.clearCookie(COOKIE, { path: '/' })
}

export function currentUser(req: FastifyRequest): User | null {
  const token = req.cookies[COOKIE]
  if (!token) return null
  const row = get<UserRow>(
    'SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ? AND s.expires_at > ? AND u.active = 1',
    sha256(token), Date.now())
  return row ? toUser(row) : null
}

/** คืนผู้ใช้ที่ล็อกอินอยู่และมีสิทธิ์นั้น ถ้าไม่มีจะหยุดคำขอทันที */
export function requireUser(req: FastifyRequest, permission: Permission = 'learn'): User {
  const user = currentUser(req)
  if (!user) throw new HttpError(401, 'กรุณาเข้าสู่ระบบ')
  if (!can(user.role, permission)) throw new HttpError(403, 'บัญชีนี้ไม่มีสิทธิ์ทำรายการนี้')
  return user
}
