import { useCallback, useEffect, useState } from 'react'
import { currentLang, translateAny } from './i18n.ts'

export class ApiError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}
const OFFLINE = 'ติดต่อระบบไม่ได้ ตรวจสอบการเชื่อมต่อแล้วลองใหม่'

/** ข้อความผิดพลาดเก็บเป็นภาษาไทย แปลตอนแสดงผลด้วย messageOf */
export async function request(path: string, init: RequestInit = {}): Promise<Response> {
  let res: Response
  try {
    res = await fetch(path, { ...init, headers: { ...init.headers, 'accept-language': currentLang() } })
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') throw err
    throw new ApiError(0, OFFLINE)
  }
  if (res.ok) return res
  const body = await res.json().catch(() => null)
  // เซสชันหมดอายุระหว่างใช้งาน: ให้ App พากลับไปหน้าเข้าสู่ระบบ
  if (res.status === 401 && path !== '/api/login') window.dispatchEvent(new Event('signed-out'))
  throw new ApiError(res.status, body?.message ?? 'ระบบขัดข้อง ลองใหม่อีกครั้ง')
}

export async function api<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  const init: RequestInit = { method }
  if (body instanceof FormData) init.body = body
  else if (body !== undefined) {
    init.body = JSON.stringify(body)
    init.headers = { 'content-type': 'application/json' }
  }
  return (await request(path, init)).json() as Promise<T>
}

/** อัปโหลดพร้อมรายงานความคืบหน้า (fetch บอกความคืบหน้าขาส่งไม่ได้) */
export function upload<T>(path: string, form: FormData, onProgress: (fraction: number) => void): Promise<T> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open('POST', path)
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(e.loaded / e.total)
    xhr.onerror = () => reject(new ApiError(0, OFFLINE))
    xhr.onload = () => {
      let body: { message?: string } | null = null
      try { body = JSON.parse(xhr.responseText) } catch { /* ไม่ใช่ JSON */ }
      if (xhr.status < 300) resolve(body as T)
      else reject(new ApiError(xhr.status, body?.message ?? 'อัปโหลดไม่สำเร็จ ลองใหม่อีกครั้ง'))
    }
    xhr.send(form)
  })
}

export const messageOf = (err: unknown) => translateAny(err instanceof Error ? err.message : 'ระบบขัดข้อง ลองใหม่อีกครั้ง')

/** โหลดข้อมูลตาม path และโหลดใหม่เมื่อ path เปลี่ยน */
export function useLoad<T>(path: string | null) {
  const [state, setState] = useState<{ path: string | null; data?: T; error?: string }>({ path: null })
  const [version, setVersion] = useState(0)
  const lang = currentLang() // เปลี่ยนภาษาแล้วโหลดใหม่ เพราะชื่อเครื่องมาจาก server
  useEffect(() => {
    if (!path) return
    let live = true
    api<T>(path).then(
      (data) => live && setState({ path, data }),
      (err) => live && setState({ path, error: messageOf(err) }))
    return () => { live = false }
  }, [path, version, lang])
  const current = state.path === path
  const setData = useCallback((data: T) => setState({ path, data }), [path])
  // ระหว่างรอ path ใหม่ ยังคืนข้อมูลเดิมไว้ใน stale เพื่อไม่ให้หน้ากระพริบ
  return { data: current ? state.data : undefined, stale: state.data, error: current ? state.error : undefined, reload: () => setVersion((v) => v + 1), setData }
}
