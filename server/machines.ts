import { existsSync } from 'node:fs'
import path from 'node:path'
import type { Lang } from '../shared/lang.ts'
import type { Category, Machine } from '../shared/types.ts'
import { config } from './config.ts'
import { all } from './db.ts'

interface Row {
  id: number; category_id: number; slug: string; name: string; name_en: string; name_ja: string
  description: string; description_en: string; description_ja: string; art: string; image_id: string | null; clips: number
}
export const hasSim = (slug: string) => existsSync(path.join(config.simsDir, slug, 'index.html'))

const namesOf = (r: { name: string; name_en: string; name_ja: string }) => ({ th: r.name, en: r.name_en, ja: r.name_ja })

function toMachine(r: Row, lang: Lang): Machine {
  const names = namesOf(r)
  const descriptions = { th: r.description, en: r.description_en, ja: r.description_ja }
  return {
    id: r.id, categoryId: r.category_id, slug: r.slug, name: names[lang] || names.th, description: descriptions[lang] || descriptions.th,
    names, descriptions, art: r.art, imageId: r.image_id, clipCount: r.clips, hasSim: hasSim(r.slug),
  }
}
export function listMachines(lang: Lang): Machine[] {
  return all<Row>('SELECT m.*, (SELECT count(*) FROM clips c WHERE c.machine_id = m.id) clips FROM machines m ORDER BY m.id').map((r) => toMachine(r, lang))
}
export function catalog(lang: Lang): Category[] {
  const machines = listMachines(lang)
  return all<{ id: number; name: string; name_en: string; name_ja: string }>('SELECT * FROM categories ORDER BY sort, id')
    .map((c) => ({ id: c.id, name: namesOf(c)[lang] || c.name, names: namesOf(c), machines: machines.filter((m) => m.categoryId === c.id) }))
}
