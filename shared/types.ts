export const SIDO_LABELS = {
  서울: '서울특별시',
  부산: '부산광역시',
  대구: '대구광역시',
  인천: '인천광역시',
  광주: '광주광역시',
  대전: '대전광역시',
  울산: '울산광역시',
  세종: '세종특별자치시',
  경기: '경기도',
  강원: '강원특별자치도',
  충북: '충청북도',
  충남: '충청남도',
  전북: '전북특별자치도',
  전남: '전라남도',
  경북: '경상북도',
  경남: '경상남도',
  제주: '제주특별자치도',
} as const

export const SIDO_LIST = Object.keys(SIDO_LABELS) as (keyof typeof SIDO_LABELS)[]

export const PROPERTY_TYPES = [
  '아파트',
  '빌라/다세대',
  '오피스텔',
  '단독/다가구',
  '상가/건물',
  '토지/전원주택',
  '지식산업센터/기타',
] as const

export const ANY_TYPE = '무관'

export const STATUS_LABELS = {
  active: '거래중',
  negotiating: '협의중',
  completed: '교환완료',
  expired: '기간만료',
} as const

export const SELLER_LABELS = {
  owner: '소유주 직거래',
  broker: '공인중개사',
} as const

export const CASH_LABELS = {
  can_pay: '추금 지급 가능',
  want_receive: '추금 수령 희망',
  even: '동가 교환',
  negotiable: '협의 가능',
} as const

export const CONTACT_LABELS = {
  phone: '전화번호',
  openchat: '카카오 오픈채팅',
  kakao_id: '카카오톡 ID',
} as const

export const MAX_IMAGES = 3
export const MAX_IMAGE_BYTES = 2 * 1024 * 1024

export type SidoCode = keyof typeof SIDO_LABELS
export type PropertyType = (typeof PROPERTY_TYPES)[number]
export type ListingStatus = keyof typeof STATUS_LABELS
export type SellerType = keyof typeof SELLER_LABELS
export type CashOption = keyof typeof CASH_LABELS
export type ContactType = keyof typeof CONTACT_LABELS

export interface ListingFields {
  sellerType: SellerType
  haveSido: string
  haveSigungu: string
  haveDong: string
  haveType: PropertyType
  havePriceManwon: number
  haveLoanManwon: number
  haveAreaSqm?: number
  title: string
  description: string
  wantRegion: string
  wantTypes: string[]
  wantNote: string
  cashOption: CashOption
  cashLimitManwon?: number
  imageIds: string[]
  contactType: ContactType
  contactValue: string
}

export interface Listing extends ListingFields {
  id: string
  status: ListingStatus
  createdAt: string
  updatedAt: string
  lastRefreshedAt?: string
  expiredAt?: string
  isSample?: boolean
}

export interface MatchCandidate {
  listingId: string
  title: string
  haveSummary: string
  wantSummary: string
  havePriceManwon: number
  cashOption: CashOption
  score: number
  priceDiffManwon: number
  reasons: string[]
}

export interface MatchLogEntry {
  id: string
  sourceListingId: string
  sourceTitle: string
  createdAt: string
  matches: MatchCandidate[]
}

export interface MaintenanceReport {
  runAt: string
  dryRun: boolean
  archiveDays: number
  orphanHours: number
  scannedListings: number
  archivedCount: number
  archivedIds: string[]
  scannedImages: number
  orphanImagesFound: number
  deletedOrphanImages: number
}

export interface AdminOverview {
  counts: {
    total: number
    active: number
    negotiating: number
    completed: number
    expired: number
    images: number
    orphanImages: number
  }
  configStatus: {
    adminKeyConfigured: boolean
    webhookConfigured: boolean
    telegramConfigured: boolean
    archiveAfterDays: number
    scheduleCron: string
  }
  lastMaintenance: MaintenanceReport | null
  recentMatches: MatchLogEntry[]
  listings: Listing[]
}

export interface StoredListing extends Listing {
  passwordHash: string
}

export interface CreateListingInput {
  sellerType: unknown
  haveSido: unknown
  haveSigungu: unknown
  haveDong: unknown
  haveType: unknown
  havePriceManwon: unknown
  haveLoanManwon?: unknown
  haveAreaSqm?: unknown
  title: unknown
  description?: unknown
  wantRegion: unknown
  wantTypes: unknown
  wantNote?: unknown
  cashOption: unknown
  cashLimitManwon?: unknown
  imageIds?: unknown
  contactType: unknown
  contactValue: unknown
  password: unknown
  website?: unknown
}

export interface ListingFilterQuery {
  sido?: string
  haveType?: string
  wantType?: string
  cashOption?: string
  status?: string
  q?: string
}

export function isKeyOf<T extends object>(map: T, value: unknown): value is keyof T {
  return typeof value === 'string' && Object.hasOwn(map, value)
}
