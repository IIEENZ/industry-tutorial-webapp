import { createContext, useContext } from 'react'
import { can, type Permission } from '../../shared/permissions.ts'
import type { User } from '../../shared/types.ts'

interface Session { user: User; signOut: () => void }
export const SessionContext = createContext<Session | null>(null)

export function useSession() {
  const s = useContext(SessionContext)!
  return { ...s, can: (p: Permission) => can(s.user.role, p) }
}
