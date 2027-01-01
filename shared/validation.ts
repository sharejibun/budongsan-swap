import { maskDetailedAddressText, validateRegionField } from './address'
import { validateAndNormalizeContact } from './contact'
import {
  ANY_TYPE,
  CASH_LABELS,
  MAX_IMAGES,
  PROPERTY_TYPES,
  SELLER_LABELS,
  SIDO_LABELS,
  isKeyOf,
  type CreateListingInput,
  type ListingFields,
  type PropertyType,
} from './types'

export type FieldErrors = Record<string, string>

const SAFE_IMAGE_ID_RE = /^[a-zA-Z0-9_-]{8,64}$/
const ALLOWED_WANT_TYPES = new Set<string>([...PROPERTY_TYPES, ANY_TYPE])

function cleanText(raw: unknown): string {
  if (typeof raw !== 'string') return ''
  return raw.replace(/[<>]/g, '').trim()
}

function parseOptionalPositiveNumber(raw: unknown): number | undefined | 'invalid' {
  if (raw === undefined || raw === null || raw === '') return undefined
  const num = Number(raw)
  if (!Number.isFinite(num) || num <= 0) return 'invalid'
  return Math.round(num * 10) / 10
}

function parseNonNegativeInt(raw: unknown, defaultValue = 0): number | 'invalid' {
  if (raw === undefined || raw === null || raw === '') return defaultValue
  const num = Number(raw)
  if (!Number.isFinite(num) || num < 0) return 'invalid'
  return Math.round(num)
}

export function validateCreateListingInput(
  raw: CreateListingInput,
): { ok: true; data: ListingFields; password: string } | { ok: false; message: string; fields: FieldErrors } {
  const fields: FieldErrors = {}

  // Honeypot anti-spam trap
  if (typeof raw.website === 'string' && raw.website.trim().length > 0) {
    return { ok: false, message: '비정상적인 요청이 감지되었습니다.', fields: {} }
  }

  if (!isKeyOf(SELLER_LABELS, raw.sellerType)) {
    fields.sellerType = '등록자 구분을 선택해 주세요.'
  }

  if (!isKeyOf(SIDO_LABELS, raw.haveSido)) {
    fields.haveSido = '시/도를 선택해 주세요.'
  }

  const sigunguCheck = validateRegionField('sigungu', raw.haveSigungu)
  if (!sigunguCheck.ok) fields.haveSigungu = sigunguCheck.message

  const dongCheck = validateRegionField('dong', raw.haveDong)
  if (!dongCheck.ok) fields.haveDong = dongCheck.message

  if (typeof raw.haveType !== 'string' || !(PROPERTY_TYPES as readonly string[]).includes(raw.haveType)) {
    fields.haveType = '보유 물건 유형을 선택해 주세요.'
  }

  const priceNum = Number(raw.havePriceManwon)
  if (!Number.isFinite(priceNum) || priceNum <= 0 || priceNum > 10_000_000) {
    fields.havePriceManwon = '추정 가액(만원 단위)을 1만원 이상으로 입력해 주세요.'
  }

  const loanNum = parseNonNegativeInt(raw.haveLoanManwon, 0)
  if (loanNum === 'invalid' || loanNum > 10_000_000) {
    fields.haveLoanManwon = '융자/보증금은 0 이상의 숫자로 입력해 주세요.'
  }

  const areaNum = parseOptionalPositiveNumber(raw.haveAreaSqm)
  if (areaNum === 'invalid' || (typeof areaNum === 'number' && areaNum > 1_000_000)) {
    fields.haveAreaSqm = '전용면적(㎡)은 0보다 큰 숫자로 입력해 주세요.'
  }

  const rawTitle = cleanText(raw.title)
  const maskedTitle = maskDetailedAddressText(rawTitle)
  if (maskedTitle.length < 5 || maskedTitle.length > 60) {
    fields.title = '매물 한줄 제목은 5~60자로 입력해 주세요.'
  }

  const rawDescription = cleanText(raw.description)
  const maskedDescription = maskDetailedAddressText(rawDescription)
  if (maskedDescription.length > 600) {
    fields.description = '상세 설명은 600자 이내로 입력해 주세요.'
  }

  const wantRegion = maskDetailedAddressText(cleanText(raw.wantRegion))
  if (wantRegion.length < 2 || wantRegion.length > 50) {
    fields.wantRegion = '희망 지역을 2~50자로 입력해 주세요.'
  }

  const wantTypesRaw = Array.isArray(raw.wantTypes) ? raw.wantTypes : []
  const wantTypes = Array.from(
    new Set(wantTypesRaw.filter((t): t is string => typeof t === 'string' && ALLOWED_WANT_TYPES.has(t))),
  )
  if (wantTypes.length === 0) {
    fields.wantTypes = '희망 물건 유형을 1개 이상 선택해 주세요.'
  }

  const wantNote = maskDetailedAddressText(cleanText(raw.wantNote))
  if (wantNote.length > 300) {
    fields.wantNote = '희망 조건 메모는 300자 이내로 입력해 주세요.'
  }

  if (!isKeyOf(CASH_LABELS, raw.cashOption)) {
    fields.cashOption = '추금 조건을 선택해 주세요.'
  }

  const cashLimitNum = parseOptionalPositiveNumber(raw.cashLimitManwon)
  if (cashLimitNum === 'invalid' || (typeof cashLimitNum === 'number' && cashLimitNum > 10_000_000)) {
    fields.cashLimitManwon = '추금 한도(만원)는 0보다 큰 숫자로 입력해 주세요.'
  }

  const imageIdsRaw = Array.isArray(raw.imageIds) ? raw.imageIds : []
  const imageIds = Array.from(
    new Set(imageIdsRaw.filter((id): id is string => typeof id === 'string' && SAFE_IMAGE_ID_RE.test(id))),
  )
  if (imageIdsRaw.length > MAX_IMAGES || imageIds.length !== imageIdsRaw.length) {
    fields.imageIds = `대표 사진은 최대 ${MAX_IMAGES}장까지 유효한 형식으로 첨부할 수 있습니다.`
  }

  const contactCheck = validateAndNormalizeContact(raw.contactType, raw.contactValue)
  if (!contactCheck.ok) {
    fields.contactValue = contactCheck.message
  }

  const password = typeof raw.password === 'string' ? raw.password.trim() : ''
  if (password.length < 4 || password.length > 20) {
    fields.password = '매물 관리 비밀번호는 4~20자로 설정해 주세요.'
  }

  if (Object.keys(fields).length > 0 || !contactCheck.ok || !sigunguCheck.ok || !dongCheck.ok) {
    const firstMessage = Object.values(fields)[0] ?? '입력값을 확인해 주세요.'
    return { ok: false, message: firstMessage, fields }
  }

  return {
    ok: true,
    password,
    data: {
      sellerType: raw.sellerType as ListingFields['sellerType'],
      haveSido: raw.haveSido as string,
      haveSigungu: sigunguCheck.value,
      haveDong: dongCheck.value,
      haveType: raw.haveType as PropertyType,
      havePriceManwon: Math.round(priceNum),
      haveLoanManwon: loanNum as number,
      haveAreaSqm: areaNum === 'invalid' ? undefined : areaNum,
      title: maskedTitle,
      description: maskedDescription,
      wantRegion,
      wantTypes,
      wantNote,
      cashOption: raw.cashOption as ListingFields['cashOption'],
      cashLimitManwon: cashLimitNum === 'invalid' ? undefined : cashLimitNum,
      imageIds,
      contactType: contactCheck.contactType,
      contactValue: contactCheck.contactValue,
    },
  }
}
