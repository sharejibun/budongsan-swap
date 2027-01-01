import type { Config } from '@netlify/functions'
import { logEvent } from '../lib/http'
import { runMaintenance } from '../lib/maintenance-service'

// Runs daily at 03:00 KST (18:00 UTC)
export const config: Config = {
  schedule: '0 18 * * *',
}

export default async (req: Request): Promise<void> => {
  const payload = (await req.json().catch(() => ({}))) as { next_run?: string }
  logEvent('info', 'scheduled_maintenance_started', { nextRun: payload.next_run })
  await runMaintenance({ dryRun: false })
}
