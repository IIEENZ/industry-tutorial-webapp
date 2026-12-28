import { existsSync } from 'node:fs'
import path from 'node:path'
import cookie from '@fastify/cookie'
import multipart from '@fastify/multipart'
import fastifyStatic from '@fastify/static'
import Fastify from 'fastify'
import { ZodError } from 'zod'
import { requireUser } from './auth.ts'
import { config } from './config.ts'
import { HttpError } from './errors.ts'
import { adminRoutes } from './routes/admin.ts'
import { aiRoutes } from './routes/ai.ts'
import { authRoutes } from './routes/auth.ts'
import { learnRoutes } from './routes/learn.ts'
import { libraryRoutes } from './routes/library.ts'

/** API ทั้งหมด ยังไม่รวมหน้าเว็บ (แยกไว้ให้ชุดทดสอบเรียกได้โดยไม่ต้องเปิดพอร์ต) */
export async function buildApp() {
  const app = Fastify({ logger: { level: 'warn' }, forceCloseConnections: true })

  app.setErrorHandler((err: Error & { statusCode?: number }, req, reply) => {
    if (err instanceof ZodError) return reply.code(400).send({ message: err.issues[0]?.message ?? 'ข้อมูลไม่ถูกต้อง' })
    if (err instanceof HttpError) return reply.code(err.statusCode).send({ message: err.message })
    if (err.statusCode === 413) return reply.code(413).send({ message: 'ไฟล์หรือข้อมูลใหญ่เกินกำหนด' })
    if (err.statusCode && err.statusCode < 500) return reply.code(err.statusCode).send({ message: 'คำขอไม่ถูกต้อง' })
    req.log.error(err)
    return reply.code(500).send({ message: 'ระบบขัดข้อง ลองใหม่อีกครั้ง' })
  })
  app.addHook('onRequest', async (_req, reply) => {
    reply.header('x-content-type-options', 'nosniff').header('x-frame-options', 'SAMEORIGIN').header('referrer-policy', 'same-origin')
  })

  await app.register(cookie)
  await app.register(multipart, { limits: { fileSize: config.maxUploadBytes, files: 1 } })
  // เสียงที่หน้าเว็บแยกจากคลิปมาให้ถอดข้อความ (จำกัดไม่เกิน 30 MB)
  app.addContentTypeParser('audio/wav', { parseAs: 'buffer', bodyLimit: 30 * 1024 * 1024 }, (_req, body, done) => done(null, body))

  await app.register(fastifyStatic, { root: config.filesDir, serve: false })
  // โปรแกรมจำลองที่วางไว้ใน sims/<รหัสเครื่อง>/ ต้องล็อกอินก่อนเปิด
  await app.register(async (scope) => {
    scope.addHook('onRequest', async (req) => { requireUser(req) })
    await scope.register(fastifyStatic, { root: config.simsDir, prefix: '/sims/', decorateReply: false, cacheControl: false })
  })

  authRoutes(app)
  learnRoutes(app)
  libraryRoutes(app)
  aiRoutes(app)
  await app.register(async (scope) => adminRoutes(scope))
  return app
}

const isApi = (url: string) => url.startsWith('/api/') || url.startsWith('/sims/')

export async function serveWeb(app: Awaited<ReturnType<typeof buildApp>>) {
  if (config.production) {
    if (!existsSync(path.join(config.distDir, 'index.html'))) throw new Error('ยังไม่มีไฟล์หน้าเว็บ ให้รัน npm run build ก่อน')
    await app.register(fastifyStatic, { root: config.distDir, prefix: '/', decorateReply: false, wildcard: false })
    app.setNotFoundHandler((req, reply) =>
      isApi(req.url) || req.method !== 'GET' ? reply.code(404).send({ message: 'ไม่พบข้อมูล' }) : reply.sendFile('index.html', config.distDir))
    return
  }
  // ตอนพัฒนา ใช้ Vite ใน process เดียวกัน เปิดพอร์ตเดียวจบ
  const { createServer } = await import('vite')
  const vite = await createServer({
    configFile: path.join(config.root, 'vite.config.ts'),
    server: { middlewareMode: true, hmr: { server: app.server } },
  })
  app.addHook('onClose', () => vite.close())
  app.setNotFoundHandler((req, reply) => {
    if (isApi(req.url)) return reply.code(404).send({ message: 'ไม่พบข้อมูล' })
    reply.hijack()
    vite.middlewares(req.raw, reply.raw)
  })
}
