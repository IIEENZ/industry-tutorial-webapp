import type { Lang } from './lang.ts'
import type { Role } from './permissions.ts'

export interface User { id: number; username: string; name: string; role: Role; active: boolean }

export interface Machine {
  id: number; categoryId: number; slug: string; name: string; description: string
  art: string; imageId: string | null; clipCount: number; hasSim: boolean
  /** ข้อความที่กรอกไว้ในแต่ละภาษา ส่วน name/description คือภาษาที่ขอ (ว่าง = ใช้ภาษาไทย) */
  names: Translated; descriptions: Translated
}
export type Translated = Record<Lang, string>
export interface Category { id: number; name: string; names: Translated; machines: Machine[] }

export interface Cue { start: number; end: number; text: string }
export interface ClipSummary { id: number; title: string; fileId: string; addedBy: string; addedById: number; createdAt: string }
export interface Clip extends ClipSummary {
  machineId: number
  /** true = เวลาของข้อความเป็นค่าประมาณ ยังไม่มีคนตรวจ */
  cuesEstimated: boolean
  cues: Cue[]
}
export interface MachineDetail { machine: Machine; categoryName: string; clips: ClipSummary[] }

export interface Tag { name: string; count: number }
export interface DocSummary {
  id: number; title: string; summary: string; tags: string[]
  machineId: number | null; machineName: string | null
  fileName: string | null; mime: string | null; createdAt: string; addedBy: string
}
export interface DocDetail extends DocSummary { body: string; fileId: string | null; canDelete: boolean }

export interface SimStep { name: string; passed: boolean; note?: string }
export interface SimResult {
  id: number; userName: string; userId: number; machineId: number; machineName: string
  score: number; durationSec: number; steps: SimStep[]; createdAt: string
}

export interface AiSettings { baseUrl: string; chatModel: string; visionModel: string; speechModel: string; keySaved: boolean }
export interface AiStatus { ready: boolean; vision: boolean }
export interface AiSource { id: number; title: string }
export type AiEvent =
  | { type: 'sources'; sources: AiSource[] }
  | { type: 'delta'; text: string }
  | { type: 'error'; message: string }

export interface SearchResult {
  machines: { slug: string; name: string; categoryName: string }[]
  documents: { id: number; title: string; tags: string[] }[]
  clips: { id: number; title: string; machineSlug: string; machineName: string }[]
}
