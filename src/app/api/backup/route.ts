import { createHash } from 'node:crypto'
import { db } from '@/lib/db'

export const dynamic = 'force-dynamic'

const MAX_BYTES = 6 * 1024 * 1024 // 6 MB — cobre o banco inteiro do aparelho com fotos

const sha = (s: string) => createHash('sha256').update(s).digest('hex')

/** Backup na nuvem (v1.9.6): a loja salva e restaura o próprio banco com código + PIN. */
export async function POST(req: Request) {
  try {
    const body = (await req.json().catch(() => ({}))) as {
      act?: string
      cod?: string
      pin?: string
      data?: string
    }
    const cod = (body.cod || '').trim().toUpperCase()
    const pin = (body.pin || '').trim()
    if (!/^[A-Z0-9._-]{4,24}$/.test(cod)) {
      return Response.json(
        { error: 'Código da loja inválido — use de 4 a 24 letras, números, ponto, hífen ou underline.' },
        { status: 400 },
      )
    }
    if (!/^[0-9]{4,8}$/.test(pin)) {
      return Response.json({ error: 'O PIN do backup precisa ter de 4 a 8 dígitos.' }, { status: 400 })
    }

    if (body.act === 'save') {
      const data = typeof body.data === 'string' ? body.data : ''
      if (!data || data.length > MAX_BYTES) {
        return Response.json(
          { error: 'Backup vazio ou grande demais (máx. 6 MB). Fale com o suporte.' },
          { status: 400 },
        )
      }
      try {
        JSON.parse(data)
      } catch {
        return Response.json({ error: 'Backup inválido (JSON quebrado).' }, { status: 400 })
      }
      const row = await db.backupLoja.upsert({
        where: { cod },
        update: { pinHash: sha(pin), data, tam: data.length, ts: new Date() },
        create: { cod, pinHash: sha(pin), data, tam: data.length, ts: new Date() },
      })
      return Response.json({ ok: true, ts: row.ts, tam: row.tam })
    }

    if (body.act === 'load') {
      const row = await db.backupLoja.findUnique({ where: { cod } })
      if (!row || row.pinHash !== sha(pin)) {
        return Response.json({ error: 'Código ou PIN não conferem com nenhum backup.' }, { status: 403 })
      }
      return Response.json({ ok: true, ts: row.ts, tam: row.tam, data: row.data })
    }

    if (body.act === 'check') {
      const row = await db.backupLoja.findUnique({ where: { cod } })
      if (!row || row.pinHash !== sha(pin)) {
        return Response.json({ error: 'Código ou PIN não conferem com nenhum backup.' }, { status: 403 })
      }
      return Response.json({ ok: true, ts: row.ts, tam: row.tam })
    }

    return Response.json({ error: 'Ação inválida.' }, { status: 400 })
  } catch {
    return Response.json(
      { error: 'Servidor de backup indisponível — confira se o banco (DATABASE_URL) está configurado na Vercel (LEIA-ME, capítulo 10).' },
      { status: 500 },
    )
  }
}
