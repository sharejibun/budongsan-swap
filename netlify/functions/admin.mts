import type { Config } from '@netlify/functions'
import type { AdminOverview } from '../../shared/types'
import { getArchiveAfterDays, getEnv } from '../lib/env'
import { errorResponse, jsonResponse, logEvent } from '../lib/http'
import { listListings } from '../lib/listing-service'
import {
  countImageInventory,
  getLastMaintenanceReport,
  runMaintenance,
} from '../lib/maintenance-service'
import { listRecentMatchLogs } from '../lib/matching-service'
import { hasAdminDeleteKey, verifyAdminKeyOnly } from '../lib/password'

// Keep rateLimit omitted here so only listings.mts and images.mts use the Free plan's 2-rule cap.
export const config: Config = {
  path: ['/api/admin/overview', '/api/admin/maintenance'],
  method: ['POST'],
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

export default async (req: Request): Promise<Response> => {
  const url = new URL(req.url)
  const body = (await req.json().catch(() => ({}))) as {
    adminKey?: unknown
    dryRun?: unknown
  }
  const headerKey = req.headers.get('x-admin-key')
  const candidateKey = typeof body.adminKey === 'string' ? body.adminKey : headerKey ?? ''

  if (!hasAdminDeleteKey()) {
    return errorResponse(503, '서버에 ADMIN_DELETE_KEY 환경변수가 설정되지 않았습니다.')
  }

  if (!verifyAdminKeyOnly(candidateKey)) {
    await sleep(350)
    logEvent('warn', 'admin_auth_failed', { path: url.pathname })
    return errorResponse(401, '운영자 마스터 키가 일치하지 않습니다.')
  }

  try {
    if (url.pathname.endsWith('/maintenance')) {
      const report = await runMaintenance({ dryRun: Boolean(body.dryRun) })
      return jsonResponse({ report }, 200)
    }

    const [allListings, imageCounts, lastMaintenance, recentMatches] = await Promise.all([
      listListings({ status: 'all' }),
      countImageInventory(),
      getLastMaintenanceReport(),
      listRecentMatchLogs(20),
    ])

    const overview: AdminOverview = {
      counts: {
        total: allListings.length,
        active: allListings.filter((i) => i.status === 'active').length,
        negotiating: allListings.filter((i) => i.status === 'negotiating').length,
        completed: allListings.filter((i) => i.status === 'completed').length,
        expired: allListings.filter((i) => i.status === 'expired').length,
        images: imageCounts.images,
        orphanImages: imageCounts.orphanImages,
      },
      configStatus: {
        adminKeyConfigured: true,
        webhookConfigured: Boolean(getEnv('MATCH_WEBHOOK_URL')),
        telegramConfigured: Boolean(getEnv('TELEGRAM_BOT_TOKEN') && getEnv('TELEGRAM_CHAT_ID')),
        archiveAfterDays: getArchiveAfterDays(),
        scheduleCron: '0 18 * * * (매일 새벽 3시 KST)',
      },
      lastMaintenance,
      recentMatches,
      listings: allListings,
    }

    return jsonResponse(overview, 200)
  } catch (err) {
    logEvent('error', 'admin_unhandled_error', {
      path: url.pathname,
      error: err instanceof Error ? err.message : 'unknown',
    })
    return errorResponse(500, '운영자 콘솔 데이터를 불러오는 중 오류가 발생했습니다.')
  }
}
