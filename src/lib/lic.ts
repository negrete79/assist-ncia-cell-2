import crypto from 'crypto'
import bcrypt from 'bcryptjs'
import QRCode from 'qrcode'
import * as webpush from 'web-push'
import { db } from '@/lib/db'
import { mpCreatePix, mpGetPayment } from '@/lib/mp'

/* ==================== NEGRET'S — Núcleo de licenciamento ==================== */

export const DAY = 86_400_000
export const DEFAULT_ADMIN_PASS = 'Negrets@2026'

export const S = {
  SEEDED: 'seeded',
  PRICE_MONTH: 'price_month',
  TRIAL_DAYS: 'trial_days',
  SUPPORT_ZAP: 'support_zap',
  MP_TOKEN: 'mp_token_enc',
  ENC_KEY: 'enc_key',
  ADMIN_SECRET: 'admin_secret',
  ADMIN_HASH: 'admin_pass_hash',
  PROMO_ON: 'promo_on',
  PROMO_TITULO: 'promo_titulo',
  PROMO_MSG: 'promo_msg',
  PROMO_LIST: 'promo_list',
  VAPID_PUB: 'vapid_pub',
  VAPID_PRIV: 'vapid_priv',
}

/* ------------------------------ Settings ------------------------------ */

export async function getSetting(key: string, def = ''): Promise<string> {
  const row = await db.setting.findUnique({ where: { key } })
  return row?.value ?? def
}

export async function setSetting(key: string, value: string): Promise<void> {
  await db.setting.upsert({ where: { key }, create: { key, value }, update: { value } })
}

/* ------------------------ Banner de promoção (lista) ------------------------ */

export type PromoBanner = {
  id: string
  titulo: string
  msg: string
  img: string
  link: string
  on: boolean
}

export async function getBanners(): Promise<PromoBanner[]> {
  const raw = await getSetting(S.PROMO_LIST, '')
  if (raw) {
    try {
      const arr = JSON.parse(raw)
      if (Array.isArray(arr)) return arr as PromoBanner[]
    } catch {}
  }
  /* migração: banner único do formato antigo vira o primeiro da lista */
  const [on, t, m] = await Promise.all([
    getSetting(S.PROMO_ON, '0'),
    getSetting(S.PROMO_TITULO, ''),
    getSetting(S.PROMO_MSG, ''),
  ])
  if (on === '1' && t) return [{ id: 'legacy', titulo: t, msg: m, img: '', on: true, link: '' }]
  return []
}

export async function setBanners(list: PromoBanner[]): Promise<void> {
  await setSetting(S.PROMO_LIST, JSON.stringify(list.slice(0, 12)))
  /* espelha no formato antigo — apps de loja ainda não atualizados continuam vendo o 1º banner ativo */
  const first = list.find((b) => b.on && (b.titulo || b.img))
  await setSetting(S.PROMO_ON, first ? '1' : '0')
  await setSetting(S.PROMO_TITULO, first ? first.titulo : '')
  await setSetting(S.PROMO_MSG, first ? first.msg : '')
}

/* ---------------- Push de notificações (Web Push/VAPID) — v1.9.8.10 ---------------- */

let _vapid: { pub: string; priv: string } | null = null

/** Chaves VAPID: gera na primeira uso e guarda criptograficamente simples no banco. */
export async function ensureVapid(): Promise<{ pub: string; priv: string }> {
  if (_vapid) return _vapid
  const [pub, priv] = await Promise.all([getSetting(S.VAPID_PUB, ''), getSetting(S.VAPID_PRIV, '')])
  if (pub && priv) {
    _vapid = { pub, priv }
    return _vapid
  }
  const keys = webpush.generateVAPIDKeys()
  await setSetting(S.VAPID_PUB, keys.publicKey)
  await setSetting(S.VAPID_PRIV, keys.privateKey)
  _vapid = { pub: keys.publicKey, priv: keys.privateKey }
  return _vapid
}

export type PushPayload = { title: string; body: string; link?: string }

