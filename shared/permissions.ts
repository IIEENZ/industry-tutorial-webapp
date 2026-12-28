// ตารางสิทธิ์ของทั้งระบบ ใช้ร่วมกันทั้งหน้าเว็บ (ซ่อนปุ่ม) และ server (บังคับจริง)
export const ROLES = ['trainee', 'senior', 'manager', 'admin'] as const
export type Role = (typeof ROLES)[number]

export const ROLE_LABEL: Record<Role, string> = {
  trainee: 'พนักงานใหม่',
  senior: 'พนักงานอาวุโส',
  manager: 'Manager / Executive',
  admin: 'Admin',
}

const GRANTS = {
  // ดูคลิป ทำ simulation ค้นเอกสาร ถาม Homemade AI
  learn: ['trainee', 'senior', 'manager', 'admin'],
  uploadClip: ['senior', 'manager', 'admin'],
  addDocument: ['senior', 'manager', 'admin'],
  viewAllScores: ['manager', 'admin'],
  administer: ['admin'],
} as const satisfies Record<string, readonly Role[]>

export type Permission = keyof typeof GRANTS

export function can(role: Role, permission: Permission): boolean {
  return (GRANTS[permission] as readonly Role[]).includes(role)
}
