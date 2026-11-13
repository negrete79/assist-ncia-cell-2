import crypto from 'crypto'
import bcrypt from 'bcryptjs'
import { cookies } from 'next/headers'
import { db } from '@/lib/db'
import { S, ensureSeed, getSetting, DEFAULT_ADMIN_PASS } from '@/lib/lic'

/* ==================== Sessão do painel administrativo ==================== */

const COOKIE = 'negrets_admin'
const TTL_MS = 12 * 3600 * 1000

function hmac(payload: string, secret: string): string {
  return crypto.createHmac('sha256', secret).update(payload).digest('base64url')
}

export function makeToken(secret: string): string {
  const p = Buffer.from(
    JSON.stringify({ exp: Date.now() + TTL_MS, r: crypto.randomBytes(8).toString('hex') }),
  ).toString('base64url')
  return `${p}.${hmac(p, secret)}`
}

export function verifyToken(tok: string, secret: string): boolean {
  const dot = tok.lastIndexOf('.')
  if (dot < 1) return false
  const p = tok.slice(0, dot)
  const s = tok.slice(dot + 1)
  if (!p || !s) return false
  const a = Buffer.from(hmac(p, secret))
  const b = Buffer.from(s)
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return false
  try {
    const j = JSON.parse(Buffer.from(p, 'base64url').toString('utf8')) as { exp: number }
    return typeof j.exp === 'number' && j.exp > Date.now()
  } catch {
    return false
  }
}

export async function adminSessionOk(): Promise<boolean> {
  await ensureSeed()
  const store = await cookies()
  const tok = store.get(COOKIE)?.value
  if (!tok) return false
  const secret = await getSetting(S.ADMIN_SECRET)
  return verifyToken(tok, secret)
}

/** Retorna Response 401 se a sessão não for válida; null se ok. */
export async function guard(): Promise<Response | null> {
  const ok = await adminSessionOk()
  if (ok) return null
  return Response.json({ error: 'Não autorizado — faça login no painel.' }, { status: 401 })
}

export async function verifyAdminPass(password: string): Promise<boolean> {
  const hash = await getSetting(S.ADMIN_HASH)
  return bcrypt.compareSync(password || '', hash)
}

export async function loginAdmin(password: string): Promise<{ ok: boolean; mustChange?: boolean }> {
  await ensureSeed()
  const ok = await verifyAdminPass(password)
  if (!ok) return { ok: false }
  const secret = await getSetting(S.ADMIN_SECRET)
  const store = await cookies()
  store.set(COOKIE, makeToken(secret), {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: TTL_MS / 1000,
  })
  return { ok: true, mustChange: password === DEFAULT_ADMIN_PASS }
}

export async function logoutAdmin(): Promise<void> {
  const store = await cookies()
  store.delete(COOKIE)
}
