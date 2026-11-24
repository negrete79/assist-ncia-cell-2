/* Teste e2e: vence o trial de um deviceId (trialEnd para ontem). */
import { PrismaClient } from '@prisma/client'
const db = new PrismaClient()
const deviceId = process.argv[2]
if (!deviceId) throw new Error('uso: node scripts/expire-trial.mjs <deviceId>')
const st = await db.store.findUnique({ where: { deviceId } })
if (!st) { console.log('loja não encontrada para', deviceId); process.exit(1) }
const up = await db.store.update({
  where: { id: st.id },
  data: { trialEnd: new Date(Date.now() - 86400000), status: 'trial' },
})
console.log('trial vencido:', up.deviceId, 'trialEnd=', up.trialEnd.toISOString())
await db.$disconnect()
