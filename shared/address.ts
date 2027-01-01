/**
 * Address privacy rules. Region fields allow legal administrative names that
 * contain digits (e.g., "역삼1동", "종로1가", "성수2가3동") while blocking
 * lot numbers, street numbers, building/unit numbers, and floor numbers.
 * Free-text fields are masked rather than rejected.
 *
 * All regexes avoid lookbehind for older Safari compatibility.
 */
export const ADDRESS_MASK = '[상세주소 비공개]'

const LEGAL_SIGUNGU_RE = /^[가-힣0-9·.\-\s]{2,24}$/
const LEGAL_DONG_RE = /^[가-힣]{1,10}(?:[0-9]{1,2}(?:[·.][0-9]{1,2})?)?(?:가|동|읍|면|리)(?:[0-9]{1,2}동)?$/

const DETAILED_IN_REGION_PATTERNS: RegExp[] = [
  /\d+\s*-\s*\d+/,
  /\d+\s*번지/,
  /산\s*\d+/,
  /[가-힣0-9]+(?:대로|로|길)\s+\d+/,
  /(?:^|\s)\d{1,4}\s*동(?:\s|$)/,
  /\d{1,5}\s*호(?:\s|$)/,
  /(?:지하|반지하|옥탑)?\s*\d{1,3}\s*층/,
  /\bB\d+\b/i,
]

const TEXT_MASK_PATTERNS: RegExp[] = [
  // e.g. "101동 1204호", "101동1204호", "제101동 제1204호"
  /(^|[^0-9])\d{1,4}\s*동\s*제?\s*\d{1,5}\s*호(?!선)/g,
  // e.g. "A동 302호", "나동 101호"
  /(^|[^가-힣A-Za-z0-9])[A-Za-z가나다라마바사아자차카타파하]\s*동\s*제?\s*\d{1,5}\s*호/g,
  // e.g. "역삼동 723-11", "역삼동 723-11번지"
  /(^|[^0-9])([가-힣]{1,8}(?:동|읍|면|리|가))\s+(?:산\s*)?\d{1,5}(?:-\d{1,5})?\s*(?:번지)?/g,
  // e.g. "테헤란로 152", "강남대로 456길 12"
  /(^|[^가-힣A-Za-z0-9])[가-힣0-9]{1,14}(?:대로|로)\s*\d{1,5}(?:\s*번?길\s*\d{1,5})?(?:-\d{1,4})?/g,
  // e.g. "123-45번지", "산12-3번지"
  /(^|[^0-9])(?:산\s*)?\d{1,5}(?:-\d{1,5})?\s*번지/g,
  // e.g. "지번 123-45"
  /(^|[^가-힣A-Za-z0-9])지번\s*(?:산\s*)?\d{1,5}(?:-\d{1,5})?/g,
  // e.g. "1204호", "302호" (without touching "2호선")
  /(^|[^0-9])\d{3,5}\s*호(?!선)/g,
  // e.g. "지하1층", "지하 2층"
  /(^|[^가-힣A-Za-z0-9])(?:지하|반지하)\s*\d{1,2}\s*층/g,
]

export function validateRegionField(
  field: 'sigungu' | 'dong',
  raw: unknown,
): { ok: true; value: string } | { ok: false; message: string } {
  if (typeof raw !== 'string') {
    return { ok: false, message: field === 'sigungu' ? '시/군/구를 입력해 주세요.' : '읍/면/동을 입력해 주세요.' }
  }
  const value = raw.trim().replace(/\s+/g, ' ')
  if (!value) {
    return { ok: false, message: field === 'sigungu' ? '시/군/구를 입력해 주세요.' : '읍/면/동을 입력해 주세요.' }
  }

  for (const pattern of DETAILED_IN_REGION_PATTERNS) {
    if (pattern.test(value)) {
      return {
        ok: false,
        message: '상세 주소(번지, 도로명번호, 동·호수, 층수)는 입력할 수 없습니다. 읍/면/동까지만 입력해 주세요.',
      }
    }
  }

  if (field === 'sigungu') {
    if (!LEGAL_SIGUNGU_RE.test(value) || /\d{3,}/.test(value)) {
      return { ok: false, message: '시/군/구 형식이 올바르지 않습니다. (예: 강남구, 성남시 분당구)' }
    }
    return { ok: true, value }
  }

  const compact = value.replace(/\s+/g, '')
  if (!LEGAL_DONG_RE.test(compact)) {
    return { ok: false, message: '읍/면/동까지만 입력해 주세요. (예: 역삼동, 역삼1동, 정자동)' }
  }

  return { ok: true, value: compact }
}

export function maskDetailedAddressText(raw: string): string {
  let result = raw
  for (const pattern of TEXT_MASK_PATTERNS) {
    result = result.replace(pattern, (...args) => {
      const prefix = typeof args[1] === 'string' ? args[1] : ''
      // For "역삼동 723-11", args[2] is the dong name we want to preserve
      if (args.length >= 5 && typeof args[2] === 'string' && /(?:동|읍|면|리|가)$/.test(args[2])) {
        return `${prefix}${args[2]} ${ADDRESS_MASK}`
      }
      return `${prefix}${ADDRESS_MASK}`
    })
  }
  return result.replace(/(?:\[상세주소 비공개\]\s*){2,}/g, `${ADDRESS_MASK} `).trim()
}
