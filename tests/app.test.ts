import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { after, before, test } from 'node:test'
import { activeCue, estimateCues, parseCaptions } from '../shared/captions.ts'
import { STRINGS } from '../web/src/strings.ts'

// ใช้ฐานข้อมูลชั่วคราว ต้องตั้งก่อนโหลดโค้ด server
const dataDir = mkdtempSync(path.join(tmpdir(), 'training-'))
process.env.DATA_DIR = dataDir
const secretDir = mkdtempSync(path.join(tmpdir(), 'training-secret-'))
process.env.SECRET_FILE = path.join(secretDir, 'secret.key')
// เครื่องกลึงมีซิม เครื่องอื่นไม่มี
const simsDir = mkdtempSync(path.join(tmpdir(), 'training-sims-'))
process.env.SIMS_DIR = simsDir
mkdirSync(path.join(simsDir, 'lathe'))
writeFileSync(path.join(simsDir, 'lathe', 'index.html'), '<!doctype html>')
const { buildApp } = await import('../server/app.ts')
const { seed } = await import('../server/seed.ts')
const { parseTags } = await import('../server/documents.ts')
const { closeDatabase } = await import('../server/db.ts')

seed()
const app = await buildApp()
const cookies: Record<string, string> = {}

// บริการ AI จำลองตามรูปแบบ API ของ OpenAI
const aiServer = createServer((req, res) => {
  if (req.headers.authorization !== 'Bearer good-key-9999') return void res.writeHead(401).end()
  if (req.url === '/v1/audio/transcriptions') return void res.end(JSON.stringify({ text: 'สวมแว่นก่อน แล้วค่อยเปิดเครื่อง' }))
  res.write('data: {"choices":[{"delta":{"reasoning_content":"คิด"}}]}\n\ndata: {"choices":[{"delta":{"content":"สวม"}}]}\n')
  res.end('\ndata: {"choices":[{"delta":{"content":"แว่น [1]"}}]}\n\ndata: [DONE]\n\n')
})

