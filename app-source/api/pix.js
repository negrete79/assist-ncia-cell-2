export default async function handler(req, res){
  // Pega o token que vem do app (do cliente) OU do Vercel
  const token = req.body?.token || req.query.token || process.env.MP_TOKEN;
  if(!token) return res.status(400).json({error:'Sem token'});

  // VERIFICAR SE PAGOU (GET)
  if(req.method === 'GET'){
    const id = req.query.id;
    const r = await fetch('https://api.mercadopago.com/v1/payments/' + id, {
      headers:{ Authorization: 'Bearer ' + token }
    });
    const d = await r.json();
    return res.json({ status: d.status });
  }

  // CRIAR PIX (POST)
  if(req.method === 'POST'){
    const { valor, descricao } = req.body;
    const r = await fetch('https://api.mercadopago.com/v1/payments', {
      method:'POST',
      headers:{
        Authorization: 'Bearer ' + token,
        'Content-Type':'application/json',
        'X-Idempotency-Key': Date.now().toString()
      },
      body: JSON.stringify({
        transaction_amount: Number(valor),
        description: descricao || "NEGRET'S - Venda",
        payment_method_id: 'pix',
        payer: { email: 'venda@negrets.com' }
      })
    });
    const d = await r.json();
    if(d.point_of_interaction){
      return res.json({
        id: d.id,
        qr_code: d.point_of_interaction.transaction_data.qr_code,
        qr_code_base64: d.point_of_interaction.transaction_data.qr_code_base64
      });
    }
    return res.status(400).json(d);
  }
}
