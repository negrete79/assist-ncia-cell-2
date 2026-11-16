import { NextRequest, NextResponse } from 'next/server';

export async function POST(req: NextRequest) {
  try {
    const { valor, descricao, email } = await req.json();
    const token = process.env.MP_ACCESS_TOKEN || process.env.MP_TOKEN;
    if (!token) return NextResponse.json({ error: 'MP_ACCESS_TOKEN não configurado' }, { status: 500 });

    const res = await fetch('https://api.mercadopago.com/v1/payments', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json',
        'X-Idempotency-Key': `${Date.now()}-${Math.random()}`,
      },
      body: JSON.stringify({
        transaction_amount: Number(valor),
        description: descricao || 'Pagamento OS',
        payment_method_id: 'pix',
        payer: { email: email || 'cliente@email.com' },
      }),
    });
    const data = await res.json();
    if (!res.ok) return NextResponse.json({ error: data.message || 'Erro Mercado Pago', detail: data }, { status: res.status });

    const tx = data.point_of_interaction?.transaction_data;
    return NextResponse.json({
      id: data.id,
      status: data.status,
      qr_code: tx?.qr_code,
      qr_code_base64: tx?.qr_code_base64,
      pixCode: tx?.qr_code,
    });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}

// ESSA PARTE QUE FALTAVA - A TELA FICA PERGUNTANDO AQUI
export async function GET(req: NextRequest) {
  try {
    const id = req.nextUrl.searchParams.get('id');
    const token = process.env.MP_ACCESS_TOKEN || process.env.MP_TOKEN;
    if (!id) return NextResponse.json({ error: 'id não informado' }, { status: 400 });

    const res = await fetch(`https://api.mercadopago.com/v1/payments/${id}`, {
      headers: { 'Authorization': `Bearer ${token}` },
    });
    const data = await res.json();
    return NextResponse.json({ id: data.id, status: data.status, detail: data.status_detail });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}
