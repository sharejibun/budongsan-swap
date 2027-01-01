export function getEnv(key: string): string | undefined {
  const netlifyGlobal = (globalThis as { Netlify?: { env?: { get(k: string): string | undefined } } }).Netlify
  const fromNetlify = netlifyGlobal?.env?.get(key)
  const raw = fromNetlify ?? process.env[key]
  if (typeof raw !== 'string') return undefined
  const trimmed = raw.trim()
  return trimmed.length > 0 ? trimmed : undefined
}

export function getArchiveAfterDays(): number {
  const raw = getEnv('ARCHIVE_AFTER_DAYS')
  if (!raw) return 30
  const parsed = Number(raw)
  if (!Number.isFinite(parsed)) return 30
  return Math.min(365, Math.max(1, Math.round(parsed)))
}
