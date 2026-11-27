/* Prepara o cenário E2E da licença compartilhada: dono licenciado + chave de teste */
const { PrismaClient } = require('@prisma/client')
const db = new PrismaClient()
async function main() {
  const dono = await db.store.findUnique({ where: { deviceId: 'dev-balcao-000001' } })
  if (!dono) throw new Error('loja dono não existe — faça o sync primeiro')
  const until = new Date(Date.now() + 365 * 86400000)
  await db.store.update({ where: { id: dono.id }, data: { status: 'active', licensedUntil: until, planNote: 'Manual — 1 ano' } })
  await db.licenseKey.upsert({
    where: { key: 'NEG-TEST-AAAA-BBBB' },
    update: { days: 30, usedByStoreId: null, usedAt: null },
    create: { key: 'NEG-TEST-AAAA-BBBB', days: 30 },
  })
  console.log('dono licenciado até', until.toISOString(), '| chave NEG-TEST-AAAA-BBBB pronta (30 dias)')
}
main().finally(() => db.$disconnect())
