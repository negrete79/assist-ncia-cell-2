/* ==================== Mercado Pago — API Pix (v1) ==================== */

const MP_API = 'https://api.mercadopago.com'

export type MpPixResult = { id: number | null; status: string | null; copiaCola: string; qrBase64: string }

export async function mpCreatePix(opts: {
  token: string
  amount: number
  description: string
  externalReference: string
  payerEmail: string
  firstName?: string
}): Promise<MpPixResult> {
  const r = await fetch(`${MP_API}/v1/payments`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${opts.token}`,
      'Content-Type': 'application/json',
      'X-Idempotency-Key': opts.externalReference,
    },
    body: JSON.stringify({
      transaction_amount: opts.amount,
      description: opts.description,
      payment_method_id: 'pix',
      external_reference: opts.externalReference,
      payer: { email: opts.payerEmail, first_name: (opts.firstName || 'Cliente').slice(0, 60) },
    }),
  })
  const j = await r.json().catch(() => ({}) as Record<string, unknown>)
  if (!r.ok) {
    const msg = (j as { message?: string; error?: string }).message || (j as { error?: string }).error || `Mercado Pago retornou ${r.status}`
    throw new Error(msg)
  }
  const td = (
    (j as { point_of_interaction?: { transaction_data?: { qr_code?: string; qr_code_base64?: string } } })
      .point_of_interaction?.transaction_data
  ) || {}
  return {
    id: (j as { id?: number }).id ?? null,
    status: (j as { status?: string }).status ?? null,
    copiaCola: td.qr_code || '',
    qrBase64: td.qr_code_base64 || '',
  }
}

export async function mpGetPayment(token: string, id: string): Promise<{ status?: string; external_reference?: string } | null> {
  try {
    const r = await fetch(`${MP_API}/v1/payments/${encodeURIComponent(id)}`, {
      headers: { Authorization: `Bearer ${token}` },
    })
    if (!r.ok) return null
    return (await r.json()) as { status?: string; external_reference?: string }
  } catch {
    return null
  }
}

/** Valida o token consultando o perfil da conta. */
export async function mpTestToken(token: string): Promise<{ ok: boolean; nickname?: string; error?: string }> {
  try {
    const r = await fetch(`${MP_API}/users/me`, { headers: { Authorization: `Bearer ${token}` } })
    if (!r.ok) return { ok: false, error: `Token recusado (HTTP ${r.status})` }
    const j = (await r.json()) as { nickname?: string }
    return { ok: true, nickname: j.nickname }
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : 'Falha de conexão' }
  }
}
