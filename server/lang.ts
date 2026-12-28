import type { FastifyRequest } from 'fastify'
import { isLang, type Lang } from '../shared/lang.ts'

/** ภาษาที่หน้าเว็บกำลังใช้ (ส่งมาใน accept-language) ใช้เลือกชื่อเครื่องและประเภท */
export function langOf(req: FastifyRequest): Lang {
  const code = req.headers['accept-language']?.slice(0, 2)
  return isLang(code) ? code : 'th'
}

/** คอลัมน์ชื่อตามภาษา ถ้าไม่มีคำแปลใช้ชื่อไทย (table มาจากโค้ดเท่านั้น ไม่ใช่ค่าจากผู้ใช้) */
export const nameIn = (table: 'm' | 'c', lang: Lang) =>
  lang === 'th' ? `${table}.name` : `coalesce(nullif(${table}.name_${lang}, ''), ${table}.name)`
