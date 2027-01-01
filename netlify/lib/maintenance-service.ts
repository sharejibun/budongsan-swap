import type { MaintenanceReport, StoredListing } from '../../shared/types'
import { getImagesStore, getListingsStore } from './blobs'
import { getArchiveAfterDays, getEnv } from './env'
import { logEvent } from './http'

const LISTING_PREFIX = 'listings/'
const IMAGE_PREFIX = 'images/'
const CLAIM_PREFIX = 'claims/'
const LAST_MAINTENANCE_KEY = 'system/last-maintenance.json'

export async function getLastMaintenanceReport(): Promise<MaintenanceReport | null> {
  try {
    const report = (await getListingsStore().get(LAST_MAINTENANCE_KEY, {
      type: 'json',
    })) as MaintenanceReport | null
    return report && typeof report.runAt === 'string' ? report : null
  } catch {
    return null
  }
}

export async function countImageInventory(): Promise<{ images: number; orphanImages: number }> {
  const imagesStore = getImagesStore()
  const [imagesRes, claimsRes] = await Promise.all([
    imagesStore.list({ prefix: IMAGE_PREFIX }),
    imagesStore.list({ prefix: CLAIM_PREFIX }),
  ])
  const claimedIds = new Set(claimsRes.blobs.map((b) => b.key.slice(CLAIM_PREFIX.length)))
  let orphanImages = 0
  for (const img of imagesRes.blobs) {
    const id = img.key.slice(IMAGE_PREFIX.length)
    if (!claimedIds.has(id)) orphanImages += 1
  }
  return { images: imagesRes.blobs.length, orphanImages }
}

export async function runMaintenance(options?: {
  archiveDays?: number
  orphanHours?: number
  dryRun?: boolean
}): Promise<MaintenanceReport> {
  const archiveDays = options?.archiveDays ?? getArchiveAfterDays()
  const orphanHours = options?.orphanHours ?? 24
  const dryRun = Boolean(options?.dryRun)

  const nowMs = Date.now()
  const nowIso = new Date(nowMs).toISOString()
  const archiveCutoffMs = nowMs - archiveDays * 86_400_000
  const orphanCutoffMs = nowMs - orphanHours * 3_600_000

  const listingsStore = getListingsStore()
  const imagesStore = getImagesStore()

  const { blobs: listingBlobs } = await listingsStore.list({ prefix: LISTING_PREFIX })
  const archivedIds: string[] = []

  for (const blob of listingBlobs) {
    try {
      const entry = await listingsStore.getWithMetadata(blob.key, { type: 'json' })
      if (!entry || !entry.data) continue
      const stored = entry.data as StoredListing
      if (stored.status !== 'active') continue

      const refIso = stored.lastRefreshedAt ?? stored.updatedAt ?? stored.createdAt
      const refMs = Date.parse(refIso)
      if (!Number.isFinite(refMs) || refMs > archiveCutoffMs) continue

      archivedIds.push(stored.id)
      if (!dryRun) {
        const updated: StoredListing = {
          ...stored,
          status: 'expired',
          expiredAt: nowIso,
          updatedAt: nowIso,
        }
        await listingsStore.setJSON(blob.key, updated, { onlyIfMatch: entry.etag })
      }
    } catch (err) {
      logEvent('warn', 'maintenance_listing_error', {
        key: blob.key,
        error: err instanceof Error ? err.message : 'unknown',
      })
    }
  }

  const [imagesRes, claimsRes] = await Promise.all([
    imagesStore.list({ prefix: IMAGE_PREFIX }),
    imagesStore.list({ prefix: CLAIM_PREFIX }),
  ])
  const claimedIds = new Set(claimsRes.blobs.map((b) => b.key.slice(CLAIM_PREFIX.length)))

  let orphanImagesFound = 0
  let deletedOrphanImages = 0

  for (const imgBlob of imagesRes.blobs) {
    const imageId = imgBlob.key.slice(IMAGE_PREFIX.length)
    if (claimedIds.has(imageId)) continue

    try {
      const meta = await imagesStore.getMetadata(imgBlob.key)
      const createdAt = typeof meta?.metadata?.createdAt === 'string' ? Date.parse(meta.metadata.createdAt) : 0
      if (createdAt > orphanCutoffMs) continue

      orphanImagesFound += 1
      if (!dryRun) {
        await imagesStore.delete(imgBlob.key)
        deletedOrphanImages += 1
      }
    } catch (err) {
      logEvent('warn', 'maintenance_image_error', {
        key: imgBlob.key,
        error: err instanceof Error ? err.message : 'unknown',
      })
    }
  }

  const report: MaintenanceReport = {
    runAt: nowIso,
    dryRun,
    archiveDays,
    orphanHours,
    scannedListings: listingBlobs.length,
    archivedCount: archivedIds.length,
    archivedIds,
    scannedImages: imagesRes.blobs.length,
    orphanImagesFound,
    deletedOrphanImages,
  }

  if (!dryRun) {
    await listingsStore.setJSON(LAST_MAINTENANCE_KEY, report)

    const webhookUrl = getEnv('MATCH_WEBHOOK_URL')
    if (webhookUrl && (report.archivedCount > 0 || report.deletedOrphanImages > 0)) {
      const text = `[부동산 교환 자동정리] 만료 처리 ${report.archivedCount}건 · 고아 사진 정리 ${report.deletedOrphanImages}건`
      const body = webhookUrl.includes('discord.com/api/webhooks') ? { content: text } : { text }
      await fetch(webhookUrl, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(4000),
      }).catch(() => undefined)
    }
  }

  logEvent('info', 'maintenance_completed', {
    dryRun,
    scannedListings: report.scannedListings,
    archivedCount: report.archivedCount,
    orphanImagesFound: report.orphanImagesFound,
    deletedOrphanImages: report.deletedOrphanImages,
  })

  return report
}
