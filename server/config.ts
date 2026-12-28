import { existsSync, mkdirSync } from 'node:fs'
import { homedir } from 'node:os'
import path from 'node:path'

const root = path.resolve(import.meta.dirname, '..')
if (existsSync(path.join(root, '.env'))) process.loadEnvFile(path.join(root, '.env'))

const dataDir = path.resolve(root, process.env.DATA_DIR ?? 'data')

export const config = {
  production: process.argv.includes('--production'),
  port: Number(process.env.PORT ?? 3000),
  host: process.env.HOST ?? '127.0.0.1',
  maxUploadBytes: Number(process.env.MAX_UPLOAD_MB ?? 1024) * 1024 * 1024,
  root,
  dataDir,
  filesDir: path.join(dataDir, 'files'),
  secretFile: path.resolve(process.env.SECRET_FILE ?? path.join(process.env.LOCALAPPDATA ?? path.join(homedir(), '.config'), 'industry-tutorial-webapp', 'secret.key')),
  simsDir: path.resolve(process.env.SIMS_DIR ?? path.join(root, 'sims')),
  distDir: path.join(root, 'dist'),
}

mkdirSync(config.filesDir, { recursive: true })
mkdirSync(config.simsDir, { recursive: true })
