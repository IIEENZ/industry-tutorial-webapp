/**
 * แปลงข้อความให้อยู่ในรูปที่เทียบกันได้ ใช้กับทั้งดัชนีและคำค้น
 * PDF ภาษาไทยมักให้ "ํา" แทน "ำ" และทำวรรณยุกต์หาย เช่น "เครือง" จึงตัดวรรณยุกต์ออกทั้งสองฝั่ง
 */
export function fold(text: string): string {
  return text.normalize('NFC').replace(/[\u0E48-\u0E4B]/g, '').replace(/\u0E4D\u0E32/g, '\u0E33').toLowerCase()
}
