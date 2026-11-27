import { db } from '@/lib/db'
import { guard } from '@/lib/admin-auth'
import { storeStateHealed } from '@/lib/lic'

export const dynamic = 'force-dynamic'

function csvCell(v: unknown): string {
  const s = v == null ? '' : String(v)
  return '"' + s.replace(/"/g, '""') + '"'
}

function csv(rows: (string | number | null)[][]): string {
  return '\uFEFF' + rows.map((r) => r.map(csvCell).join(';')).join('\r\n')
}

const dtBR = (iso: Date | string | null) => {
  if (!iso) return ''
  const d = typeof iso === 'string' ? new Date(iso) : iso
  return d.toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' })
}

/** Exportação CSV (Excel pt-BR) — lojas ou pagamentos. */
export async function GET(req: Request) {
  const g = await guard()
  if (g) return g

  const type = new URL(req.url).searchParams.get('type') || 'stores'
  const stamp = new Date().toISOString().slice(0, 10)

  if (type === 'payments') {
    const payments = await db.payment.findMany({ include: { store: true }, orderBy: { createdAt: 'desc' } })
    const rows: (string | number | null)[][] = [
      ['Data', 'Loja', 'WhatsApp', 'Valor (R$)', 'Status', 'Origem', 'Plano', 'ID MP', 'Aprovado em'],
      ...payments.map((p) => [
        dtBR(p.createdAt),
        p.store?.name || '',
        p.store?.whatsapp || '',
        p.amount.toFixed(2).replace('.', ','),
        p.status,
        p.origin,
        p.planLabel || '',
        p.mpPaymentId || '',
        dtBR(p.approvedAt),
      ]),
    ]
    return new Response(csv(rows), {
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="negrets-pagamentos-${stamp}.csv"`,
      },
    })
  }

  const stores = await db.store.findMany({ orderBy: { createdAt: 'desc' } })
  const rows: (string | number | null)[][] = [
    ['Loja', 'WhatsApp', 'CNPJ', 'Situação', 'Dias restantes', 'Vence em', 'Chave de licença', 'Plano/obs', 'Último acesso', 'Criada em', 'Device ID'],
    ...(await Promise.all(stores.map(async (s) => {
      const st = await storeStateHealed(s)
      const situacao =
        st.mode === 'licensed' ? 'ATIVA' : st.mode === 'trial' ? 'TRIAL' : st.reason === 'blocked' ? 'BLOQUEADA' : 'VENCIDA'
      return [
        s.name || '',
        s.whatsapp || '',
        s.cnpj || '',
        situacao,
        st.daysLeft ?? '',
        st.untilIso ? dtBR(st.untilIso) : '—',
        s.licenseKey || '',
        s.planNote || '',
        dtBR(s.lastSeen),
        dtBR(s.createdAt),
        s.deviceId,
      ]
    }))),
  ]
  return new Response(csv(rows), {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="negrets-lojas-${stamp}.csv"`,
    },
  })
}
