// ภาษาของหน้าเว็บ ภาษาไทยเป็นภาษาหลัก ข้อความที่ยังไม่มีคำแปลจะแสดงเป็นภาษาไทย
export const LANGS = ['th', 'en', 'ja'] as const
export type Lang = (typeof LANGS)[number]

export const LANG_LABEL: Record<Lang, string> = { th: 'ไทย', en: 'English', ja: '日本語' }

export const isLang = (value: unknown): value is Lang => LANGS.includes(value as Lang)
