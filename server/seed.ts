import { copyFileSync, existsSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import { randomUUID } from 'node:crypto'
import type { Role } from '../shared/permissions.ts'
import { hashPassword } from './auth.ts'
import { config } from './config.ts'
import { addedTranslations, get, run } from './db.ts'
import { insertDocument } from './documents.ts'
import { filePath } from './files.ts'

export const isDemo = () => get("SELECT 1 FROM settings WHERE key = 'demo'") !== undefined

/** เติมข้อมูลเริ่มต้นเมื่อฐานข้อมูลยังว่าง: ตอนพัฒนาใส่ข้อมูลตัวอย่าง ตอนใช้งานจริงสร้างแค่ Admin คนแรก */
export function seed() {
  if (!get('SELECT 1 FROM users')) {
    if (config.production) createFirstAdmin()
    else createDemo()
  }
  // รวมถึงฐานข้อมูลตัวอย่างที่สร้างไว้ก่อนระบบจะมีหลายภาษา
  if (isDemo() && addedTranslations) translateDemo()
  if (isDemo() && !['127.0.0.1', 'localhost'].includes(config.host))
    console.warn('\n  คำเตือน: ฐานข้อมูลนี้มีบัญชีทดลองที่รหัสผ่านเปิดเผย อย่าใช้กับข้อมูลจริง\n')
}

function createFirstAdmin() {
  const { ADMIN_USERNAME, ADMIN_PASSWORD } = process.env
  if (!ADMIN_USERNAME || !ADMIN_PASSWORD || ADMIN_PASSWORD.length < 8) {
    console.error('ยังไม่มีผู้ใช้ในระบบ ให้ตั้ง ADMIN_USERNAME และ ADMIN_PASSWORD (อย่างน้อย 8 ตัวอักษร) ในไฟล์ .env ก่อนเปิดครั้งแรก')
    process.exit(1)
  }
  run('INSERT INTO users (username, name, role, password_hash) VALUES (?,?,?,?)', ADMIN_USERNAME, ADMIN_USERNAME, 'admin', hashPassword(ADMIN_PASSWORD))
}

const CATALOG: [string, [slug: string, name: string, description: string][]][] = [
  ['เครื่องจักรกล', [
    ['lathe', 'เครื่องกลึง', 'หมุนชิ้นงานแล้วใช้มีดตัดเนื้อออก สำหรับงานทรงกระบอก'],
    ['milling', 'เครื่องกัด', 'ใช้หัวกัดหมุนตัดผิวชิ้นงาน ทำระนาบ ร่อง และบ่า'],
    ['drill-press', 'เครื่องเจาะตั้งพื้น', 'เจาะรูตั้งฉากกับชิ้นงานที่จับยึดบนโต๊ะ'],
  ]],
  ['เครื่องมือวัด', [
    ['vernier', 'เวอร์เนียร์คาลิปเปอร์', 'วัดความยาว ขนาดนอก ขนาดใน และความลึก'],
    ['micrometer', 'ไมโครมิเตอร์', 'วัดขนาดนอกของชิ้นงานที่ต้องการความละเอียดสูง'],
    ['dial-gauge', 'ไดอัลเกจ', 'วัดการแกว่ง ความขนาน และระยะที่คลาดเคลื่อน'],
  ]],
  ['เครื่องมือช่างไฟฟ้า', [
    ['hand-drill', 'สว่านไฟฟ้า', 'เจาะรูและขันสกรูหน้างาน'],
    ['grinder', 'เครื่องเจียรมือ', 'ตัด เจียร และลบคมชิ้นงานโลหะ'],
    ['welder', 'ตู้เชื่อมไฟฟ้า', 'เชื่อมโลหะให้ติดกันด้วยความร้อนจากอาร์กไฟฟ้า'],
  ]],
]

const TRANSLATIONS: Record<string, { en: [name: string, description: string]; ja: [name: string, description: string] }> = {
  'เครื่องจักรกล': { en: ['Machine tools', ''], ja: ['工作機械', ''] },
  'เครื่องมือวัด': { en: ['Measuring tools', ''], ja: ['測定工具', ''] },
  'เครื่องมือช่างไฟฟ้า': { en: ['Power tools', ''], ja: ['電動工具', ''] },
  'เครื่องกลึง': { en: ['Lathe', 'Spins the workpiece against a cutting tool to make cylindrical parts'], ja: ['旋盤', '工作物を回転させ、刃物で削って円筒形に加工する'] },
  'เครื่องกัด': { en: ['Milling machine', 'Cuts flat faces, slots and shoulders with a rotating cutter'], ja: ['フライス盤', '回転する刃物で平面、溝、段差を削る'] },
  'เครื่องเจาะตั้งพื้น': { en: ['Drill press', 'Drills holes square to a workpiece clamped on the table'], ja: ['ボール盤', 'テーブルに固定した工作物に垂直な穴をあける'] },
  'เวอร์เนียร์คาลิปเปอร์': { en: ['Vernier caliper', 'Measures length, outside and inside size, and depth'], ja: ['ノギス', '長さ、外径、内径、深さを測る'] },
  'ไมโครมิเตอร์': { en: ['Micrometer', 'Measures outside dimensions with high precision'], ja: ['マイクロメータ', '外側の寸法を高い精度で測る'] },
  'ไดอัลเกจ': { en: ['Dial gauge', 'Measures runout, parallelism and deviation'], ja: ['ダイヤルゲージ', '振れ、平行度、ずれを測る'] },
  'สว่านไฟฟ้า': { en: ['Electric drill', 'Drills holes and drives screws on site'], ja: ['電動ドリル', '現場での穴あけとねじ締めに使う'] },
  'เครื่องเจียรมือ': { en: ['Angle grinder', 'Cuts, grinds and deburrs metal'], ja: ['ディスクグラインダー', '金属の切断、研削、バリ取りに使う'] },
  'ตู้เชื่อมไฟฟ้า': { en: ['Arc welder', 'Joins metal with heat from an electric arc'], ja: ['アーク溶接機', 'アーク放電の熱で金属をつなぐ'] },
}
function translateDemo() {
  for (const [th, { en, ja }] of Object.entries(TRANSLATIONS)) {
    run('UPDATE categories SET name_en = ?, name_ja = ? WHERE name = ?', en[0], ja[0], th)
    run('UPDATE machines SET name_en = ?, name_ja = ?, description_en = ?, description_ja = ? WHERE name = ?', en[0], ja[0], en[1], ja[1], th)
  }
}

const DOCUMENTS: { title: string; machine: string | null; tags: string[]; summary: string; body: string }[] = [
  {
    title: 'รายการตรวจก่อนเปิดเครื่องกลึง', machine: 'lathe', tags: ['เครื่องกลึง', 'ความปลอดภัย', 'ตรวจก่อนใช้'],
    summary: 'สิ่งที่ต้องตรวจทุกครั้งก่อนกดปุ่มเดินเครื่อง ใช้คู่กับคลิปสอน',
    body: `1. สวมแว่นนิรภัยและรองเท้านิรภัย เก็บแขนเสื้อ ผม และถอดเครื่องประดับ ห้ามสวมถุงมือขณะเครื่องหมุน
2. ตรวจว่าจับชิ้นงานแน่น และถอดประแจหัวจับออกแล้ว
3. ตั้งปลายมีดให้ตรงศูนย์กลางชิ้นงาน และยื่นมีดออกมาเท่าที่จำเป็น
4. หมุนหัวจับด้วยมือหนึ่งรอบ ดูว่าไม่ชนมีดหรือแท่นเลื่อน
5. ทดสอบปุ่มหยุดฉุกเฉิน
6. เลือกความเร็วรอบตามตารางในคู่มือของเครื่อง เริ่มจากความเร็วต่ำก่อน

ถ้าพบสิ่งผิดปกติ ห้ามเปิดเครื่อง ให้แขวนป้ายห้ามใช้และแจ้งหัวหน้างาน`,
  },
  {
    title: 'สาเหตุที่ผิวงานกลึงไม่เรียบและวิธีแก้', machine: 'lathe', tags: ['เครื่องกลึง', 'แก้ปัญหา'],
    summary: 'ไล่ตรวจตามลำดับเมื่อผิวงานเป็นคลื่นหรือเป็นรอย',
    body: `ผิวเป็นรอยถี่: มีดทื่อหรือปลายมีดไม่ตรงศูนย์ ให้ลับหรือเปลี่ยนมีดแล้วตั้งศูนย์ใหม่
ผิวเป็นคลื่นและมีเสียงสั่น: ยื่นมีดหรือชิ้นงานยาวเกินไป ให้ลดระยะยื่น หรือใช้ยันศูนย์ท้ายช่วย
เศษตัดพันชิ้นงาน: ปรับอัตราป้อน และหยุดเครื่องก่อนใช้ตะขอเกี่ยวเศษออก ห้ามใช้มือดึง`,
  },
  {
    title: 'การจับยึดชิ้นงานบนเครื่องกัด', machine: 'milling', tags: ['เครื่องกัด', 'ความปลอดภัย', 'จับยึดชิ้นงาน'],
    summary: 'วิธีใช้ปากกาจับงานและแคลมป์ให้ชิ้นงานไม่หลุดขณะกัด',
    body: `ทำความสะอาดโต๊ะและปากจับก่อนวางงาน เศษเหล็กชิ้นเล็กทำให้งานเอียงได้
วางชิ้นงานบนแท่งขนาน เคาะลงให้แนบ แล้วขันปากกาให้แน่น
ถ้าใช้แคลมป์ ให้โบลต์อยู่ใกล้ชิ้นงานมากกว่าตัวรอง
ตรวจว่าหัวกัดไม่ชนแคลมป์ตลอดระยะที่โต๊ะเคลื่อน`,
  },
  {
    title: 'วิธีอ่านค่าเวอร์เนียร์คาลิปเปอร์ ความละเอียด 0.05 มม.', machine: 'vernier', tags: ['เวอร์เนียร์', 'การวัด', 'พื้นฐาน'],
    summary: 'อ่านสเกลหลัก อ่านสเกลเลื่อน แล้วนำมาบวกกัน',
    body: `1. ปิดปากวัดให้สนิท ตรวจว่าขีด 0 ตรงกัน
2. อ่านสเกลหลัก: ขีดมิลลิเมตรที่อยู่ก่อนขีด 0 ของสเกลเลื่อน เช่น 24 มม.
3. อ่านสเกลเลื่อน: ขีดที่ตรงกับขีดใดขีดหนึ่งบนสเกลหลักพอดี เช่น ขีดที่ 7 คือ 7 x 0.05 = 0.35 มม.
4. นำมาบวกกัน 24 + 0.35 = 24.35 มม.

มองตั้งฉากกับสเกลเสมอ และอย่ากดปากวัดแรงเกินไป`,
  },
  {
    title: 'การดูแลและเก็บรักษาไมโครมิเตอร์', machine: 'micrometer', tags: ['ไมโครมิเตอร์', 'การวัด', 'บำรุงรักษา'],
    summary: 'ทำให้เครื่องมือวัดเที่ยงตรงและใช้ได้นาน',
    body: `เช็ดแกนวัดและแกนรับด้วยผ้าสะอาดก่อนและหลังใช้
ตรวจค่าศูนย์ก่อนวัดทุกครั้ง ใช้ปุ่มกระทบหมุนเข้าหาชิ้นงานเสมอ
เก็บในกล่อง เว้นช่องระหว่างแกนวัดกับแกนรับเล็กน้อย ไม่ขันปิดสนิท
ถ้าทำตก ให้หยุดใช้และส่งสอบเทียบ`,
  },
  {
    title: 'เลือกใบเจียรและใบตัดให้ถูกงาน', machine: 'grinder', tags: ['เครื่องเจียร', 'ความปลอดภัย', 'ตรวจก่อนใช้'],
    summary: 'สิ่งที่ต้องดูบนใบก่อนติดตั้งเข้ากับเครื่องเจียรมือ',
    body: `ความเร็วสูงสุดที่พิมพ์บนใบ ต้องไม่น้อยกว่าความเร็วของเครื่อง
ใบตัดใช้ตัดเท่านั้น ห้ามใช้ด้านข้างเจียร
ห้ามใช้ใบที่ร้าว บิ่น เปียกน้ำ หรือหมดอายุ
ใส่การ์ดครอบใบทุกครั้ง หลังเปลี่ยนใบให้เดินเครื่องเปล่าในทิศที่ปลอดภัยก่อนเริ่มงาน`,
  },
  {
    title: 'อุปกรณ์ป้องกันสำหรับงานเชื่อม', machine: 'welder', tags: ['งานเชื่อม', 'ความปลอดภัย', 'PPE'],
    summary: 'ชุดที่ต้องสวมและการเตรียมพื้นที่ก่อนเริ่มเชื่อม',
    body: `สวมหน้ากากเชื่อม ถุงมือหนัง เสื้อแขนยาวที่ไม่ติดไฟง่าย และรองเท้านิรภัย
ย้ายวัสดุติดไฟออกจากพื้นที่ และเตรียมถังดับเพลิงไว้ใกล้มือ
เปิดพัดลมดูดควัน หรือเชื่อมในที่อากาศถ่ายเท
กั้นฉากเพื่อไม่ให้แสงอาร์กเข้าตาคนรอบข้าง`,
  },
]

function createDemo() {
  const password = hashPassword('demo1234')
  const user = (username: string, name: string, role: Role) =>
    run('INSERT INTO users (username, name, role, password_hash) VALUES (?,?,?,?)', username, name, role, password).id
  const trainee = user('new', 'พนักงานใหม่ (ทดลอง)', 'trainee')
  const senior = user('senior', 'พนักงานอาวุโส (ทดลอง)', 'senior')
  user('manager', 'Manager (ทดลอง)', 'manager')
  user('admin', 'Admin (ทดลอง)', 'admin')

  const machineId = new Map<string, number>()
  CATALOG.forEach(([name, machines], i) => {
    const category = run('INSERT INTO categories (name, sort) VALUES (?,?)', name, i + 1).id
    for (const [slug, title, description] of machines)
      machineId.set(slug, run('INSERT INTO machines (category_id, slug, name, description, art) VALUES (?,?,?,?,?)', category, slug, title, description, slug).id)
  })
  const lathe = machineId.get('lathe')!

  for (const d of DOCUMENTS.toReversed())
    insertDocument({ ...d, machineId: d.machine ? machineId.get(d.machine)! : null, fileId: null, userId: senior })

  const assets = path.join(import.meta.dirname, 'seed-assets')
  const video = path.join(assets, 'lathe-demo.mp4')
  if (existsSync(video)) {
    const file = { id: randomUUID(), ext: '.mp4' }
    copyFileSync(video, filePath(file))
    run('INSERT INTO files VALUES (?,?,?,?,?)', file.id, 'lathe-demo.mp4', file.ext, 'video/mp4', statSync(video).size)
    run('INSERT INTO clips (machine_id, title, file_id, cues, created_by) VALUES (?,?,?,?,?)',
      lathe, 'ตรวจ 5 จุดก่อนเปิดเครื่องกลึง', file.id, readFileSync(path.join(assets, 'lathe-demo.json'), 'utf8'), senior)
  }

  const names = ['สวมแว่นนิรภัย', 'ถอดประแจหัวจับ', 'ตั้งปลายมีดตรงศูนย์', 'หมุนหัวจับด้วยมือ', 'ทดสอบปุ่มหยุดฉุกเฉิน']
  const result = (userId: number, missed: number[], seconds: number, at: string) =>
    run('INSERT INTO sim_results (user_id, machine_id, score, duration_sec, steps, created_at) VALUES (?,?,?,?,?,?)', userId, lathe,
      100 - missed.length * 20, seconds, JSON.stringify(names.map((name, i) => ({ name, passed: !missed.includes(i) }))), at)
  const day = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString().slice(0, 19) + 'Z'
  result(trainee, [1, 3, 4], 94, day(6))
  result(trainee, [3], 71, day(4))
  result(senior, [], 38, day(3))
  result(trainee, [], 52, day(1))
  run("INSERT INTO settings VALUES ('demo', '1')")
}
