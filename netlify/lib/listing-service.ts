import { randomUUID } from 'node:crypto'
import { maskContactForLog } from '../../shared/contact'
import { filterListings } from '../../shared/filters'
import {
  STATUS_LABELS,
  isKeyOf,
  type CreateListingInput,
  type Listing,
  type ListingFilterQuery,
  type ListingStatus,
  type StoredListing,
} from '../../shared/types'
import { validateCreateListingInput, type FieldErrors } from '../../shared/validation'
import { getImagesStore, getListingsStore } from './blobs'
import { logEvent } from './http'
import { hashPassword, verifyPasswordOrAdmin } from './password'

const LISTING_PREFIX = 'listings/'
const IMAGE_PREFIX = 'images/'
const CLAIM_PREFIX = 'claims/'
const READ_BATCH_SIZE = 20

export function toPublicListing(stored: StoredListing): Listing {
  const { passwordHash: _omitted, ...publicFields } = stored
  return publicFields
}

export class ServiceError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly fields?: FieldErrors,
  ) {
    super(message)
  }
}

export async function listListings(query: ListingFilterQuery = {}): Promise<Listing[]> {
  const store = getListingsStore()
  const { blobs } = await store.list({ prefix: LISTING_PREFIX })
  const items: Listing[] = []

  for (let i = 0; i < blobs.length; i += READ_BATCH_SIZE) {
    const batch = blobs.slice(i, i + READ_BATCH_SIZE)
    const results = await Promise.all(
      batch.map(async (entry) => {
        try {
          const data = (await store.get(entry.key, { type: 'json' })) as StoredListing | null
          if (!data || typeof data.id !== 'string') return null
          return toPublicListing(data)
        } catch (err) {
          logEvent('warn', 'listing_read_skipped', {
            key: entry.key,
            error: err instanceof Error ? err.message : 'unknown',
          })
          return null
        }
      }),
    )
    for (const item of results) {
      if (item) items.push(item)
    }
  }

  items.sort((a, b) => (b.createdAt > a.createdAt ? 1 : b.createdAt < a.createdAt ? -1 : 0))
  return filterListings(items, query)
}

export async function createListing(rawInput: CreateListingInput): Promise<Listing> {
  const validated = validateCreateListingInput(rawInput)
  if (!validated.ok) {
    throw new ServiceError(400, validated.message, validated.fields)
  }

  const listingsStore = getListingsStore()
  const imagesStore = getImagesStore()
  const id = randomUUID()
  const now = new Date().toISOString()

  const claimedImageIds: string[] = []
  try {
    for (const imageId of validated.data.imageIds) {
      const meta = await imagesStore.getMetadata(`${IMAGE_PREFIX}${imageId}`)
      if (!meta) {
        throw new ServiceError(400, '첨부한 사진을 찾을 수 없습니다. 다시 업로드해 주세요.', {
          imageIds: '유효하지 않은 사진이 포함되어 있습니다.',
        })
      }
      const claimRes = await imagesStore.setJSON(
        `${CLAIM_PREFIX}${imageId}`,
        { listingId: id, claimedAt: now },
        { onlyIfNew: true },
      )
      if (!claimRes.modified) {
        throw new ServiceError(409, '이미 다른 매물에 연결된 사진입니다. 새로 업로드해 주세요.', {
          imageIds: '중복 사용된 사진입니다.',
        })
      }
      claimedImageIds.push(imageId)
    }

    const stored: StoredListing = {
      id,
      status: 'active',
      createdAt: now,
      updatedAt: now,
      lastRefreshedAt: now,
      ...validated.data,
      passwordHash: hashPassword(validated.password),
    }

    const writeRes = await listingsStore.setJSON(`${LISTING_PREFIX}${id}.json`, stored, { onlyIfNew: true })
    if (!writeRes.modified) {
      throw new ServiceError(409, '매물 저장 중 충돌이 발생했습니다. 다시 시도해 주세요.')
    }

    logEvent('info', 'listing_created', {
      id,
      sido: stored.haveSido,
      haveType: stored.haveType,
      imageCount: stored.imageIds.length,
      contactPreview: maskContactForLog(stored.contactValue),
    })

    return toPublicListing(stored)
  } catch (err) {
    // Roll back image claims on failure so uploaded images are not locked
    await Promise.allSettled(
      claimedImageIds.map((imageId) => imagesStore.delete(`${CLAIM_PREFIX}${imageId}`)),
    )
    throw err
  }
}