const call = (who: string | null, method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE', url: string, payload?: object) =>
  app.inject({ method, url, payload, headers: who ? { cookie: cookies[who] } : {} })

function form(fields: Record<string, string>, file?: { name: string; data: Buffer | string }) {
  const b = 'xxBOUNDARYxx'
  const parts = Object.entries(fields).map(([k, v]) => Buffer.from(`--${b}\r\nContent-Disposition: form-data; name="${k}"\r\n\r\n${v}\r\n`))
  if (file) parts.push(Buffer.from(`--${b}\r\nContent-Disposition: form-data; name="file"; filename="${file.name}"\r\nContent-Type: application/octet-stream\r\n\r\n`), Buffer.from(file.data), Buffer.from('\r\n'))
  return { payload: Buffer.concat([...parts, Buffer.from(`--${b}--\r\n`)]), type: `multipart/form-data; boundary=${b}` }
}
const send = (who: string, url: string, f: ReturnType<typeof form>) =>
  app.inject({ method: 'POST', url, payload: f.payload, headers: { cookie: cookies[who], 'content-type': f.type } })

before(async () => {
  await new Promise<void>((r) => aiServer.listen(0, '127.0.0.1', r))
  for (const username of ['new', 'senior', 'manager', 'admin']) {
    const res = await call(null, 'POST', '/api/login', { username, password: 'demo1234' })
    cookies[username] = `session=${res.cookies[0].value}`
  }
})
after(async () => {
  await app.close()
  aiServer.close()
  closeDatabase()
  for (const dir of [dataDir, secretDir, simsDir]) rmSync(dir, { recursive: true, force: true, maxRetries: 3 })
})

test('สิทธิ์แต่ละบทบาทตรงตามที่กำหนด', async () => {
  const doc = () => form({ title: 'ทดสอบสิทธิ์', tags: '#ทดสอบ', summary: 'x' })
  const expected: [string, number[], (who: string) => Promise<{ statusCode: number }>][] = [
    //                      new  senior manager admin
    ['ดูรายการเครื่อง', [200, 200, 200, 200], (w) => call(w, 'GET', '/api/catalog')],
    ['แก้ข้อความคลิป', [403, 200, 200, 200], (w) => call(w, 'PUT', '/api/clips/1/cues', [{ start: 0, end: 1, text: 'ก' }])],
    ['เพิ่มเอกสาร', [403, 200, 200, 200], (w) => send(w, '/api/documents', doc())],
    ['ดูคะแนนทุกคน', [403, 403, 200, 200], (w) => call(w, 'GET', '/api/sim-results')],
    ['จัดการผู้ใช้', [403, 403, 403, 200], (w) => call(w, 'GET', '/api/admin/users')],
    ['ดูค่าตั้ง AI', [403, 403, 403, 200], (w) => call(w, 'GET', '/api/admin/ai')],
  ]
  for (const [name, codes, run] of expected)
    for (const [i, who] of ['new', 'senior', 'manager', 'admin'].entries())
      assert.equal((await run(who)).statusCode, codes[i], `${name}: ${who}`)
})

test('ไม่ล็อกอินเข้าอะไรไม่ได้เลย รวมถึงไฟล์และโปรแกรมจำลอง', async () => {
  for (const url of ['/api/catalog', '/api/files/x', '/api/documents', '/sims/lathe/index.html', '/api/admin/users'])
    assert.equal((await call(null, 'GET', url)).statusCode, 401, url)
})

test('คะแนนถูกบันทึกในชื่อคนที่ล็อกอิน และ Manager เห็น', async () => {
  const lathe = { machineId: 1, score: 88, durationSec: 12, steps: [{ name: 'ก', passed: true }], userId: 2 }
  assert.equal((await call('new', 'POST', '/api/sim-results', lathe)).json().userId, 1)
  assert.equal((await call('manager', 'GET', '/api/sim-results')).json()[0].score, 88)
  assert.ok((await call('senior', 'GET', '/api/sim-results/mine')).json().every((r: { userId: number }) => r.userId === 2))
  assert.equal((await call('new', 'POST', '/api/sim-results', { ...lathe, score: 101 })).statusCode, 400)
  assert.equal((await call('new', 'POST', '/api/sim-results', { ...lathe, machineId: 2 })).statusCode, 404, 'เครื่องที่ยังไม่มีซิม')
})

test('ค้นเอกสารไทยเจอแม้ PDF แยกสระอำและทำวรรณยุกต์หาย', async () => {
  const garbled = 'เติมนํามันหล่อลืนทีแกนหมุน ห้ามเติมขณะเครืองทํางาน'
  const res = await send('senior', '/api/documents', form({ title: 'คู่มือ ก', tags: '#หล่อลื่น #หล่อลื่น PPE' }, { name: 'คู่มือ.txt', data: garbled }))
  assert.deepEqual(res.json().tags, ['หล่อลื่น', 'PPE'])
  assert.equal(res.json().fileName, 'คู่มือ.txt')
  for (const q of ['น้ำมันหล่อลื่น', 'เครื่องทำงาน', 'แกน', '#PPE', 'ก'])
    assert.ok((await call('new', 'GET', `/api/search?q=${encodeURIComponent(q)}`)).json().documents.some((d: { title: string }) => d.title === 'คู่มือ ก'), q)
  for (const q of ['%', '"', "' OR 1=1"])
    assert.deepEqual((await call('new', 'GET', `/api/search?q=${encodeURIComponent(q)}`)).json().documents, [], q)
})

test('อัปโหลดไฟล์ที่รันสคริปต์ได้ไม่ได้', async () => {
  for (const name of ['a.html', 'a.svg', 'a.exe'])
    assert.equal((await send('admin', '/api/documents', form({ title: 'x', tags: 'x' }, { name, data: 'x' }))).statusCode, 400, name)
})

test('Homemade AI: เก็บ key แบบเข้ารหัส ไม่ส่งกลับ และตอบแบบสตรีม', async () => {
  assert.equal((await call('new', 'POST', '/api/ai/chat', { messages: [{ role: 'user', content: 'x' }] })).statusCode, 503)
  const settings = { baseUrl: `http://127.0.0.1:${(aiServer.address() as AddressInfo).port}/v1`, chatModel: 'm', visionModel: '', speechModel: 'w' }
  const saved = await call('admin', 'PUT', '/api/admin/ai', { ...settings, key: 'good-key-9999' })
  assert.equal(saved.json().keySaved, true)
  for (const body of [saved.body, (await call('admin', 'GET', '/api/admin/ai')).body]) assert.ok(!/good-key|9999/.test(body))
  assert.ok(!existsSync(path.join(dataDir, 'secret.key')) && existsSync(process.env.SECRET_FILE!), 'กุญแจถอดรหัสต้องไม่อยู่กับฐานข้อมูล')
  assert.ok(!readFileSync(path.join(dataDir, 'app.db')).includes('good-key'))
  assert.equal((await call('admin', 'PUT', '/api/admin/ai', { ...settings, baseUrl: 'https://evil.example/v1' })).statusCode, 400, 'เปลี่ยนปลายทางต้องใส่ key ใหม่')

  const events = (await call('new', 'POST', '/api/ai/chat', { messages: [{ role: 'user', content: 'ตรวจเครื่องกลึงก่อนเปิด' }] })).body.trim().split('\n').map((l) => JSON.parse(l))
  assert.equal(events[0].sources[0].title, 'รายการตรวจก่อนเปิดเครื่องกลึง')
  assert.equal(events.filter((e) => e.type === 'delta').map((e) => e.text).join(''), 'สวมแว่น [1]')

  const heard = await app.inject({ method: 'POST', url: '/api/clips/1/transcribe?duration=10', payload: Buffer.from('RIFF'), headers: { cookie: cookies.senior, 'content-type': 'audio/wav' } })
  assert.equal(heard.json().cuesEstimated, true)
  assert.equal(heard.json().cues.at(-1).end, 10)
})

test('Admin ปิดบัญชีแล้วผู้ใช้หลุดทันที และล็อกตัวเองไม่ได้', async () => {
  assert.equal((await call('admin', 'PATCH', '/api/admin/users/4', { role: 'trainee' })).statusCode, 400)
  assert.equal((await call('admin', 'PATCH', '/api/admin/users/3', { active: false })).statusCode, 200)
  assert.equal((await call('manager', 'GET', '/api/catalog')).statusCode, 401)
})

test('คำบรรยาย: อ่าน vtt/srt ประมาณเวลา และหาบรรทัดที่กำลังพูด', () => {
  const cues = parseCaptions('WEBVTT\r\n\r\n00:01.500 --> 00:03.000\r\n<b>หนึ่ง</b>\r\nสอง\r\n\r\n2\r\n00:01:05,250 --> 00:01:07,000\r\nสาม')
  assert.deepEqual(cues, [{ start: 1.5, end: 3, text: 'หนึ่ง สอง' }, { start: 65.25, end: 67, text: 'สาม' }])
  assert.deepEqual([0, 1.5, 30, 70].map((t) => activeCue(cues, t)), [-1, 0, 0, 1])
  const long = estimateCues('ก่อนเริ่มงานให้สวมแว่นนิรภัยทุกครั้งแล้วตรวจสอบเครื่อง'.repeat(6), 60)
  assert.ok(long.length > 3 && long.every((c) => c.text.length <= 70))
  assert.deepEqual([long[0].start, long.at(-1)!.end], [0, 60])
  assert.deepEqual(parseTags('#ก, ข#ค  ก'), ['ก', 'ข', 'ค'])
})

test('ชื่อเครื่องเปลี่ยนตามภาษา และใช้ชื่อไทยเมื่อไม่มีคำแปล', async () => {
  const first = async (lang: string) => (await app.inject({ url: '/api/catalog', headers: { cookie: cookies.new, 'accept-language': lang } })).json()[0]
  assert.deepEqual([(await first('th')).machines[0].name, (await first('en')).machines[0].name, (await first('ja')).name], ['เครื่องกลึง', 'Lathe', '工作機械'])
  assert.equal((await call('admin', 'PATCH', '/api/admin/categories/1', { name: 'ใหม่', nameEn: 'New' })).statusCode, 200)
  assert.deepEqual([(await first('en')).name, (await first('ja')).name, (await first('fr')).name], ['New', 'ใหม่', 'ใหม่'])
})

test('ข้อผิดพลาดทุกข้อความที่ server ส่งให้ผู้ใช้มีคำแปล', () => {
  const root = path.join(import.meta.dirname, '..', 'server')
  const files = ['ai.ts', 'app.ts', 'auth.ts', 'files.ts', ...readdirSync(path.join(root, 'routes')).map((f) => `routes/${f}`)]
  // เทียบเฉพาะโครง เพราะตัวแปรในโค้ดกับในคำแปลชื่อต่างกัน
  const shape = (s: string) => s.replace(/\$\{.+?\}(?=[^'}]|$)|\{\w+\}/g, '{}')
  const known = new Set(Object.keys(STRINGS).map(shape))
  const found = files.flatMap((f) => {
    const code = readFileSync(path.join(root, f), 'utf8')
    return [
      ...[...code.matchAll(/HttpError\(\d+, (?:'([^']+)'|`([^`]+)`)\)/g)].map((m) => m[1] ?? m[2]),
      ...[...code.matchAll(/notFound\('([^']+)'\)/g)].map((m) => `ไม่พบ${m[1]}`),
      ...[...code.matchAll(/(?:message: |error: |\?\? |\.(?:min|max|regex)\([^']+, )'([^']*[ก-๙][^']*)'/g)].map((m) => m[1]),
    ]
  })
  assert.ok(found.length > 45, `พบแค่ ${found.length}`)
  assert.deepEqual(found.filter((m) => !known.has(shape(m))), [])
})
