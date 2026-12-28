import { currentLang, t } from './i18n.ts'

export const clock = (sec: number) => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`

export const duration = (sec: number) =>
  (sec < 60 ? t('{s} วินาที', { s: sec }) : t('{m} นาที {s} วินาที', { m: Math.floor(sec / 60), s: sec % 60 }))

const LOCALE = { th: 'th-TH', en: 'en-GB', ja: 'ja-JP' }
const format = (iso: string, time: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(LOCALE[currentLang()],
  { day: 'numeric', month: 'short', year: currentLang() === 'th' ? '2-digit' : 'numeric', ...time }).format(new Date(iso))
export const date = (iso: string) => format(iso, {})
export const dateTime = (iso: string) => format(iso, { hour: '2-digit', minute: '2-digit' })
