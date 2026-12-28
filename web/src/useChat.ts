import { useCallback, useEffect, useRef, useState } from 'react'
import type { AiEvent, AiSource } from '../../shared/types.ts'
import { messageOf, request } from './api.ts'
import { translateAny } from './i18n.ts'

export interface ChatMessage { role: 'user' | 'assistant'; content: string; image?: string; sources?: AiSource[] }

/** บทสนทนากับ Homemade AI หนึ่งชุด getClip ใช้บอกว่าผู้ใช้กำลังดูคลิปช่วงไหน */
export function useChat(getClip?: () => { id: number; time: number } | undefined) {
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const abort = useRef<AbortController | null>(null)
  useEffect(() => () => abort.current?.abort(), [])

  const ask = async (history: ChatMessage[]) => {
    setMessages([...history, { role: 'assistant', content: '' }])
    setBusy(true)
    setError(null)
    const controller = (abort.current = new AbortController())
    const reply: ChatMessage = { role: 'assistant', content: '' }
    const show = () => setMessages([...history, { ...reply }])
    try {
      const res = await request('/api/ai/chat', {
        method: 'POST', signal: controller.signal, headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          messages: history.slice(-20).map(({ role, content }) => ({ role, content })),
          image: history.at(-1)!.image, clip: getClip?.(),
        }),
      })
      let buffer = ''
      const reader = res.body!.pipeThrough(new TextDecoderStream()).getReader()
      for (;;) {
        const { done, value } = await reader.read()
        if (done) break
        buffer += value
        const lines = buffer.split('\n')
        buffer = lines.pop()!
        for (const line of lines) {
          const event = JSON.parse(line) as AiEvent
          if (event.type === 'sources') reply.sources = event.sources
          else if (event.type === 'delta') reply.content += event.text
          else setError(translateAny(event.message))
        }
        show()
      }
    } catch (err) {
      if (!controller.signal.aborted) setError(messageOf(err))
    }
    // ตอบไม่ได้เลย: เอาช่องว่างออก เหลือคำถามไว้ให้กดลองใหม่
    if (!reply.content) setMessages(history)
    setBusy(false)
  }

  const send = (content: string, image?: string) => ask([...messages, { role: 'user', content, image }])
  const retry = () => ask(messages)
  const stop = useCallback(() => abort.current?.abort(), [])
  const clear = () => { stop(); setMessages([]); setError(null) }
  return { messages, busy, error, send, retry, stop, clear }
}
export type Chat = ReturnType<typeof useChat>