/** Manda a notificação para todos os navegadores inscritos; descarta inscrições mortas. */
export async function pushBroadcast(payload: PushPayload): Promise<{ sent: number; removed: number }> {
  const vapid = await ensureVapid()
  const subs = await db.pushSub.findMany()
  /* guardião: se o bundler não expôs a função, o erro fica claro (em vez de TypeError genérico) */
  if (typeof webpush.sendNotification !== 'function') {
    throw new Error('biblioteca web-push não carregou no servidor (bundling) — confira serverExternalPackages')
  }
  let sent = 0
  let removed = 0
  const pl = JSON.stringify(payload)
  const details = {
    vapidDetails: {
      subject: 'mailto:contato@negrets.app',
      publicKey: vapid.pub,
      privateKey: vapid.priv,
    },
  }
  await Promise.all(
    subs.map(async (s) => {
      try {
        let keys: { p256dh: string; auth: string } = { p256dh: '', auth: '' }
        try {
          keys = JSON.parse(s.keys)
        } catch {}
        await webpush.sendNotification({ endpoint: s.endpoint, keys }, pl, details)
        sent++
      } catch (e: unknown) {
        const code = (e as { statusCode?: number })?.statusCode
        if (code === 404 || code === 410) {
          await db.pushSub.delete({ where: { id: s.id } }).catch(() => {})
          removed++
        }
      }
    })
  )
  return { sent, removed }
}

let seedPromise: Promise<void> | null = null
export async function ensureSeed(): Promise<void> {
  if (!seedPromise) {
    seedPromise = (async () => {
      const flag = await db.setting.findUnique({ where: { key: S.SEEDED } })
      if (!flag) {
        await setSetting(S.ENC_KEY, crypto.randomBytes(32).toString('hex'))
        await setSetting(S.ADMIN_SECRET, crypto.randomBytes(32).toString('hex'))
        await setSetting(S.ADMIN_HASH, bcrypt.hashSync(DEFAULT_ADMIN_PASS, 10))
        await setSetting(S.PRICE_MONTH, '147.00')
        await setSetting(S.TRIAL_DAYS, '30')
        await setSetting(S.SUPPORT_ZAP, '5531982517147')
        await setSetting(S.MP_TOKEN, '')
        await setSetting(S.PROMO_ON, '0')
        await setSetting(S.PROMO_TITULO, '')
        await setSetting(S.PROMO_MSG, '')
        await setSetting(S.SEEDED, '1')
      }
    })()
  }
  return seedPromise
}

/* --------------------------- Criptografia (MP token) --------------------------- */

async function encKey(): Promise<Buffer> {
  const hex = await getSetting(S.ENC_KEY)
  return Buffer.from(hex, 'hex')
}

export async function encryptSecret(plain: string): Promise<string> {
  const key = await encKey()
  const iv = crypto.randomBytes(12)
  const c = crypto.createCipheriv('aes-256-gcm', key, iv)
  const ct = Buffer.concat([c.update(plain, 'utf8'), c.final()])
  return [iv.toString('hex'), c.getAuthTag().toString('hex'), ct.toString('hex')].join('.')
}

export async function decryptSecret(payload: string): Promise<string> {
  if (!payload) return ''
  try {
    const [ivh, tagh, cth] = payload.split('.')
    const key = await encKey()
    const d = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(ivh, 'hex'))
    d.setAuthTag(Buffer.from(tagh, 'hex'))
    return Buffer.concat([d.update(Buffer.from(cth, 'hex')), d.final()]).toString('utf8')
  } catch {
    return ''
  }
}

export type MpInfo = { token: string | null; mode: 'demo' | 'test' | 'prod' }

export async function getMp(): Promise<MpInfo> {
  const enc = await getSetting(S.MP_TOKEN)
  const token = enc ? await decryptSecret(enc) : ''
  if (!token) return { token: null, mode: 'demo' }
  return { token, mode: token.startsWith('TEST-') ? 'test' : 'prod' }
}

/** WhatsApp de suporte padrão (reativação) — editável no painel. */
export const DEFAULT_SUPPORT_ZAP = '5531982517147'

export type Commerce = {
  price: number
  trialDays: number
  mpMode: 'demo' | 'test' | 'prod'
  suporteZap: string
}

export async function getCommerce(): Promise<Commerce> {
  const [priceRaw, trialRaw, zapRaw, mp] = await Promise.all([
    getSetting(S.PRICE_MONTH, '147.00'),
    getSetting(S.TRIAL_DAYS, '30'),
    getSetting(S.SUPPORT_ZAP, DEFAULT_SUPPORT_ZAP),
    getMp(),
  ])
  const zap = (zapRaw || '').replace(/\D/g, '')
  return {
    price: Math.round((parseFloat(priceRaw) || 0) * 100) / 100,
    trialDays: Math.max(1, parseInt(trialRaw, 10) || 30),
    mpMode: mp.mode,
    suporteZap: zap || DEFAULT_SUPPORT_ZAP,
  }
}

