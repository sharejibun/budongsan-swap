import { randomUUID } from 'node:crypto'
import { formatKoreanPrice } from '../../shared/format'
import { findMatchesForListing } from '../../shared/matching'
import type { Listing, MatchCandidate, MatchLogEntry } from '../../shared/types'
import { getListingsStore } from './blobs'
import { getEnv } from './env'
import { logEvent } from './http'
import { listListings } from './listing-service'

const MATCH_PREFIX = 'matches/'

export function buildMatchNotificationText(
  source: Listing,
  matches: MatchCandidate[],
  siteUrl?: string,
): string {
  const baseUrl = siteUrl ? siteUrl.replace(/\/$/, '') : ''
  const sourceLink = baseUrl ? `${baseUrl}/?item=${encodeURIComponent(source.id)}` : `/?item=${source.id}`
  const header = `[부동산 교환 자동매칭] ${source.haveSido} ${source.haveSigungu} ${source.haveDong} · ${source.haveType} (${formatKoreanPrice(source.havePriceManwon)})`
  const wantLine = `희망: ${source.wantRegion} (${source.wantTypes.join(', ')})`
  const topLines = matches.slice(0, 3).map((m, idx) => {
    const link = baseUrl ? `${baseUrl}/?item=${encodeURIComponent(m.listingId)}` : `/?item=${m.listingId}`
    return `${idx + 1}. [${m.score}% 일치] ${m.haveSummary}\n   → ${m.reasons.join(' · ')}\n   ${link}`
  })
  return `${header}\n${wantLine}\n신규 매물: ${sourceLink}\n\n추천 교환 매물 ${matches.length}건:\n${topLines.join('\n')}`
}

export function buildWebhookPayload(
  webhookUrl: string,
  source: Listing,
  matches: MatchCandidate[],
  siteUrl?: string,
): Record<string, unknown> {
  const text = buildMatchNotificationText(source, matches, siteUrl)
  if (webhookUrl.includes('discord.com/api/webhooks')) {
    return { content: text }
  }
  if (webhookUrl.includes('hooks.slack.com')) {
    return { text }
  }
  return {
    event: 'exchange_match_found',
    text,
    source: {
      id: source.id,
      title: source.title,
      region: `${source.haveSido} ${source.haveSigungu} ${source.haveDong}`,
      haveType: source.haveType,
      havePriceManwon: source.havePriceManwon,
    },
    matches,
  }
}

export async function processAutoMatches(newListing: Listing): Promise<MatchCandidate[]> {
  const all = await listListings({ status: 'all' })
  const matches = findMatchesForListing(newListing, all, 5)
  if (matches.length === 0) return []

  const now = new Date().toISOString()
  const logEntry: MatchLogEntry = {
    id: randomUUID(),
    sourceListingId: newListing.id,
    sourceTitle: newListing.title,
    createdAt: now,
    matches,
  }

  try {
    const store = getListingsStore()
    const stamp = now.replace(/[:.]/g, '-')
    await store.setJSON(`${MATCH_PREFIX}${stamp}-${newListing.id}.json`, logEntry)
  } catch (err) {
    logEvent('warn', 'match_log_write_failed', {
      sourceId: newListing.id,
      error: err instanceof Error ? err.message : 'unknown',
    })
  }

  logEvent('info', 'auto_match_detected', {
    sourceId: newListing.id,
    matchCount: matches.length,
    topScore: matches[0]?.score,
  })

  return matches
}

export async function dispatchMatchNotifications(
  source: Listing,
  matches: MatchCandidate[],
  siteUrl?: string,
): Promise<void> {
  if (matches.length === 0) return

  const webhookUrl = getEnv('MATCH_WEBHOOK_URL')
  const telegramToken = getEnv('TELEGRAM_BOT_TOKEN')
  const telegramChatId = getEnv('TELEGRAM_CHAT_ID')

  if (webhookUrl) {
    try {
      const res = await fetch(webhookUrl, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(buildWebhookPayload(webhookUrl, source, matches, siteUrl)),
        signal: AbortSignal.timeout(5000),
      })
      logEvent(res.ok ? 'info' : 'warn', 'match_webhook_dispatched', {
        sourceId: source.id,
        status: res.status,
      })
    } catch (err) {
      logEvent('warn', 'match_webhook_failed', {
        sourceId: source.id,
        error: err instanceof Error ? err.message : 'unknown',
      })
    }
  }

  if (telegramToken && telegramChatId) {
    try {
      const text = buildMatchNotificationText(source, matches, siteUrl)
      const res = await fetch(`https://api.telegram.org/bot${telegramToken}/sendMessage`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          chat_id: telegramChatId,
          text,
          disable_web_page_preview: true,
        }),
        signal: AbortSignal.timeout(5000),
      })
      logEvent(res.ok ? 'info' : 'warn', 'match_telegram_dispatched', {
        sourceId: source.id,
        status: res.status,
      })
    } catch (err) {
      logEvent('warn', 'match_telegram_failed', {
        sourceId: source.id,
        error: err instanceof Error ? err.message : 'unknown',
      })
    }
  }
}

export async function listRecentMatchLogs(limit = 20): Promise<MatchLogEntry[]> {
  const store = getListingsStore()
  const { blobs } = await store.list({ prefix: MATCH_PREFIX })
  const sortedKeys = blobs
    .map((b) => b.key)
    .sort((a, b) => (b > a ? 1 : b < a ? -1 : 0))
    .slice(0, limit)

  const entries = await Promise.all(
    sortedKeys.map(async (key) => {
      try {
        return (await store.get(key, { type: 'json' })) as MatchLogEntry | null
      } catch {
        return null
      }
    }),
  )

  return entries.filter((entry): entry is MatchLogEntry => Boolean(entry && entry.id))
}
