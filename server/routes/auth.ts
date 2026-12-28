import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import { currentUser, login, logout } from '../auth.ts'
import { isDemo } from '../seed.ts'

export function authRoutes(app: FastifyInstance) {
  app.get('/api/me', async (req) => ({ user: currentUser(req), demo: isDemo() }))
  app.post('/api/login', async (req, reply) => {
    const { username, password } = z.object({ username: z.string().min(1).max(100), password: z.string().min(1).max(200) }).parse(req.body)
    return { user: login(req, reply, username, password) }
  })
  app.post('/api/logout', async (req, reply) => {
    logout(req, reply)
    return { ok: true }
  })
}
