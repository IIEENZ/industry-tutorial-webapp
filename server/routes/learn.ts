import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import { estimateCues } from '../../shared/captions.ts'
import type { Lang } from '../../shared/lang.ts'
import { can } from '../../shared/permissions.ts'
import type { Clip, ClipSummary, Cue, MachineDetail, SearchResult, SimResult } from '../../shared/types.ts'
import { transcribe } from '../ai.ts'
import { requireUser } from '../auth.ts'
import { config } from '../config.ts'
import { all, get, run } from '../db.ts'
import { searchDocuments } from '../documents.ts'
import { HttpError, notFound } from '../errors.ts'
import { deleteFile, readForm, VIDEO, type StoredFile } from '../files.ts'
import { langOf, nameIn } from '../lang.ts'
import { catalog, hasSim, listMachines } from '../machines.ts'
import { fold } from '../thai.ts'

const IdParam = z.object({ id: z.coerce.number().int() })

const CueList = z.array(z.object({
  start: z.number().min(0), end: z.number().min(0), text: z.string().trim().min(1).max(500),
})).max(3000)

interface ClipRow {
  id: number; machine_id: number; title: string; file_id: string; cues: string; cues_estimated: number
  created_by: number; created_at: string; added_by: string
}
const CLIP = 'SELECT c.*, u.name added_by FROM clips c JOIN users u ON u.id = c.created_by'
const summary = (r: ClipRow): ClipSummary => ({
  id: r.id, title: r.title, fileId: r.file_id, addedBy: r.added_by, addedById: r.created_by, createdAt: r.created_at,
})

export function getClip(id: number): Clip {
  const r = get<ClipRow>(`${CLIP} WHERE c.id = ?`, id)
  if (!r) throw notFound('คลิป')
  return { ...summary(r), machineId: r.machine_id, cuesEstimated: r.cues_estimated === 1, cues: JSON.parse(r.cues) }
}
function saveCues(id: number, cues: Cue[], estimated: boolean) {
  run('UPDATE clips SET cues = ?, cues_estimated = ? WHERE id = ?',
    JSON.stringify(cues.toSorted((a, b) => a.start - b.start)), estimated ? 1 : 0, id)
}

interface ResultRow {
  id: number; user_id: number; user_name: string; machine_id: number; machine_name: string
  score: number; duration_sec: number; steps: string; created_at: string
}
const results = (lang: Lang) => `SELECT r.*, u.name user_name, ${nameIn('m', lang)} machine_name FROM sim_results r
  JOIN users u ON u.id = r.user_id JOIN machines m ON m.id = r.machine_id`
const toResult = (r: ResultRow): SimResult => ({
  id: r.id, userId: r.user_id, userName: r.user_name, machineId: r.machine_id, machineName: r.machine_name,
  score: r.score, durationSec: r.duration_sec, steps: JSON.parse(r.steps), createdAt: r.created_at,
})

