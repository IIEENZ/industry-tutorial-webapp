import type { AiSettings } from '../shared/types.ts'
import { get, run } from './db.ts'
import { HttpError } from './errors.ts'
import { decrypt, encrypt } from './secrets.ts'

// ค่าเริ่มต้นเป็นตัวอย่างสำหรับโมเดลที่รันในเครื่อง (API รูปแบบเดียวกับ OpenAI)
// เปลี่ยนได้ในหน้าจัดการระบบ ไม่มี API key เก็บไว้ในโค้ด
const DEFAULTS = {
  baseUrl: 'http://localhost:11434/v1',
  chatModel: 'gpt-oss-120b',
  visionModel: '',
  speechModel: 'whisper-large-v3-turbo',
}
type Stored = typeof DEFAULTS

const readSetting = (key: string) => get<{ value: string }>('SELECT value FROM settings WHERE key = ?', key)?.value
const writeSetting = (key: string, value: string) =>
  run('INSERT INTO settings VALUES (?,?) ON CONFLICT (key) DO UPDATE SET value = excluded.value', key, value)

const stored = (): Stored => ({ ...DEFAULTS, ...JSON.parse(readSetting('ai') ?? '{}') })

export const hasKey = () => readSetting('ai_key') !== undefined
export const hasVision = () => stored().visionModel !== ''

function apiKey(): string {
  const sealed = readSetting('ai_key')
  if (!sealed) throw new HttpError(503, 'ยังไม่ได้ตั้งค่า API key ของ Homemade AI ให้ Admin เพิ่มในหน้าจัดการระบบ')
  try {
    return decrypt(sealed)
  } catch {
    throw new HttpError(503, 'อ่าน API key ที่เก็บไว้ไม่ได้ (กุญแจเข้ารหัสเปลี่ยนไป) ให้ Admin ใส่ key ใหม่')
  }
}

/** ค่าที่ส่งให้หน้า Admin: บอกแค่ว่ามี key แล้วหรือยัง ไม่มีทางอ่านตัว key กลับได้ */
export function aiSettings(): AiSettings {
  return { ...stored(), keySaved: hasKey() }
}
export function saveAiSettings(next: Stored, key?: string) {
  // key ที่เก็บไว้ต้องไม่ถูกส่งไปปลายทางใหม่โดยที่ผู้ตั้งค่าไม่ได้ใส่ key เอง
  if (!key && hasKey() && new URL(next.baseUrl).origin !== new URL(stored().baseUrl).origin)
    throw new HttpError(400, 'เมื่อเปลี่ยนที่อยู่ API ไปยังผู้ให้บริการอื่น ต้องใส่ API key ใหม่ด้วย')
  writeSetting('ai', JSON.stringify({ ...next, baseUrl: next.baseUrl.replace(/\/+$/, '') }))
  if (key) writeSetting('ai_key', encrypt(key))
}
export function deleteAiKey() {
  run("DELETE FROM settings WHERE key = 'ai_key'")
}

async function call(path: string, init: RequestInit): Promise<Response> {
  const authorization = `Bearer ${apiKey()}`
  let res: Response
  try {
    res = await fetch(stored().baseUrl + path, { ...init, headers: { ...init.headers, authorization } })
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') throw err
    throw new HttpError(502, 'ติดต่อ Homemade AI ไม่ได้ ตรวจสอบอินเทอร์เน็ตและที่อยู่ API')
  }
  if (res.ok) return res
  console.error(`Homemade AI ${path} -> ${res.status}`, (await res.text()).slice(0, 300))
  if (res.status === 401 || res.status === 403) throw new HttpError(502, 'Homemade AI ไม่รับ API key นี้ ให้ Admin ตรวจสอบ key')
  if (res.status === 429) throw new HttpError(502, 'ใช้งาน Homemade AI ครบโควตาแล้ว รอสักครู่แล้วลองใหม่')
  if (res.status === 404) throw new HttpError(502, 'Homemade AI ไม่พบโมเดลหรือที่อยู่นี้ ให้ Admin ตรวจสอบชื่อโมเดล')
  throw new HttpError(502, `Homemade AI ตอบกลับผิดพลาด (${res.status})`)
}

type Part = { type: 'text'; text: string } | { type: 'image_url'; image_url: { url: string } }
export interface ChatMessage { role: 'system' | 'user' | 'assistant'; content: string | Part[] }

/** ส่งข้อความและคืนคำตอบทีละส่วนตามที่ Homemade AI พิมพ์ */
export async function* chat(messages: ChatMessage[], opts: { vision?: boolean; signal?: AbortSignal } = {}): AsyncGenerator<string> {
  const s = stored()
  const res = await call('/chat/completions', {
    method: 'POST',
    signal: opts.signal,
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ model: opts.vision ? s.visionModel : s.chatModel, messages, stream: true, temperature: 0.2 }),
  })
  let buffer = ''
  for await (const chunk of res.body!.pipeThrough(new TextDecoderStream())) {
    buffer += chunk
    const lines = buffer.split('\n')
    buffer = lines.pop()!
    for (const line of lines) {
      if (!line.startsWith('data:')) continue
      const data = line.slice(5).trim()
      if (data === '[DONE]') return
      const event = JSON.parse(data)
      if (event.error) throw new HttpError(502, 'Homemade AI หยุดตอบกลางคัน ลองถามใหม่อีกครั้ง')
      const text = event.choices?.[0]?.delta?.content
      if (text) yield text
    }
  }
}

export interface Transcription { text: string; segments?: { start: number; end: number; text: string }[] }

export async function transcribe(audio: Uint8Array<ArrayBuffer>): Promise<Transcription> {
  const form = new FormData()
  form.set('file', new Blob([audio], { type: 'audio/wav' }), 'audio.wav')
  form.set('model', stored().speechModel)
  form.set('language', 'th')
  const res = await call('/audio/transcriptions', { method: 'POST', body: form })
  return (await res.json()) as Transcription
}
