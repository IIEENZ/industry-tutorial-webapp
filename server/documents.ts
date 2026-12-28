import type { Lang } from '../shared/lang.ts'
import type { DocSummary } from '../shared/types.ts'
import { all, get, run, transaction } from './db.ts'
import { nameIn } from './lang.ts'
import { fold } from './thai.ts'

interface Row {
  id: number; title: string; summary: string; machine_id: number | null; machine_name: string | null
  original_name: string | null; mime: string | null; created_at: string; added_by: string; tags: string | null
}
const select = (lang: Lang) => `
  SELECT d.id, d.title, d.summary, d.machine_id, ${nameIn('m', lang)} machine_name, f.original_name, f.mime, d.created_at, u.name added_by,
    (SELECT json_group_array(t.name ORDER BY dt.rowid) FROM document_tags dt JOIN tags t ON t.id = dt.tag_id WHERE dt.document_id = d.id) tags
  FROM documents d JOIN users u ON u.id = d.created_by
  LEFT JOIN machines m ON m.id = d.machine_id LEFT JOIN files f ON f.id = d.file_id`

export const toDocSummary = (r: Row): DocSummary => ({
  id: r.id, title: r.title, summary: r.summary, tags: JSON.parse(r.tags ?? '[]'),
  machineId: r.machine_id, machineName: r.machine_name, fileName: r.original_name, mime: r.mime,
  createdAt: r.created_at, addedBy: r.added_by,
})
export const getDocument = (id: number, lang: Lang) => get<Row>(`${select(lang)} WHERE d.id = ?`, id)

/** "#ความปลอดภัย, เครื่องกลึง #PPE" -> ['ความปลอดภัย', 'เครื่องกลึง', 'PPE'] */
export function parseTags(input: string): string[] {
  const seen = new Map<string, string>()
  for (const t of input.normalize('NFC').split(/[\s,#]+/)) if (t) seen.set(t.toLowerCase(), t.slice(0, 40))
  return [...seen.values()].slice(0, 12)
}

const quote = (term: string) => `"${term.replaceAll('"', '""')}"`
const likeArg = (term: string) => `%${term.replace(/[\\%_]/g, '\\$&')}%`

export function searchDocuments(lang: Lang, opts: { q?: string; tag?: string; machineId?: number; sort?: 'new' | 'title'; limit?: number }): DocSummary[] {
  const where: string[] = []
  const params: (string | number)[] = []
  for (const term of fold(opts.q ?? '').split(/\s+/).map((t) => t.replace(/^#/, '')).filter(Boolean)) {
    if ([...term].length >= 3) {
      where.push('d.id IN (SELECT rowid FROM documents_fts WHERE documents_fts MATCH ?)')
      params.push(quote(term))
    } else {
      // trigram ต้องมีอย่างน้อย 3 ตัวอักษร คำที่สั้นกว่านั้นจึงใช้ LIKE
      where.push(`d.id IN (SELECT rowid FROM documents_fts WHERE title || ' ' || summary || ' ' || body || ' ' || tags LIKE ? ESCAPE '\\')`)
      params.push(likeArg(term))
    }
  }
  if (opts.tag) {
    where.push('d.id IN (SELECT dt.document_id FROM document_tags dt JOIN tags t ON t.id = dt.tag_id WHERE t.name = ?)')
    params.push(opts.tag)
  }
  if (opts.machineId) { where.push('d.machine_id = ?'); params.push(opts.machineId) }
  const sql = `${select(lang)} ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
    ORDER BY ${opts.sort === 'title' ? 'd.title' : 'd.created_at DESC, d.id DESC'} LIMIT ?`
  return all<Row>(sql, ...params, opts.limit ?? 200).map(toDocSummary)
}

export function insertDocument(d: {
  title: string; summary: string; body: string; tags: string[]; machineId: number | null; fileId: string | null; userId: number
}): number {
  return transaction(() => {
    const { id } = run('INSERT INTO documents (title, summary, body, machine_id, file_id, created_by) VALUES (?,?,?,?,?,?)',
      d.title, d.summary, d.body, d.machineId, d.fileId, d.userId)
    for (const name of d.tags) {
      run('INSERT OR IGNORE INTO tags (name) VALUES (?)', name)
      run('INSERT INTO document_tags SELECT ?, id FROM tags WHERE name = ?', id, name)
    }
    run('INSERT INTO documents_fts (rowid, title, summary, body, tags) VALUES (?,?,?,?,?)', id, ...[d.title, d.summary, d.body, d.tags.join(' ')].map(fold))
    return id
  })
}

export function deleteDocument(id: number) {
  transaction(() => {
    run('DELETE FROM documents_fts WHERE rowid = ?', id)
    run('DELETE FROM documents WHERE id = ?', id)
    run('DELETE FROM tags WHERE id NOT IN (SELECT tag_id FROM document_tags)')
  })
}

function shingles(text: string): string[] {
  const set = new Set<string>()
  for (const word of fold(text).split(/[\s\p{P}]+/u)) {
    const chars = [...word]
    for (let i = 0; i + 3 <= chars.length; i++) set.add(chars.slice(i, i + 3).join(''))
  }
  return [...set].slice(0, 80)
}

/** หาเอกสารที่ใกล้เคียงคำถามที่สุด แล้วตัดเฉพาะท่อนที่เกี่ยวข้อง สำหรับส่งให้ Homemade AI อ้างอิง */
export function findPassages(question: string, limit = 4): { id: number; title: string; text: string }[] {
  const grams = shingles(question)
  if (!grams.length) return []
  const rows = all<{ id: number; title: string; summary: string; body: string }>(
    `SELECT d.id, d.title, d.summary, d.body FROM documents_fts JOIN documents d ON d.id = documents_fts.rowid WHERE documents_fts MATCH ?
     ORDER BY bm25(documents_fts, 5, 3, 1, 4) LIMIT ?`, grams.map(quote).join(' OR '), limit)
  return rows.map((r) => {
    const chunks = r.body.match(/[\s\S]{1,1200}/g) ?? []
    const best = chunks
      .map((text, i) => ({ text, i, hits: grams.filter((g) => fold(text).includes(g)).length }))
      .sort((a, b) => b.hits - a.hits).slice(0, 2).sort((a, b) => a.i - b.i)
    return { id: r.id, title: r.title, text: [r.summary, ...best.map((b) => b.text)].filter(Boolean).join('\n') }
  })
}