/* ------------------------------ Estado efetivo ------------------------------ */

export type EffState = {
  mode: 'licensed' | 'trial' | 'locked'
  reason?: 'blocked' | 'trial_over' | 'license_over'
  daysLeft?: number
}

type StoreLike = {
  status: string
  trialEnd: Date
  licensedUntil: Date | null
}

/** Fonte única de verdade do estado da licença. */
export function computeState(store: StoreLike, now = Date.now()): EffState {
  if (store.status === 'blocked') return { mode: 'locked', reason: 'blocked' }
  if (store.status === 'active') {
    if (!store.licensedUntil) return { mode: 'licensed' } // vitalício
    const until = store.licensedUntil.getTime()
    if (now <= until + DAY) return { mode: 'licensed' } // vence; bloqueia só no dia seguinte
    return { mode: 'locked', reason: 'license_over' }
  }
  const until = store.trialEnd.getTime()
  if (now <= until) return { mode: 'trial', daysLeft: Math.max(0, Math.ceil((until - now) / DAY)) }
  return { mode: 'locked', reason: 'trial_over' }
}

export type StoreRow = {
  id: string
  deviceId: string
  name: string | null
  whatsapp: string | null
  cnpj: string | null
  status: string
  trialStart: Date
  trialEnd: Date
  licensedUntil: Date | null
  licenseKey: string | null
  planNote: string | null
  lastSeen: Date
  createdAt: Date
}

export function storeState(store: StoreRow) {
  const eff = computeState(store)
  const now = Date.now()
  const until = store.status === 'active' ? store.licensedUntil : store.trialEnd
  const untilMs = until ? until.getTime() : null
  return {
    ...eff,
    untilIso: untilMs ? new Date(untilMs).toISOString() : null,
    daysLeft:
      eff.mode === 'licensed' && untilMs
        ? Math.max(0, Math.ceil((untilMs - now) / DAY))
        : eff.mode === 'trial'
          ? eff.daysLeft
          : undefined,
    planNote: store.planNote ?? null,
    /* dados para o suporte de reativação (tela de bloqueio do app) */
    name: store.name ?? null,
    licenseKey: store.licenseKey ?? null,
  }
}

/** v1.9.9.4 — Cura de lojas antigas gravadas como ativas SEM licensedUntil
    (escritas por versões antigas do servidor): o app do lojista mostrava
    "Vencimento: —" no painel. Recupera a data verdadeira pela chave de
    ativação usada (usedAt + days), grava de volta na loja e devolve o
    estado corrigido. Vitalício real (nota com "vital") segue sem data. */
export async function storeStateHealed(store: StoreRow) {
  if (store.status === 'active' && !store.licensedUntil) {
    const note = String(store.planNote || '').toLowerCase()
    if (note.indexOf('vital') < 0) {
      try {
        const key = await db.licenseKey.findFirst({
          where: { usedByStoreId: store.id, usedAt: { not: null } },
          orderBy: { usedAt: 'desc' },
        })
        if (key && key.days && key.usedAt) {
          const healed = new Date(key.usedAt.getTime() + key.days * DAY)
          const upd = await db.store.update({
            where: { id: store.id },
            data: { licensedUntil: healed, planNote: planLabelFor(key.days, 'key') },
          })
          await logEvent(store.id, 'cura-data', `Vencimento recuperado pela chave ${key.key}: ${healed.toISOString()}`)
          return storeState(upd)
        }
      } catch {
        /* cura é melhor-esforço: se falhar, devolve o estado como está */
      }
      /* v1.9.9.15: sem chave útil? recupera os dias PELA NOTA do plano
         (ex.: "Chave — 90 dias") usando agora como base. Era o estado que
         deixava o app eternamente em "Vencimento: a confirmar…". A data
         verdadeira pode ser ajustada em EDITAR no painel da licenciadora. */
      const m = note.match(/(\d+)\s*dias?/i)
      const diasNota = m ? parseInt(m[1], 10) : 0
      if (diasNota > 0 && diasNota <= 3650) {
        const healed = new Date(Date.now() + diasNota * DAY)
        const upd = await db.store.update({ where: { id: store.id }, data: { licensedUntil: healed } })
        await logEvent(store.id, 'cura-data', `Vencimento recuperado pela nota "${store.planNote}" (base: agora): ${healed.toISOString()}`)
        return storeState(upd)
      }
    }
  }
  return storeState(store)
}

