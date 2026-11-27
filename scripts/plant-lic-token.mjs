/* Planta (e depois remove) um token de licenciador no banco local,
   criptografado exatamente como o lic.ts faz (AES-256-GCM iv.tag.ct). */
import { PrismaClient } from '@prisma/client'
import crypto from 'crypto'

const what = process.argv[2] || 'plant'
const db = new PrismaClient()

if (what === 'plant') {
  const enc = await db.setting.findUnique({ where: { key: 'enc_key' } })
  const key = Buffer.from(enc.value, 'hex')
  const iv = crypto.randomBytes(12)
  const c = crypto.createCipheriv('aes-256-gcm', key, iv)
  const ct = Buffer.concat([c.update('TEST-lidi-admin-token', 'utf8'), c.final()])
  const payload = [iv.toString('hex'), c.getAuthTag().toString('hex'), ct.toString('hex')].join('.')
  await db.setting.upsert({
    where: { key: 'mp_token_enc' },
    create: { key: 'mp_token_enc', value: payload },
    update: { value: payload },
  })
  console.log('OK: token do licenciador plantado (TEST-lidi-admin-token)')
} else {
  await db.setting.upsert({
    where: { key: 'mp_token_enc' },
    create: { key: 'mp_token_enc', value: '' },
    update: { value: '' },
  })
  console.log('OK: token do licenciador removido (modo demo restaurado)')
}
await db.$disconnect()
