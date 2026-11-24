import { getCommerce, ensureSeed, getSetting, S } from '@/lib/lic'

export const dynamic = 'force-dynamic'

/** Informação pública (sem dados sensíveis) para a página inicial. */
export async function GET() {
  await ensureSeed()
  const [c, pOn, pT, pM] = await Promise.all([
    getCommerce(),
    getSetting(S.PROMO_ON, '0'),
    getSetting(S.PROMO_TITULO, ''),
    getSetting(S.PROMO_MSG, ''),
  ])
  return Response.json({
    price: c.price,
    trialDays: c.trialDays,
    mpMode: c.mpMode,
    suporteZap: c.suporteZap,
    product: "NEGRET'S",
    promo: {
      on: pOn === '1',
      titulo: pT,
      msg: pM,
    },
  })
}
