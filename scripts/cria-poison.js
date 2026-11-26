/* Cria (ou recria) a loja "venenosa" para o teste no navegador e imprime
   os dados que o teste injeta no localStorage. Uso: node scripts/cria-poison.js [limpar] */
const { PrismaClient } = require('@prisma/client')
const p = new PrismaClient()
const DID = 'pocelularteste9999'

;(async () => {
  if (process.argv[2] === 'limpar') {
    await p.licenseKey.deleteMany({ where: { note: 'teste poisson navegador' } })
    await p.store.deleteMany({ where: { deviceId: DID } })
    console.log('poison limpa')
    await p.$disconnect()
    return
  }
  const usedAt = new Date(Date.now() - 3 * 86400000)
  const key = await p.licenseKey.create({
    data: { key: 'NEG-POIS-NAVEG-' + String(Date.now()).slice(-4), days: 30, note: 'teste poisson navegador' },
  })
  const store = await p.store.create({
    data: {
      deviceId: DID,
      name: 'CELULAR TESTE POISON',
      status: 'active',
      trialStart: new Date(Date.now() - 40 * 86400000),
      trialEnd: new Date(Date.now() - 10 * 86400000),
      licensedUntil: null,
      planNote: 'Chave — 30 dias',
      licenseKey: 'NEG-POIS-STORE-' + String(Date.now()).slice(-4),
    },
  })
  await p.licenseKey.update({ where: { id: key.id }, data: { usedByStoreId: store.id, usedAt } })
  console.log(JSON.stringify({
    did: DID,
    usedAt: usedAt.toISOString(),
    vencEsperado: new Date(usedAt.getTime() + 30 * 86400000).toISOString(),
    storeId: store.id,
  }))
  await p.$disconnect()
})().catch(e => { console.error('ERRO:', e.message); process.exit(1) })