export async function updateListingStatus(
  id: string,
  password: unknown,
  nextStatus: unknown,
  renew = false,
): Promise<Listing> {
  if (!id) throw new ServiceError(400, '매물 ID가 필요합니다.')
  if (typeof password !== 'string' || !password.trim()) {
    throw new ServiceError(400, '관리 비밀번호를 입력해 주세요.')
  }
  if (!isKeyOf(STATUS_LABELS, nextStatus)) {
    throw new ServiceError(400, '유효하지 않은 거래 상태입니다.')
  }

  const store = getListingsStore()
  const key = `${LISTING_PREFIX}${id}.json`
  const entry = await store.getWithMetadata(key, { type: 'json' })
  if (!entry || !entry.data) {
    throw new ServiceError(404, '해당 매물을 찾을 수 없습니다.')
  }

  const stored = entry.data as StoredListing
  if (!verifyPasswordOrAdmin(password.trim(), stored.passwordHash)) {
    logEvent('warn', 'listing_status_auth_failed', { id })
    throw new ServiceError(403, '관리 비밀번호가 일치하지 않습니다.')
  }

  const now = new Date().toISOString()
  const updated: StoredListing = {
    ...stored,
    status: nextStatus as ListingStatus,
    updatedAt: now,
    lastRefreshedAt: renew || nextStatus === 'active' ? now : stored.lastRefreshedAt,
    expiredAt: nextStatus === 'expired' ? stored.expiredAt ?? now : undefined,
  }

  const writeRes = await store.setJSON(key, updated, { onlyIfMatch: entry.etag })
  if (!writeRes.modified) {
    throw new ServiceError(409, '다른 요청으로 매물 상태가 변경되었습니다. 새로고침 후 다시 시도해 주세요.')
  }

  logEvent('info', 'listing_status_updated', { id, status: updated.status })
  return toPublicListing(updated)
}

export async function deleteListing(id: string, password: unknown): Promise<void> {
  if (!id) throw new ServiceError(400, '매물 ID가 필요합니다.')
  if (typeof password !== 'string' || !password.trim()) {
    throw new ServiceError(400, '관리 비밀번호를 입력해 주세요.')
  }

  const listingsStore = getListingsStore()
  const imagesStore = getImagesStore()
  const key = `${LISTING_PREFIX}${id}.json`
  const stored = (await listingsStore.get(key, { type: 'json' })) as StoredListing | null
  if (!stored) {
    throw new ServiceError(404, '해당 매물을 찾을 수 없습니다.')
  }

  if (!verifyPasswordOrAdmin(password.trim(), stored.passwordHash)) {
    logEvent('warn', 'listing_delete_auth_failed', { id })
    throw new ServiceError(403, '관리 비밀번호가 일치하지 않습니다.')
  }

  await listingsStore.delete(key)

  await Promise.allSettled(
    (stored.imageIds ?? []).map(async (imageId) => {
      const claim = (await imagesStore.get(`${CLAIM_PREFIX}${imageId}`, { type: 'json' })) as
        | { listingId?: string }
        | null
      if (!claim || claim.listingId === id) {
        await Promise.allSettled([
          imagesStore.delete(`${IMAGE_PREFIX}${imageId}`),
          imagesStore.delete(`${CLAIM_PREFIX}${imageId}`),
        ])
      }
    }),
  )

  logEvent('info', 'listing_deleted', { id, deletedImages: stored.imageIds?.length ?? 0 })
}
