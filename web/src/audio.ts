const RATE = 16000
const MAX_BYTES = 30 * 1024 * 1024 // เพดานขนาดเสียงต่อหนึ่งครั้ง

/** แยกเสียงจากวิดีโอเป็น WAV โมโน 16 kHz ในเบราว์เซอร์ เพื่อไม่ต้องส่งวิดีโอทั้งไฟล์ให้ AI */
export async function extractAudio(videoUrl: string): Promise<{ wav: Blob; duration: number }> {
  const bytes = await (await fetch(videoUrl)).arrayBuffer()
  let audio: AudioBuffer
  try {
    audio = await new OfflineAudioContext(1, 1, RATE).decodeAudioData(bytes)
  } catch {
    throw new Error('คลิปนี้ไม่มีเสียง หรือเบราว์เซอร์อ่านเสียงไม่ได้ ลองใช้ไฟล์ .vtt หรือพิมพ์ข้อความเอง')
  }
  const size = 44 + audio.length * 2
  if (size > MAX_BYTES) throw new Error('คลิปยาวเกิน 15 นาที แบ่งเป็นคลิปสั้นลง หรือใช้ไฟล์ .vtt แทน')

  const view = new DataView(new ArrayBuffer(size))
  const ascii = (at: number, s: string) => [...s].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)))
  ascii(0, 'RIFF'); view.setUint32(4, size - 8, true); ascii(8, 'WAVEfmt ')
  view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true)
  view.setUint32(24, RATE, true); view.setUint32(28, RATE * 2, true); view.setUint16(32, 2, true); view.setUint16(34, 16, true)
  ascii(36, 'data'); view.setUint32(40, audio.length * 2, true)

  const channels = Array.from({ length: audio.numberOfChannels }, (_, i) => audio.getChannelData(i))
  for (let i = 0; i < audio.length; i++) {
    const sample = channels.reduce((sum, c) => sum + c[i], 0) / channels.length
    view.setInt16(44 + i * 2, Math.max(-1, Math.min(1, sample)) * 0x7fff, true)
  }
  return { wav: new Blob([view], { type: 'audio/wav' }), duration: audio.duration }
}
