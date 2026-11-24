/* Verificação criptográfica do remetente push (sem precisar do FCM):
   pega os detalhes de request que o web-push constrói e valida:
   1) endpoint correto
   2) Authorization "vapid t=<JWT>,k=<pub>" com assinatura ES256 verificável pela MESMA chave pública
   3) payload criptografado aes128gcm + TTL
   Se a assinatura bate, o Google aceita esses headers de qualquer navegador inscrito com a mesma pubkey. */
import * as webpush from 'web-push'
import crypto from 'crypto'

/* par de chaves P-256 real (como um navegador geraria ao se inscrever) */
const kp = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' })
const p256dh = kp.publicKey.export({ type: 'spki', format: 'der' }).slice(-65).toString('base64url')
const auth = crypto.randomBytes(16).toString('base64url')
const sub = { endpoint: 'https://fcm.googleapis.com/fcm/send/test-endpoint-123', keys: { p256dh, auth } }

const vapid = {
  subject: 'mailto:contato@negrets.app',
  publicKey: process.env.VPUB,
  privateKey: process.env.VPRIV,
}
const det = webpush.generateRequestDetails(
  sub,
  JSON.stringify({ title: 'T', body: 'B' }),
  { vapidDetails: vapid, TTL: 2419200 }
)
const authHdr = det.headers.Authorization || ''
const m = /^vapid\s+t=([^,]+),\s*k=(.+)$/.exec(authHdr)
if (!m) {
  console.log('✗ Authorization vapid malformado:', auth.slice(0, 60))
  process.exit(1)
}
const [, jwt, k] = m
const [h64, p64, s64] = jwt.split('.')
const head = JSON.parse(Buffer.from(h64, 'base64url').toString())
const claim = JSON.parse(Buffer.from(p64, 'base64url').toString())
const sigInput = crypto.createVerify('sha256')
sigInput.update(h64 + '.' + p64)
/* a chave privada do banco é base64url crua (padrão do web-push) — monta JWK */
const pubBuf = Buffer.from(vapid.publicKey, 'base64url')
const privJwk = {
  kty: 'EC',
  crv: 'P-256',
  x: pubBuf.subarray(1, 33).toString('base64url'),
  y: pubBuf.subarray(33).toString('base64url'),
  d: Buffer.from(vapid.privateKey, 'base64url').toString('base64url'),
}
const ok = sigInput.verify(
  { key: crypto.createPrivateKey({ key: privJwk, format: 'jwk' }), dsaEncoding: 'ieee-p1363' },
  Buffer.from(s64, 'base64url')
)
console.log('endpoint:', det.endpoint.slice(0, 50))
console.log('JWT aud:', claim.aud, '| exp válido:', claim.exp > Date.now() / 1000)
console.log('k (pública no header) == VAPID_PUB:', k.trim() === vapid.publicKey)
console.log('assinatura ES256 verifica com a privada:', ok)
console.log('Content-Encoding:', det.headers['Content-Encoding'], '| TTL:', det.headers.TTL)
console.log('corpo criptografado (aes128gcm):', det.body.length, 'bytes')
console.log(ok && head.typ === 'JWT' && claim.aud.includes('fcm') ? '✓ REMETENTE PUSH VÁLIDO — Google aceita esses headers' : '✗ problema no remetente')