export function learnRoutes(app: FastifyInstance) {
  app.get('/api/catalog', async (req) => {
    requireUser(req)
    return catalog(langOf(req))
  })

  app.get('/api/machines/:slug', async (req): Promise<MachineDetail> => {
    requireUser(req)
    const { slug } = req.params as { slug: string }
    const machine = listMachines(langOf(req)).find((m) => m.slug === slug)
    if (!machine) throw notFound('เครื่องนี้')
    const { name } = get<{ name: string }>(`SELECT ${nameIn('c', langOf(req))} name FROM categories c WHERE c.id = ?`, machine.categoryId)!
    return { machine, categoryName: name, clips: all<ClipRow>(`${CLIP} WHERE c.machine_id = ? ORDER BY c.id`, machine.id).map(summary) }
  })

  app.get('/api/search', async (req): Promise<SearchResult> => {
    requireUser(req)
    const q = z.object({ q: z.string().max(200) }).parse(req.query).q.trim().replace(/^#/, '')
    if (!q) return { machines: [], documents: [], clips: [] }
    const needle = fold(q)
    const hit = (...texts: string[]) => texts.some((t) => fold(t).includes(needle))
    return {
      machines: catalog(langOf(req)).flatMap((c) => c.machines.filter((m) => hit(...Object.values(m.names), ...Object.values(m.descriptions), ...Object.values(c.names)))
        .map((m) => ({ slug: m.slug, name: m.name, categoryName: c.name }))).slice(0, 8),
      documents: searchDocuments(langOf(req), { q, limit: 8 }).map(({ id, title, tags }) => ({ id, title, tags })),
      clips: all<{ id: number; title: string; machineSlug: string; machineName: string; cues: string }>(
        `SELECT c.id, c.title, m.slug machineSlug, ${nameIn('m', langOf(req))} machineName, c.cues FROM clips c JOIN machines m ON m.id = c.machine_id`)
        .filter((c) => hit(c.title, ...(JSON.parse(c.cues) as Cue[]).map((x) => x.text))).slice(0, 8)
        .map(({ cues: _, ...c }) => c),
    }
  })

  // ---- ไฟล์ (วิดีโอ/เอกสาร/รูป) รองรับการเลื่อนวิดีโอด้วย Range ----
  app.get('/api/files/:id', async (req, reply) => {
    requireUser(req)
    const f = get<StoredFile>('SELECT * FROM files WHERE id = ?', (req.params as { id: string }).id)
    if (!f) throw notFound('ไฟล์')
    const inline = /^(video|image|text)\/|pdf$/.test(f.mime)
    return reply
      .header('content-disposition', `${inline ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(f.original_name)}`)
      .header('cache-control', 'private, max-age=3600')
      .type(f.mime)
      .sendFile(f.id + f.ext, config.filesDir, { cacheControl: false, contentType: false })
  })

  // ---- คลิปสอน ----
  app.get('/api/clips/:id', async (req) => {
    requireUser(req)
    return getClip(IdParam.parse(req.params).id)
  })
  app.post('/api/machines/:id/clips', async (req) => {
    const user = requireUser(req, 'uploadClip')
    const { id } = IdParam.parse(req.params)
    if (!get('SELECT 1 FROM machines WHERE id = ?', id)) throw notFound('เครื่องนี้')
    const { fields, file } = await readForm(req, VIDEO)
    if (!file) throw new HttpError(400, 'เลือกไฟล์วิดีโอก่อน')
    const title = (fields.title ?? '').trim().slice(0, 200) || file.original_name
    return getClip(run('INSERT INTO clips (machine_id, title, file_id, created_by) VALUES (?,?,?,?)', id, title, file.id, user.id).id)
  })
  app.put('/api/clips/:id/cues', async (req) => {
    requireUser(req, 'uploadClip')
    const { id } = IdParam.parse(req.params)
    getClip(id)
    saveCues(id, CueList.parse(req.body), false)
    return getClip(id)
  })
  app.post('/api/clips/:id/transcribe', async (req) => {
    requireUser(req, 'uploadClip')
    const { id } = IdParam.parse(req.params)
    const { duration } = z.object({ duration: z.coerce.number().positive().max(36000) }).parse(req.query)
    getClip(id)
    const audio = req.body as Buffer<ArrayBuffer>
    if (!Buffer.isBuffer(audio) || !audio.length) throw new HttpError(400, 'ไม่มีข้อมูลเสียง')
    const result = await transcribe(audio)
    const timed = (result.segments ?? []).filter((s) => s.text.trim()).map((s) => ({ start: s.start, end: s.end, text: s.text.trim() }))
    if (!timed.length && !result.text?.trim()) throw new HttpError(422, 'ไม่พบเสียงพูดในคลิปนี้')
    saveCues(id, timed.length ? timed : estimateCues(result.text, duration), !timed.length)
    return getClip(id)
  })
  app.delete('/api/clips/:id', async (req) => {
    const user = requireUser(req, 'uploadClip')
    const clip = getClip(IdParam.parse(req.params).id)
    if (clip.addedById !== user.id && !can(user.role, 'administer')) throw new HttpError(403, 'ลบได้เฉพาะคลิปที่ตัวเองอัปโหลด')
    run('DELETE FROM clips WHERE id = ?', clip.id)
    await deleteFile(clip.fileId)
    return { ok: true }
  })

  // ---- คะแนน simulation ----
  app.post('/api/sim-results', async (req) => {
    const user = requireUser(req)
    const b = z.object({
      machineId: z.number().int(), score: z.number().min(0).max(100), durationSec: z.number().min(0).max(86400),
      steps: z.array(z.object({ name: z.string().max(200), passed: z.boolean(), note: z.string().max(500).optional() })).max(200).default([]),
    }).parse(req.body)
    const machine = get<{ slug: string }>('SELECT slug FROM machines WHERE id = ?', b.machineId)
    if (!machine || !hasSim(machine.slug)) throw notFound('โปรแกรมจำลองของเครื่องนี้')
    const { id } = run('INSERT INTO sim_results (user_id, machine_id, score, duration_sec, steps) VALUES (?,?,?,?,?)',
      user.id, b.machineId, Math.round(b.score), Math.round(b.durationSec), JSON.stringify(b.steps))
    return toResult(get<ResultRow>(`${results(langOf(req))} WHERE r.id = ?`, id)!)
  })
  app.get('/api/sim-results', async (req) => {
    requireUser(req, 'viewAllScores')
    return all<ResultRow>(`${results(langOf(req))} ORDER BY r.created_at DESC, r.id DESC LIMIT 2000`).map(toResult)
  })
  app.get('/api/sim-results/mine', async (req) => {
    const user = requireUser(req)
    return all<ResultRow>(`${results(langOf(req))} WHERE r.user_id = ? ORDER BY r.created_at DESC, r.id DESC LIMIT 200`, user.id).map(toResult)
  })
}
