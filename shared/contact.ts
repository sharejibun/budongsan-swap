import { CONTACT_LABELS, isKeyOf, type ContactType } from './types'

const MOBILE_RE = /^01[016789]\d{7,8}$/
const SEOUL_RE = /^02\d{7,8}$/
const REGIONAL_RE = /^(?:0[3-6][1-5]|070|050\d)\d{7,8}$/
const KAKAO_ID_RE = /^[A-Za-z0-9._-]{3,30}$/

export function formatKoreanPhone(digits: string): string {
  if (digits.startsWith('02')) {
    if (digits.length === 9) return `${digits.slice(0, 2)}-${digits.slice(2, 5)}-${digits.slice(5)}`
    return `${digits.slice(0, 2)}-${digits.slice(2, 6)}-${digits.slice(6)}`
  }
  if (digits.length === 10) {
    return `${digits.slice(0, 3)}-${digits.slice(3, 6)}-${digits.slice(6)}`
  }
  if (digits.length === 11) {
    return `${digits.slice(0, 3)}-${digits.slice(3, 7)}-${digits.slice(7)}`
  }
  return `${digits.slice(0, 4)}-${digits.slice(4, 8)}-${digits.slice(8)}`
}

export function validateAndNormalizeContact(
  rawType: unknown,
  rawValue: unknown,
): { ok: true; contactType: ContactType; contactValue: string } | { ok: false; message: string } {
  if (!isKeyOf(CONTACT_LABELS, rawType)) {
    return { ok: false, message: '연락처 유형을 선택해 주세요.' }
  }
  if (typeof rawValue !== 'string' || !rawValue.trim()) {
    return { ok: false, message: '연락처를 반드시 입력해야 매물을 등록할 수 있습니다.' }
  }

  const trimmed = rawValue.trim()

  if (rawType === 'phone') {
    const digits = trimmed.replace(/[\s\-().]/g, '')
    if (!MOBILE_RE.test(digits) && !SEOUL_RE.test(digits) && !REGIONAL_RE.test(digits)) {
      return {
        ok: false,
        message: '올바른 한국 전화번호 형식을 입력해 주세요. (예: 010-1234-5678, 02-123-4567)',
      }
    }
    return { ok: true, contactType: 'phone', contactValue: formatKoreanPhone(digits) }
  }

  if (rawType === 'openchat') {
    let parsed: URL
    try {
      parsed = new URL(trimmed)
    } catch {
      return { ok: false, message: '올바른 카카오 오픈채팅 URL을 입력해 주세요. (https://open.kakao.com/...)' }
    }
    if (parsed.protocol !== 'https:' || parsed.hostname !== 'open.kakao.com' || parsed.pathname.length < 3) {
      return {
        ok: false,
        message: 'https://open.kakao.com/ 로 시작하는 유효한 오픈채팅 링크만 허용됩니다.',
      }
    }
    return { ok: true, contactType: 'openchat', contactValue: parsed.toString() }
  }

  if (!KAKAO_ID_RE.test(trimmed)) {
    return {
      ok: false,
      message: '카카오톡 ID는 영문·숫자·밑줄(_)·마침표(.)·하이픈(-) 3~30자로 입력해 주세요.',
    }
  }

  return { ok: true, contactType: 'kakao_id', contactValue: trimmed }
}

export function maskContactForLog(value: string): string {
  if (!value) return '[empty]'
  if (value.startsWith('https://')) return 'https://open.kakao.com/[redacted]'
  if (value.length <= 4) return '****'
  return `${value.slice(0, 2)}***${value.slice(-2)}`
}
