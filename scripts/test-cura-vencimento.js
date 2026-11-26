/* Teste da cura do vencimento (v1.9.9.4):
   1. cria loja "venenosa" (ativa, SEM licensedUntil, nota "Chave — 30 dias")
   2. cria chave usada por ela há 3 dias com days=30
   3. chama POST /api/lic/sync → o estado deve vir com untilIso = usedAt+30d
   4. confere que a loja foi curada no banco
   5. apaga as linhas de teste */
const { PrismaClient } = require('@prisma/client')
const p = new PrismaClient()

;(async () => {
  const did = 'testecura' + String(Date.now()).slice(-8)
  const usedAt = new Date(Date.now() - 3 * 86400000)
  const untilEsperado = new Date(usedAt.getTime() + 30 * 86400000)

  const key = await p.licenseKey.create({
    data: { key: 'NEG-TEST-CURA-' + String(Date.now()).slice(-4), days: 30, note: 'teste cura v1.9.9.4' },
  })
  const store = await p.store.create({
    data: {
      deviceId: did,
      name: "LOJA TESTE CURA VENCIMENTO",
      whatsapp: null,
      status: 'active',
      trialStart: new Date(Date.now() - 40 * 86400000),
      trialEnd: new Date(Date.now() - 10 * 86400000),
      licensedUntil: null, // ← o veneno
      planNote: 'Chave — 30 dias',
      licenseKey: 'NEG-CURA-STORE-' + String(Date.now()).slice(-4),
    },
  })
  await p.licenseKey.update({
    where: { id: key.id },
    data: { usedByStoreId: store.id, usedAt },
  })
  console.log('POISON criada:', store.id, 'did:', did, 'usedAt:', usedAt.toISOString())

  const res = await fetch('http://localhost:3000/api/lic/sync', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ did, name: "LOJA TESTE CURA VENCIMENTO" }),
  })
  const j = await res.json()
  const st = j.state || {}
  console.log('SYNC →', JSON.stringify({
    mode: st.mode,
    untilIso: st.untilIso,
    daysLeft: st.daysLeft,
    planNote: st.planNote,
  }))
  const okData = st.untilIso === untilEsperado.toISOString()
  console.log('DATA EXATA COMO usedAt+30d?', okData, '| esperado:', untilEsperado.toISOString())

  const healed = await p.store.findUnique({ where: { id: store.id } })
  console.log('BANCO CURADO?', healed.licensedUntil ? healed.licensedUntil.toISOString() : 'AINDA NULL')

  // limpeza
  await p.licenseKey.delete({ where: { id: key.id } })
  await p.store.delete({ where: { id: store.id } })
  console.log('linhas de teste apagadas')
  await p.$disconnect()
})().catch(e => { console.error('ERRO:', e.message); process.exit(1) })
