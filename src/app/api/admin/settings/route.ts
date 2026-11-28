import { guard, verifyAdminPass } from '@/lib/admin-auth'
import {
  S,
  DAY,
  getSetting,
  setSetting,
  ensureSeed,
  encryptSecret,
  getMp,
  getCommerce,
  getBanners,
  setBanners,
} from '@/lib/lic'
import { db } from '@/lib/db'
import { mpTestToken } from '@/lib/mp'

export const dynamic = 'force-dynamic'

/** Configurações do sistema comercial. */
export async function GET(req: Request) {
  const g = await guard()
  if (g) return g
  await ensureSeed()

  const [commerce, enc, banners] = await Promise.all([getCommerce(), getSetting(S.MP_TOKEN), getBanners()])
  const mp = await getMp()
  const origin = new URL(req.url).origin
  const first = banners.find((b) => b.on && (b.titulo || b.img))

  return Response.json({
    price: commerce.price,
    trialDays: commerce.trialDays,
    suporteZap: commerce.suporteZap,
    mpMode: mp.mode,
    tokenSet: !!enc,
    tokenMasked: enc
      ? (mp.token as string).slice(0, 7) + '••••••••' + (mp.token as string).slice(-4)
      : null,
    webhookUrl: `${origin}/api/webhooks/mercadopago`,
    promo: { on: !!first, titulo: first ? first.titulo : '', msg: first ? first.msg : '' },
    banners,
  })
}

export async function PATCH(req: Request) {
  const g = await guard()
  if (g) return g
  await ensureSeed()

  const body = (await req.json().catch(() => ({}))) as {
    price?: number
    trialDays?: number
    suporteZap?: string
    mpToken?: string | null
    currentPass?: string
    nextPass?: string
    promoOn?: boolean
    promoTitulo?: string
    promoMsg?: string
    banners?: { id?: string; titulo?: string; msg?: string; img?: string; link?: string; on?: boolean }[]
  }

  let trialAjustadas = 0
  if (body.banners !== undefined) {
    if (!Array.isArray(body.banners)) {
      return Response.json({ error: 'Lista de banners inválida.' }, { status: 400 })
    }
    if (body.banners.length > 12) {
      return Response.json({ error: 'Máximo de 12 banners.' }, { status: 400 })
    }
    const clean = body.banners.map((b, i) => ({
      id: String(b.id || 'b' + Date.now().toString(36) + i).slice(0, 24),
      titulo: String(b.titulo || '').trim().slice(0, 60),
      msg: String(b.msg || '').trim().slice(0, 220),
      img:
        typeof b.img === 'string' && b.img.startsWith('data:image/')
          ? b.img.slice(0, 2_600_000)
          : '',
      link: String(b.link || '').trim().slice(0, 300),
      on: !!b.on,
    }))
    await setBanners(clean)
  }

  if (body.promoOn !== undefined) {
    await setSetting(S.PROMO_ON, body.promoOn ? '1' : '0')
  }

  if (body.promoTitulo !== undefined) {
    await setSetting(S.PROMO_TITULO, String(body.promoTitulo).trim().slice(0, 60))
  }

  if (body.promoMsg !== undefined) {
    await setSetting(S.PROMO_MSG, String(body.promoMsg).trim().slice(0, 220))
  }

  if (body.price !== undefined) {
    const p = Math.round((parseFloat(String(body.price)) || 0) * 100) / 100
    if (p < 1 || p > 100000) return Response.json({ error: 'Preço inválido (mín. R$ 1,00).' }, { status: 400 })
    await setSetting(S.PRICE_MONTH, p.toFixed(2))
  }

  if (body.trialDays !== undefined) {
    const d = parseInt(String(body.trialDays), 10) || 0
    if (d < 1 || d > 365) return Response.json({ error: 'Dias de trial inválido (1–365).' }, { status: 400 })
    await setSetting(S.TRIAL_DAYS, String(d))
    /* v1.9.9.14: mudar o trial no painel passa a valer AGORA para as lojas
       em teste — vencimento = início do trial + novos dias. Lojas ativas e
       bloqueadas não são tocadas; novas instalações já nasceriam com o
       valor novo. */
    const emTrial = await db.store.findMany({ where: { status: { notIn: ['active', 'blocked'] } } })
    for (const st of emTrial) {
      const end = new Date(st.trialStart.getTime() + d * DAY)
      if (st.trialEnd.getTime() !== end.getTime()) {
        await db.store.update({ where: { id: st.id }, data: { trialEnd: end } })
        trialAjustadas++
      }
    }
  }

  if (body.suporteZap !== undefined) {
    const zap = String(body.suporteZap).replace(/\D/g, '')
    if (zap.length < 10 || zap.length > 15) {
      return Response.json({ error: 'WhatsApp de suporte inválido (com DDD e país, só números).' }, { status: 400 })
    }
    await setSetting(S.SUPPORT_ZAP, zap)
  }

  if (body.mpToken !== undefined) {
    if (body.mpToken === null || body.mpToken === '') {
      await setSetting(S.MP_TOKEN, '')
    } else {
      const tok = body.mpToken.trim()
      if (!/^APP_USR-|^TEST-/.test(tok)) {
        return Response.json(
          { error: 'Token do Mercado Pago deve começar com APP_USR- (produção) ou TEST- (teste).' },
          { status: 400 },
        )
      }
      const test = await mpTestToken(tok)
      if (!test.ok) {
        return Response.json({ error: `Token rejeitado pelo Mercado Pago: ${test.error}` }, { status: 400 })
      }
      await setSetting(S.MP_TOKEN, await encryptSecret(tok))
    }
  }

  if (body.nextPass !== undefined) {
    const cur = body.currentPass || ''
    const next = body.nextPass || ''
    const ok = await verifyAdminPass(cur)
    if (!ok) return Response.json({ error: 'Senha atual incorreta.' }, { status: 403 })
    if (next.length < 6) return Response.json({ error: 'Nova senha muito curta (mín. 6 caracteres).' }, { status: 400 })
    const bcrypt = await import('bcryptjs')
    await setSetting(S.ADMIN_HASH, bcrypt.hashSync(next, 10))
  }

  const mp = await getMp()
  return Response.json({ ok: true, mpMode: mp.mode, trialAjustadas })
}
