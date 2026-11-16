import { adminSessionOk, loginAdmin, logoutAdmin } from '@/lib/admin-auth'

export const dynamic = 'force-dynamic'

/** Confere se a sessão atual é válida. */
export async function GET() {
  return Response.json({ ok: await adminSessionOk() })
}

export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as { password?: string }
  const r = await loginAdmin(body.password || '')
  if (!r.ok) return Response.json({ error: 'Senha incorreta.' }, { status: 401 })
  return Response.json({ ok: true, mustChange: !!r.mustChange })
}

export async function DELETE() {
  await logoutAdmin()
  return Response.json({ ok: true })
}