/* ------------------------------ Eventos ------------------------------ */

export async function logEvent(storeId: string | null, type: string, detail?: string): Promise<void> {
  try {
    await db.event.create({ data: { storeId, type, detail: detail?.slice(0, 500) } })
  } catch {
    /* log nunca derruba fluxo */
  }
}

/* --------------------------- Registro / sync do app --------------------------- */

export type SyncInput = { did: string; name?: string; whatsapp?: string; cnpj?: string }

const cleanDigits = (s?: string) => (s || '').replace(/\D/g, '').slice(0, 15)

/**
 * Resolve a loja do aparelho. Anti-reset: se o WhatsApp já pertence a outra
 * instalação, reutiliza a MESMA loja (o trial não recomeça).
 * v1.9.9.14: a licença SEGUE o WhatsApp — entre lojas com o mesmo WhatsApp,
 * a ATIVA tem prioridade. Era a causa de "ativei (painel/chave/Pix) e o
 * sistema continua em trial": o aparelho resolvia para a própria linha
 * (em trial) em vez da loja ativada.
 */
export async function licencaAtivaPorWhats(whatsapp: string | null, exceptId?: string): Promise<StoreRow | null> {
  if (!whatsapp) return null
  return db.store.findFirst({
    where: { whatsapp, status: 'active', ...(exceptId ? { id: { not: exceptId } } : {}) },
    orderBy: { licensedUntil: 'desc' },
  })
}

export async function resolveStore(input: SyncInput): Promise<StoreRow> {
  await ensureSeed()
  const { did } = input
  const name = (input.name || '').trim().slice(0, 80) || null
  const whatsapp = cleanDigits(input.whatsapp) || null
  const cnpj = cleanDigits(input.cnpj).slice(0, 14) || null

  let store = await db.store.findUnique({ where: { deviceId: did } })
  if (store) {
    const ativa = await licencaAtivaPorWhats(whatsapp, store.id)
    if (ativa) {
      await db.store.update({ where: { id: ativa.id }, data: { lastSeen: new Date() } })
      await logEvent(ativa.id, 'registro', 'Aparelho herdou esta licença (mesmo WhatsApp — linha em trial ignorada)')
      return ativa
    }
    const data: { lastSeen: Date; name?: string; whatsapp?: string; cnpj?: string } = { lastSeen: new Date() }
    /* v1.9.9.27: o painel SEMPRE reflete os dados enviados pelo sistema
       instalado (nome, WhatsApp, CNPJ) — não só quando o campo está vazio.
       Instalações antigas que nasceram "Loja sem nome" preenchem no próximo
       check-in. */
    if (name) data.name = name
    if (whatsapp) data.whatsapp = whatsapp
    if (cnpj) data.cnpj = cnpj
    store = await db.store.update({ where: { id: store.id }, data })
    return store
  }

  if (whatsapp) {
    const found = await db.store.findFirst({ where: { whatsapp }, orderBy: { createdAt: 'asc' } })
    if (found) {
      const ativa = found.status === 'active' ? found : await licencaAtivaPorWhats(whatsapp, found.id)
      const alvo = ativa || found
      await db.store.update({ where: { id: alvo.id }, data: { lastSeen: new Date() } })
      await logEvent(
        alvo.id,
        'registro',
        alvo.id === found.id
          ? 'Acessado por novo aparelho (mesmo WhatsApp) — trial não reiniciado'
          : 'Aparelho herdou esta licença (mesmo WhatsApp — linha em trial ignorada)',
      )
      return alvo
    }
  }

  const trialDays = await getSetting(S.TRIAL_DAYS, '30')
  const created = await db.store.create({
    data: {
      deviceId: did,
      name,
      whatsapp,
      cnpj,
      trialEnd: new Date(Date.now() + (parseInt(trialDays, 10) || 30) * DAY),
    },
  })
  await logEvent(created.id, 'registro', `Nova instalação — trial de ${trialDays} dias iniciado`)
  return created
}

