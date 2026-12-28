import { useSyncExternalStore } from 'react'
import { isLang, type Lang } from '../../shared/lang.ts'
import { STRINGS } from './strings.ts'

type Text = keyof typeof STRINGS

// จำภาษาไว้ในเบราว์เซอร์เครื่องนี้ อ่านหรือเขียนไม่ได้ (เช่นโหมดส่วนตัว) ก็ใช้ภาษาไทย
const KEY = 'lang'
const read = (): Lang => { try { const v = localStorage.getItem(KEY); return isLang(v) ? v : 'th' } catch { return 'th' } }

let lang = read()
document.documentElement.lang = lang
const listeners = new Set<() => void>()

export const currentLang = () => lang
export function setLang(next: Lang) {
  lang = next
  document.documentElement.lang = next
  try { localStorage.setItem(KEY, next) } catch { /* ใช้ได้จนปิดหน้า */ }
  listeners.forEach((f) => f())
}
/** เรียกที่ App: เปลี่ยนภาษาแล้วทั้งหน้าวาดใหม่ โดยไม่ล้างสิ่งที่ผู้ใช้ทำค้างไว้ */
export const useLang = () => useSyncExternalStore((f) => { listeners.add(f); return () => listeners.delete(f) }, currentLang)

const translate = (th: string): string => (lang === 'th' ? th : (STRINGS as Record<string, readonly [string, string]>)[th]?.[lang === 'en' ? 0 : 1] ?? th)
const fill = (text: string, values?: Record<string, string | number>) => text.replace(/\{(\w+)\}/g, (all, k) => String(values?.[k] ?? all))

/** แปลข้อความของหน้าเว็บ ใช้ข้อความไทยเป็นคีย์ ถ้าไม่มีใน strings.ts TypeScript จะฟ้อง */
export const t = (th: Text, values?: Record<string, string | number>) => fill(translate(th), values)

const templates = Object.keys(STRINGS).filter((k) => k.includes('{')).map((key) => ({
  key, names: [...key.matchAll(/\{(\w+)\}/g)].map((m) => m[1]),
  pattern: new RegExp(`^${key.split(/\{\w+\}/).map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('(.+)')}$`),
}))
/** แปลข้อความที่รู้ตอนรันเท่านั้น เช่น ข้อผิดพลาดจาก server หรือข้อมูลตัวอย่าง ถ้าไม่มีคำแปลคืนข้อความเดิม */
export function translateAny(text: string): string {
  if (lang === 'th' || text in STRINGS) return translate(text)
  for (const { key, names, pattern } of templates) {
    const m = text.match(pattern)
    if (m) return fill(translate(key), Object.fromEntries(names.map((n, i) => [n, m[i + 1]])))
  }
  return text
}
