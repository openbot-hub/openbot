import type { PartialTranslation } from "../../../message";
import type { messages as source } from "../../en/error/attachment";

export const messages = {
  "error.attachment.notFound": "ไม่พบไฟล์แนบ",
  "error.attachment.fileTooLarge": "มีไฟล์ที่เกินขีดจำกัด 100 MB",
  "error.attachment.namedFileTooLarge": "{name} มีขนาดเกินขีดจำกัด 100 MB",
  "error.attachment.emptyFile": "{name} ว่างเปล่าหรือ OpenBot อ่านไม่ได้ บันทึกไฟล์อีกครั้ง แล้วแนบใหม่",
  "error.attachment.totalTooLarge": "ไฟล์แนบรวมกันเกินขีดจำกัด 250 MB",
  "error.attachment.unavailable": "ไฟล์นี้ไม่มีให้ใช้งานแล้ว",
  "error.attachment.noApp": "ไม่มีแอปบนคอมพิวเตอร์เครื่องนี้ที่เปิดไฟล์นี้ได้ ดาวน์โหลดไฟล์ แล้วเปิดจากตัวจัดการไฟล์",
  "error.attachment.downloadsUnavailable": "OpenBot หาหรือสร้างโฟลเดอร์ดาวน์โหลดไม่ได้ ตรวจสอบโฟลเดอร์ แล้วลองอีกครั้ง",
  "error.attachment.tooMany": "เลือกได้ไม่เกิน {limit} ไฟล์",
  "error.attachment.hiddenFiles": "ไฟล์เพิ่มเติมในข้อความนี้ ({total}): {names} อัปเดต OpenBot เพื่อดูไฟล์",
  "error.attachment.mediaUnsupported": "เซิร์ฟเวอร์นี้ไม่รองรับไฟล์แนบ MP3 หรือ MOV อัปเดต OpenBot บนโฮสต์แล้วลองอีกครั้ง",
  "error.attachment.emlUnsupported": "เซิร์ฟเวอร์นี้ไม่รองรับไฟล์แนบ EML อัปเดต OpenBot บนโฮสต์แล้วลองอีกครั้ง",
  "error.attachment.zipUnsupported": "เซิร์ฟเวอร์นี้ไม่รองรับไฟล์แนบ ZIP อัปเดต OpenBot บนโฮสต์แล้วลองอีกครั้ง",
  "error.attachment.mp4Unsupported": "เซิร์ฟเวอร์นี้ไม่รองรับไฟล์แนบ MP4 อัปเดต OpenBot บนโฮสต์แล้วลองอีกครั้ง",
  "error.attachment.svgUnsupported": "เซิร์ฟเวอร์นี้ไม่รองรับไฟล์แนบ SVG อัปเดต OpenBot บนโฮสต์แล้วลองอีกครั้ง",
  "error.attachment.previewTooLarge": "ไฟล์เกินขีดจำกัด 100 MB",
  "error.attachment.fileOverOneGb": "แต่ละไฟล์มีขนาดได้สูงสุด 1 GB",
  "error.attachment.namedFileOverOneGb": "{name} มีขนาดใหญ่กว่า 1 GB",
  "error.attachment.totalOverTwoGb": "ไฟล์ในหนึ่งข้อความรวมกันมีขนาดได้สูงสุด 2 GB",
  "error.attachment.serverNoSpace": "เซิร์ฟเวอร์มีพื้นที่ว่างในดิสก์ไม่พอสำหรับไฟล์นี้",
  "error.attachment.uploadClosed": "การอัปโหลดไฟล์หยุดลง ลองอีกครั้ง",
  "error.attachment.uploadPartInvalid": "บางส่วนของไฟล์มาถึงไม่ถูกต้อง ลองอีกครั้ง",
} as const satisfies PartialTranslation<typeof source>;
