/** ข้อผิดพลาดที่ส่งข้อความให้ผู้ใช้อ่านได้ตรงๆ */
export class HttpError extends Error {
  statusCode: number
  constructor(statusCode: number, message: string) {
    super(message)
    this.statusCode = statusCode
  }
}
export const notFound = (what: string) => new HttpError(404, `ไม่พบ${what}`)
