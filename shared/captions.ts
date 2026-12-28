import type { Cue } from './types.ts'

const toSeconds = (t: string) => t.replace(',', '.').split(':').reduce((sum, part) => sum * 60 + Number(part), 0)
const TIME = String.raw`((?:\d+:)?\d{1,2}:\d{2}[.,]\d{1,3})`
const ARROW = new RegExp(`${TIME}\\s*-->\\s*${TIME}`)

/** อ่านไฟล์คำบรรยาย .vtt หรือ .srt */
export function parseCaptions(source: string): Cue[] {
  const cues: Cue[] = []
  for (const block of source.replace(/^﻿/, '').replace(/\r\n?/g, '\n').split(/\n\s*\n/)) {
    const lines = block.split('\n')
    const at = lines.findIndex((l) => ARROW.test(l))
    if (at < 0) continue
    const [, start, end] = lines[at].match(ARROW)!
    const text = lines.slice(at + 1).join(' ').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim()
    if (text) cues.push({ start: toSeconds(start), end: toSeconds(end), text })
  }
  return cues.sort((a, b) => a.start - b.start)
}

const MAX_LINE = 70

function phrases(text: string): string[] {
  const words = new Intl.Segmenter('th', { granularity: 'word' })
  return text.split(/\s+/).filter(Boolean).flatMap((piece) => {
    if (piece.length <= MAX_LINE) return [piece]
    const out = ['']
    for (const { segment } of words.segment(piece)) {
      if (out[out.length - 1].length + segment.length > MAX_LINE) out.push('')
      out[out.length - 1] += segment
    }
    return out
  })
}

const round = (n: number) => Math.round(n * 10) / 10

/**
 * แบ่งข้อความยาวที่ไม่มีเวลากำกับให้เป็นบรรทัด แล้วประมาณเวลาตามความยาวตัวอักษร
 * ใช้เมื่อบริการถอดเสียงคืนมาแต่ข้อความ ผู้ใช้ปรับเวลาจริงได้ในหน้าแก้ข้อความ
 */
export function estimateCues(text: string, duration: number): Cue[] {
  const lines: string[] = []
  for (const p of phrases(text.trim())) {
    const last = lines.at(-1)
    if (last !== undefined && last.length + p.length < MAX_LINE) lines[lines.length - 1] = `${last} ${p}`
    else lines.push(p)
  }
  const total = lines.reduce((n, l) => n + l.length, 0)
  let chars = 0
  return lines.map((line) => {
    const start = (chars / total) * duration
    chars += line.length
    return { start: round(start), end: round((chars / total) * duration), text: line }
  })
}

/** บรรทัดที่คลิปกำลังพูดถึง ณ วินาทีนั้น (ช่วงเงียบจะค้างที่บรรทัดก่อนหน้า) */
export function activeCue(cues: Cue[], time: number): number {
  let active = -1
  for (let i = 0; i < cues.length && cues[i].start <= time; i++) active = i
  return active
}
