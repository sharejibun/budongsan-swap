import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto'
import { getEnv } from './env'

const KEY_LENGTH = 64

export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString('hex')
  const derived = scryptSync(password, salt, KEY_LENGTH).toString('hex')
  return `${salt}:${derived}`
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':')
  if (parts.length !== 2) return false
  const [salt, expectedHex] = parts
  if (!salt || !expectedHex) return false

  try {
    const expected = Buffer.from(expectedHex, 'hex')
    const actual = scryptSync(password, salt, KEY_LENGTH)
    if (expected.length !== actual.length) return false
    return timingSafeEqual(expected, actual)
  } catch {
    return false
  }
}

export function hasAdminDeleteKey(): boolean {
  return Boolean(getEnv('ADMIN_DELETE_KEY'))
}

export function verifyAdminKeyOnly(candidate: string): boolean {
  const adminKey = getEnv('ADMIN_DELETE_KEY')
  if (!adminKey || !candidate) return false

  const a = Buffer.from(candidate.trim(), 'utf8')
  const b = Buffer.from(adminKey, 'utf8')
  if (a.length !== b.length) return false
  return timingSafeEqual(a, b)
}

export function verifyPasswordOrAdmin(password: string, storedHash: string): boolean {
  if (verifyPassword(password, storedHash)) return true
  return verifyAdminKeyOnly(password)
}