/* ---------------- v1.9.9.10: licença é da LOJA, não do aparelho ----------------
   Aparelhos pareados ao MESMO backup (cod+PIN — modo bancada) compartilham a
   licença: o did do aparelho DONO do backup viaja dentro do próprio backup
   (config._licDid), então nenhum campo novo no banco é preciso (sem migration).
   Resultado: 1 ativação cobre balcão + bancada + qualquer aparelho pareado. */
const sha256 = (s: string) => crypto.createHash('sha256').update(s).digest('hex')

export async function resolveOwnerByBackup(cod: string, pin: string): Promise<StoreRow | null> {
  const c = (cod || '').trim().toUpperCase()
  const p = (pin || '').trim()
  if (!c || !p) return null
  const row = await db.backupLoja.findUnique({ where: { cod: c } })
  if (!row || row.pinHash !== sha256(p)) return null
  try {
    const data = JSON.parse(row.data) as { config?: { _licDid?: string } }
    const did = (data?.config?._licDid || '').trim()
    if (!/^[A-Za-z0-9_-]{8,64}$/.test(did)) return null
    return await resolveStore({ did })
  } catch {
    return null
  }
}

/* ------------------------------ Ativação ------------------------------ */

const KEY_ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'

export function genLicenseKey(): string {
  const seg = () =>
    Array.from({ length: 4 }, () => KEY_ABC[crypto.randomInt(KEY_ABC.length)]).join('')
  return `NEG-${seg()}-${seg()}-${seg()}`
}

export function planLabelFor(days: number | null, origin: string): string {
  if (days == null) return origin === 'key' ? 'Vitalício (chave)' : 'Vitalício'
  return origin === 'key' ? `Chave — ${days} dias` : `Manual — ${days === 365 ? '1 ano' : days + ' dias'}`
}

/** Concede dias de licença (null = vitalício). Estende a partir do vencimento atual se ainda válido. */
export async function grantActivation(
  storeId: string,
  days: number | null,
  origin: string,
  label: string,
): Promise<StoreRow> {
  const store = await db.store.findUnique({ where: { id: storeId } })
  if (!store) throw new Error('Loja não encontrada')
  const now = Date.now()
  const base = store.licensedUntil && store.licensedUntil.getTime() > now ? store.licensedUntil.getTime() : now
  const data: {
    status: string
    licensedUntil: Date | null
    planNote: string
    licenseKey?: string
  } = {
    status: 'active',
    licensedUntil: days == null ? null : new Date(base + days * DAY),
    /* v1.9.9.15: vitalício (days=null) SEMPRE com "vital" na nota — nota de
       dias com data nula deixava o app eternamente em "a confirmar…" */
    planNote: days == null && label.toLowerCase().indexOf('vital') < 0 ? 'Vitalício' : label,
  }
  if (!store.licenseKey) data.licenseKey = genLicenseKey()
  const updated = await db.store.update({ where: { id: storeId }, data })
  await logEvent(storeId, 'ativacao', `${label} (origem: ${origin})`)
  return updated
}

/* ---------------------- Ativação manual por chave (v1.9.8.12) ----------------------
   O painel da licenciadora gera a chave (LICENCIADORA → LOJAS → CHAVES DE
   ATIVAÇÃO), manda pelo WhatsApp e o lojista digita no app — ativa na hora,
   sem depender de Pix ou de verificação remota. Idempotente na mesma loja. */

/** Valida e aplica uma chave de ativação manual no aparelho (did). */
export async function redeemActivationKey(
  did: string,
  chaveRaw: string,
  meta: Omit<SyncInput, 'did'> = {},
): Promise<StoreRow> {
  await ensureSeed()
  const chave = chaveRaw.trim().toUpperCase().replace(/\s+/g, '')
  if (!chave) throw new Error('Digite a chave de ativação que o suporte te passou.')
  const key = await db.licenseKey.findUnique({ where: { key: chave } })
  if (!key) throw new Error('Chave não encontrada — confira com o suporte.')
  const store = await resolveStore({ did, ...meta })
  if (key.usedByStoreId && key.usedByStoreId !== store.id) {
    throw new Error('Esta chave já foi usada em outro aparelho — chame o suporte.')
  }
  /* v1.9.9.14: mesma chave na mesma loja é idempotente — re-digitar a chave
     (ou o app reenviar) NÃO soma dias de novo. Era a causa de licenças
     infladas (ex.: plano de 30 dias virando 240): 30 dias × cada resgate. */
  if (key.usedByStoreId === store.id && key.usedAt) {
    await logEvent(store.id, 'ativacao', `Chave ${key.key} reenviada — já aplicada antes, dias não somados`)
    return store
  }
  if (!key.usedByStoreId) {
    await db.licenseKey.update({
      where: { id: key.id },
      data: { usedByStoreId: store.id, usedAt: new Date() },
    })
  }
  const label = planLabelFor(key.days ?? null, 'key')
  const updated = await grantActivation(store.id, key.days ?? null, 'key', label)
  await logEvent(store.id, 'ativacao', `Chave manual ${key.key} aplicada (${label})`)
  return updated
}

