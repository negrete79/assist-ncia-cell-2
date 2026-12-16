import { getCommerce, ensureSeed, getBanners, ensureVapid } from '@/lib/lic'

export const dynamic = 'force-dynamic'

/** Informação pública (sem dados sensíveis) para a página inicial. */
export async function GET() {
  await ensureSeed()
  const [c, banners, vapid] = await Promise.all([getCommerce(), getBanners(), ensureVapid()])
  const first = banners.find((b) => b.on && (b.titulo || b.img))
  return Response.json({
    price: c.price,
    trialDays: c.trialDays,
    mpMode: c.mpMode,
    suporteZap: c.suporteZap,
    product: "NEGRET'S",
    /* formato antigo (compat): 1º banner ativo */
    promo: { on: !!first, titulo: first ? first.titulo : '', msg: first ? first.msg : '' },
    /* formato novo: lista completa, com imagens e link */
    banners,
    /* chave pública VAPID pro navegador se inscrever nas notificações */
    vapidPub: vapid.pub,
  })
}
