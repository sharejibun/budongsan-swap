import type {
  AdminOverview,
  CreateListingInput,
  Listing,
  ListingStatus,
  MaintenanceReport,
  MatchCandidate,
} from '../../shared/types'
import type { FieldErrors } from '../../shared/validation'

export class ApiError extends Error {
  constructor(
    message: string,
    readonly fields: FieldErrors = {},
    readonly status = 400,
  ) {
    super(message)
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response
  try {
    response = await fetch(path, init)
  } catch {
    throw new ApiError('네트워크에 연결할 수 없습니다. 인터넷 연결을 확인해 주세요.', {}, 0)
  }

  if (response.status === 429) {
    throw new ApiError('요청이 너무 많습니다. 1분 후 다시 시도해 주세요.', {}, 429)
  }

  const data = await response.json().catch(() => null)
  if (!response.ok || !data) {
    const message =
      (data && typeof data.error === 'string' && data.error) ||
      `요청을 처리하지 못했습니다. (HTTP ${response.status})`
    const fields =
      data && data.fields && typeof data.fields === 'object' ? (data.fields as FieldErrors) : {}
    throw new ApiError(message, fields, response.status)
  }

  return data as T
}

export async function fetchListings(status?: string): Promise<Listing[]> {
  const qs = status ? `?status=${encodeURIComponent(status)}` : ''
  const res = await request<{ listings: Listing[] }>(`/api/listings${qs}`)
  return res.listings
}

export async function createListingApi(
  payload: CreateListingInput,
): Promise<{ listing: Listing; autoMatches: MatchCandidate[] }> {
  const res = await request<{ listing: Listing; autoMatches?: MatchCandidate[] }>('/api/listings', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(payload),
  })
  return { listing: res.listing, autoMatches: res.autoMatches ?? [] }
}

export async function updateListingStatusApi(
  id: string,
  password: string,
  status: ListingStatus,
  renew = false,
): Promise<Listing> {
  const res = await request<{ listing: Listing }>(`/api/listings/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ password, status, renew }),
  })
  return res.listing
}

export async function deleteListingApi(id: string, password: string): Promise<void> {
  await request<{ deleted: boolean }>(`/api/listings/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ password }),
  })
}

export async function uploadImageApi(
  blob: Blob,
  filename = 'photo.jpg',
): Promise<{ imageId: string; url: string }> {
  const form = new FormData()
  form.append('file', blob, filename)
  return request<{ imageId: string; url: string }>('/api/images', {
    method: 'POST',
    body: form,
  })
}

export async function fetchAdminOverviewApi(adminKey: string): Promise<AdminOverview> {
  return request<AdminOverview>('/api/admin/overview', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ adminKey }),
  })
}

export async function runAdminMaintenanceApi(
  adminKey: string,
  dryRun: boolean,
): Promise<MaintenanceReport> {
  const res = await request<{ report: MaintenanceReport }>('/api/admin/maintenance', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ adminKey, dryRun }),
  })
  return res.report
}
