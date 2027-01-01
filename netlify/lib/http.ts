import type { FieldErrors } from '../../shared/validation'

export function jsonResponse(
  body: unknown,
  status = 200,
  extraHeaders: Record<string, string> = {},
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff',
      ...extraHeaders,
    },
  })
}

export function errorResponse(status: number, message: string, fields?: FieldErrors): Response {
  return jsonResponse(fields && Object.keys(fields).length > 0 ? { error: message, fields } : { error: message }, status)
}

export function logEvent(
  level: 'info' | 'warn' | 'error',
  event: string,
  meta: Record<string, string | number | boolean | undefined> = {},
): void {
  const payload = JSON.stringify({
    ts: new Date().toISOString(),
    level,
    event,
    ...meta,
  })
  if (level === 'error') {
    console.error(payload)
  } else if (level === 'warn') {
    console.warn(payload)
  } else {
    console.log(payload)
  }
}
