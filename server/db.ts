import path from 'node:path'
import { DatabaseSync, type SQLInputValue } from 'node:sqlite'
import { config } from './config.ts'

const raw = new DatabaseSync(path.join(config.dataDir, 'app.db'))

// ใช้ journal แบบ DELETE (ไม่ใช่ WAL) เพราะมี process เดียว และโฟลเดอร์อาจถูก OneDrive ซิงก์
// WAL จะแยกข้อมูลเป็นหลายไฟล์ ถ้าซิงก์ไม่พร้อมกันฐานข้อมูลจะเสียได้
raw.exec(`
PRAGMA journal_mode = DELETE;
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY, username TEXT NOT NULL UNIQUE COLLATE NOCASE, name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('trainee','senior','manager','admin')),
  password_hash TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now')));

CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users ON DELETE CASCADE,
  expires_at INTEGER NOT NULL);

CREATE TABLE IF NOT EXISTS files (
  id TEXT PRIMARY KEY, original_name TEXT NOT NULL, ext TEXT NOT NULL, mime TEXT NOT NULL, size INTEGER NOT NULL);

CREATE TABLE IF NOT EXISTS categories (
  id INTEGER PRIMARY KEY, name TEXT NOT NULL, sort INTEGER NOT NULL DEFAULT 0);

CREATE TABLE IF NOT EXISTS machines (
  id INTEGER PRIMARY KEY, category_id INTEGER NOT NULL REFERENCES categories,
  slug TEXT NOT NULL UNIQUE, name TEXT NOT NULL, description TEXT NOT NULL DEFAULT '',
  art TEXT NOT NULL DEFAULT '', image_id TEXT REFERENCES files);

CREATE TABLE IF NOT EXISTS clips (
  id INTEGER PRIMARY KEY, machine_id INTEGER NOT NULL REFERENCES machines ON DELETE CASCADE,
  title TEXT NOT NULL, file_id TEXT NOT NULL REFERENCES files,
  cues TEXT NOT NULL DEFAULT '[]', cues_estimated INTEGER NOT NULL DEFAULT 0,
  created_by INTEGER NOT NULL REFERENCES users,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now')));

CREATE TABLE IF NOT EXISTS documents (
  id INTEGER PRIMARY KEY, title TEXT NOT NULL, summary TEXT NOT NULL DEFAULT '', body TEXT NOT NULL DEFAULT '',
  machine_id INTEGER REFERENCES machines ON DELETE SET NULL, file_id TEXT REFERENCES files,
  created_by INTEGER NOT NULL REFERENCES users,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now')));

CREATE TABLE IF NOT EXISTS tags (id INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE COLLATE NOCASE);
CREATE TABLE IF NOT EXISTS document_tags (
  document_id INTEGER NOT NULL REFERENCES documents ON DELETE CASCADE,
  tag_id INTEGER NOT NULL REFERENCES tags ON DELETE CASCADE, PRIMARY KEY (document_id, tag_id));

-- trigram ค้นภาษาไทยได้โดยไม่ต้องตัดคำ ข้อความในตารางนี้ผ่าน fold() แล้ว ใช้ค้นอย่างเดียว ไม่ใช้แสดงผล
CREATE VIRTUAL TABLE IF NOT EXISTS documents_fts USING fts5(title, summary, body, tags, tokenize='trigram');

CREATE TABLE IF NOT EXISTS sim_results (
  id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users, machine_id INTEGER NOT NULL REFERENCES machines ON DELETE CASCADE,
  score INTEGER NOT NULL CHECK (score BETWEEN 0 AND 100), duration_sec INTEGER NOT NULL, steps TEXT NOT NULL DEFAULT '[]',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now')));

CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
`)

/** true = รอบนี้เพิ่งเพิ่มคอลัมน์ชื่อภาษาอังกฤษและญี่ปุ่นให้ฐานข้อมูล */
export const addedTranslations = !raw.prepare("SELECT 1 FROM pragma_table_info('machines') WHERE name = 'name_en'").get()
if (addedTranslations) {
  const columns = { categories: ['name'], machines: ['name', 'description'] }
  raw.exec(`BEGIN; ${Object.entries(columns).flatMap(([table, fields]) => fields.flatMap((f) => ['en', 'ja'].map((lang) =>
    `ALTER TABLE ${table} ADD COLUMN ${f}_${lang} TEXT NOT NULL DEFAULT '';`))).join(' ')} COMMIT;`)
}

export function all<T>(sql: string, ...params: SQLInputValue[]): T[] {
  return raw.prepare(sql).all(...params) as T[]
}
export function get<T>(sql: string, ...params: SQLInputValue[]): T | undefined {
  return raw.prepare(sql).get(...params) as T | undefined
}
export function run(sql: string, ...params: SQLInputValue[]): { id: number; changes: number } {
  const r = raw.prepare(sql).run(...params)
  return { id: Number(r.lastInsertRowid), changes: Number(r.changes) }
}
export function transaction<T>(fn: () => T): T {
  raw.exec('BEGIN')
  try {
    const result = fn()
    raw.exec('COMMIT')
    return result
  } catch (err) {
    raw.exec('ROLLBACK')
    throw err
  }
}
export const closeDatabase = () => raw.close()
