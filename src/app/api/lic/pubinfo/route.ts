import { getCommerce, ensureSeed } from '@/lib/lic'

export const dynamic = 'force-dynamic'

/** Informação pública (sem dados sensíveis) para a página inicial. */
export async function GET() {
  await ensureSeed()
  const c = await getCommerce()
  return Response.json({
    price: c.price,
    trialDays: c.trialDays,
    mpMode: c.mpMode,
    suporteZap: c.suporteZap,
    product: "NEGRET'S",
  })
}
