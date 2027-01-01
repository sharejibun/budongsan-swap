import type { Config, Context } from '@netlify/functions'
import type { CreateListingInput } from '../../shared/types'
import { errorResponse, jsonResponse, logEvent } from '../lib/http'
import {
  ServiceError,
  createListing,
  deleteListing,
  listListings,
  updateListingStatus,
} from '../lib/listing-service'
import { dispatchMatchNotifications, processAutoMatches } from '../lib/matching-service'

export const config: Config = {
  path: ['/api/listings', '/api/listings/:id'],
  method: ['GET', 'POST', 'PATCH', 'DELETE'],
  rateLimit: {
    action: 'rate_limit',
    aggregateBy: ['ip'],
    windowSize: 60,
    windowLimit: 40,
  } as NonNullable<Config['rateLimit']>,
}

export default async (req: Request, context: Context): Promise<Response> => {
  const id = context.params?.id

  try {
    if (req.method === 'GET' && !id) {
      const url = new URL(req.url)
      const listings = await listListings({
        sido: url.searchParams.get('sido') ?? undefined,
        haveType: url.searchParams.get('haveType') ?? undefined,
        wantType: url.searchParams.get('wantType') ?? undefined,
        cashOption: url.searchParams.get('cashOption') ?? undefined,
        status: url.searchParams.get('status') ?? undefined,
        q: url.searchParams.get('q') ?? undefined,
      })
      return jsonResponse({ listings }, 200)
    }

    if (req.method === 'POST' && !id) {
      const body = (await req.json().catch(() => null)) as CreateListingInput | null
      if (!body || typeof body !== 'object') {
        return errorResponse(400, '올바른 JSON 요청 본문이 필요합니다.')
      }
      const listing = await createListing(body)
      const autoMatches = await processAutoMatches(listing)
      if (autoMatches.length > 0 && typeof context.waitUntil === 'function') {
        context.waitUntil(dispatchMatchNotifications(listing, autoMatches, context.site?.url))
      }
      return jsonResponse({ listing, autoMatches }, 201)
    }

    if (req.method === 'PATCH' && id) {
      const body = (await req.json().catch(() => null)) as {
        password?: unknown
        status?: unknown
        renew?: unknown
      } | null
      if (!body || typeof body !== 'object') {
        return errorResponse(400, '올바른 JSON 요청 본문이 필요합니다.')
      }
      const listing = await updateListingStatus(id, body.password, body.status, Boolean(body.renew))
      return jsonResponse({ listing }, 200)
    }

    if (req.method === 'DELETE' && id) {
      const body = (await req.json().catch(() => null)) as { password?: unknown } | null
      if (!body || typeof body !== 'object') {
        return errorResponse(400, '관리 비밀번호를 포함한 JSON 요청이 필요합니다.')
      }
      await deleteListing(id, body.password)
      return jsonResponse({ deleted: true }, 200)
    }

    return errorResponse(405, '허용되지 않은 요청 방식입니다.')
  } catch (err) {
    if (err instanceof ServiceError) {
      return errorResponse(err.status, err.message, err.fields)
    }
    logEvent('error', 'listings_unhandled_error', {
      method: req.method,
      error: err instanceof Error ? err.message : 'unknown',
    })
    return errorResponse(500, '서버 처리 중 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.')
  }
}
