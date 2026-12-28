import { buildApp, serveWeb } from './app.ts'
import { config } from './config.ts'
import { seed } from './seed.ts'

seed()
const app = await buildApp()
await serveWeb(app)
try {
  await app.listen({ port: config.port, host: config.host })
} catch (err) {
  if ((err as NodeJS.ErrnoException).code !== 'EADDRINUSE') throw err
  console.error(`\n  พอร์ต ${config.port} ถูกใช้อยู่ ระบบนี้อาจเปิดค้างไว้ในเทอร์มินัลอื่น\n  ปิดตัวเดิมด้วย Ctrl+C หรือตั้ง PORT เป็นเลขอื่นในไฟล์ .env แล้วเปิดใหม่\n`)
  process.exit(1)
}
console.log(`\n  เปิดที่  http://localhost:${config.port}\n`)