/* ------------------------------ Pagamentos Pix ------------------------------ */

export async function createPixForStore(store: StoreRow) {
  const commerce = await getCommerce()
  const amount = Math.max(1, Math.round(commerce.price * 100) / 100)
  const label = `Mensalidade NEGRET'S — R$ ${amount.toFixed(2).replace('.', ',')}`
  const pay = await db.payment.create({
    data: {
      storeId: store.id,
      amount,
      status: 'pending',
      origin: commerce.mpMode === 'demo' ? 'demo' : 'pix',
      planLabel: label,
    },
  })

  if (commerce.mpMode === 'demo') {
    const text = [
      "MODO DEMONSTRACAO — NEGRET'S LICENCIADORA",
      `Pagamento simulado ${pay.id}`,
      `Valor: R$ ${amount.toFixed(2)}`,
      `Loja: ${store.name || store.deviceId}`,
      'Nao e um Pix real.',
    ].join(' | ')
    const url = await QRCode.toDataURL(text, { width: 480, margin: 1, errorCorrectionLevel: 'M' })
    await db.payment.update({
      where: { id: pay.id },
      data: { qrBase64: url.split(',')[1], copiaCola: text },
    })
  } else {
    const mp = await getMp()
    const shortName = (store.name || 'Cliente').slice(0, 40)
    const res = await mpCreatePix({
      token: mp.token as string,
      amount,
      description: `NEGRET'S - Licenca mensal (${shortName})`,
      externalReference: pay.id,
      payerEmail: `lic-${store.id.slice(-12).toLowerCase()}@clientes.negrets.app`,
      firstName: shortName,
    })
    await db.payment.update({
      where: { id: pay.id },
      data: {
        mpPaymentId: res.id ? String(res.id) : null,
        qrBase64: res.qrBase64 || null,
        copiaCola: res.copiaCola || null,
      },
    })
  }
  await logEvent(store.id, 'pagamento', `Pix gerado — ${label} (${commerce.mpMode})`)
  return db.payment.findUnique({ where: { id: pay.id } })
}

/** Marca pagamento aprovado e ativa a loja (idempotente). */
export async function settlePayment(paymentId: string): Promise<{ payment: StorePayment; store: StoreRow } | null> {
  const pay = await db.payment.findUnique({ where: { id: paymentId }, include: { store: true } })
  if (!pay) return null
  if (pay.status === 'approved') return { payment: pay, store: pay.store }
  const updated = await db.payment.update({
    where: { id: pay.id },
    data: { status: 'approved', approvedAt: new Date() },
  })
  await grantActivation(pay.storeId, 30, pay.origin, pay.planLabel || 'Mensalidade')
  const store = await db.store.findUnique({ where: { id: pay.storeId } })
  return { payment: updated, store: store as StoreRow }
}

export type StorePayment = {
  id: string
  storeId: string
  mpPaymentId: string | null
  amount: number
  status: string
  origin: string
  planLabel: string | null
  copiaCola: string | null
  qrBase64: string | null
  createdAt: Date
  approvedAt: Date | null
}

/** Reconsulta o MP quando o webhook não chegou (sync-on-read). */
export async function refreshPayment(pay: StorePayment): Promise<StorePayment> {
  if (pay.status !== 'pending' || !pay.mpPaymentId || pay.origin !== 'pix') return pay
  const mp = await getMp()
  if (!mp.token) return pay
  const res = await mpGetPayment(mp.token, pay.mpPaymentId)
  if (res && res.status === 'approved') {
    const r = await settlePayment(pay.id)
    return r ? r.payment : pay
  }
  if (res && (res.status === 'cancelled' || res.status === 'rejected')) {
    return db.payment.update({ where: { id: pay.id }, data: { status: res.status } })
  }
  return pay
}
