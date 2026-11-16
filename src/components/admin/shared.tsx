'use client'

import { Badge } from '@/components/ui/badge'

/* ================= Helpers compartilhados do painel admin ================= */

export async function api<T = unknown>(path: string, opts?: RequestInit): Promise<T> {
  const o: RequestInit = { cache: 'no-store', ...opts }
  if (o.body && typeof o.body === 'string') {
    o.headers = { 'Content-Type': 'application/json', ...(o.headers || {}) }
  }
  const r = await fetch(path, o)
  const j = await r.json().catch(() => ({}))
  if (!r.ok) {
    const err = new Error((j as { error?: string }).error || `Erro ${r.status}`) as Error & { status?: number }
    err.status = r.status
    throw err
  }
  return j as T
}

export const money = (v: number) =>
  'R$ ' + (v || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

const TZ = 'America/Sao_Paulo'
export const fmtD = (iso?: string | null) =>
  iso ? new Date(iso).toLocaleDateString('pt-BR', { timeZone: TZ }) : '—'

export const fmtDT = (iso?: string | null) =>
  iso
    ? new Date(iso).toLocaleString('pt-BR', { timeZone: TZ, day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
    : '—'

export type StoreApi = {
  id: string
  name: string | null
  whatsapp: string | null
  cnpj: string | null
  deviceId: string
  status: string
  mode: 'licensed' | 'trial' | 'locked'
  reason: string | null
  daysLeft: number | null
  untilIso: string | null
  trialStart: string
  trialEnd: string
  licensedUntil: string | null
  licenseKey: string | null
  planNote: string | null
  lastSeen: string
  createdAt: string
  paymentsCount: number
}

export type PayApi = {
  id: string
  storeId: string
  store: string
  whatsapp: string | null
  amount: number
  status: string
  origin: string
  planLabel: string | null
  mpPaymentId: string | null
  hasQr: boolean
  copiaCola: string | null
  createdAt: string
  approvedAt: string | null
}

export type KeyApi = {
  id: string
  key: string
  days: number | null
  note: string | null
  usedBy: string | null
  usedAt: string | null
  createdAt: string
}

/** Situação efetiva (calculada no servidor). */
export function statusInfo(s: { mode: string; reason?: string | null; daysLeft?: number | null }) {
  if (s.mode === 'licensed') return { label: 'ATIVA', cls: 'text-[#8fd48f] border-[rgba(143,212,143,.5)] bg-[rgba(143,212,143,.08)]' }
  if (s.mode === 'trial') return { label: 'TRIAL', cls: 'text-[#d9c26a] border-[rgba(217,194,106,.45)] bg-[rgba(217,194,106,.08)]' }
  if (s.reason === 'blocked') return { label: 'BLOQUEADA', cls: 'text-[#9b9b9b] border-[#333] bg-[rgba(255,255,255,.04)]' }
  return { label: 'VENCIDA', cls: 'text-[#e07070] border-[rgba(224,112,112,.55)] bg-[rgba(224,112,112,.1)]' }
}

export function StatusBadge({ s }: { s: { mode: string; reason?: string | null; daysLeft?: number | null } }) {
  const i = statusInfo(s)
  return <span className={`inline-block text-[9.5px] tracking-[.14em] px-2.5 py-1 rounded-full border font-medium ${i.cls}`}>{i.label}</span>
}

export function PayStatusBadge({ status }: { status: string }) {
  const map: Record<string, { l: string; c: string }> = {
    approved: { l: 'APROVADO', c: 'text-[#8fd48f] border-[rgba(143,212,143,.5)] bg-[rgba(143,212,143,.08)]' },
    pending: { l: 'PENDENTE', c: 'text-[#d9c26a] border-[rgba(217,194,106,.45)] bg-[rgba(217,194,106,.08)]' },
    rejected: { l: 'RECUSADO', c: 'text-[#e07070] border-[rgba(224,112,112,.5)] bg-[rgba(224,112,112,.1)]' },
    cancelled: { l: 'CANCELADO', c: 'text-[#9b9b9b] border-[#333] bg-[rgba(255,255,255,.04)]' },
  }
  const m = map[status] || map.pending
  return <span className={`inline-block text-[9.5px] tracking-[.12em] px-2.5 py-1 rounded-full border font-medium ${m.c}`}>{m.l}</span>
}

export function OriginBadge({ origin }: { origin: string }) {
  const map: Record<string, { l: string; c: string }> = {
    pix: { l: 'PIX', c: 'text-[#d4af37] border-[rgba(212,175,55,.5)]' },
    demo: { l: 'DEMO', c: 'text-[#e8a44c] border-[rgba(232,164,76,.5)]' },
    manual: { l: 'MANUAL', c: 'text-[#ece7dc] border-[#3a352a]' },
    key: { l: 'CHAVE', c: 'text-[#7fb8e8] border-[rgba(127,184,232,.45)]' },
  }
  const m = map[origin] || map.manual
  return <span className={`inline-block text-[9px] tracking-[.12em] px-2 py-0.5 rounded-full border ${m.c}`}>{m.l}</span>
}

export function StatCard({ label, value, sub, accent }: { label: string; value: string; sub?: string; accent?: boolean }) {
  return (
    <div className="rounded-2xl border border-[#1e1e1e] bg-gradient-to-br from-[#121212] to-[#0c0c0c] p-4">
      <div className="text-[9px] tracking-[.22em] text-[#8f897a]">{label}</div>
      <div
        className={`mt-1.5 text-[21px] font-bold ${accent ? 'text-[#d4af37]' : 'text-[#ece7dc]'}`}
        style={{ fontFamily: 'var(--font-cinzel), Georgia, serif' }}
      >
        {value}
      </div>
      {sub && <div className="text-[11px] text-[#8f897a] mt-0.5">{sub}</div>}
    </div>
  )
}

export function SectionTitle({ children, right }: { children: React.ReactNode; right?: React.ReactNode }) {
  return (
    <div className="flex items-center gap-3 mb-3 mt-7">
      <h3
        className="text-[#d4af37] text-[12px] tracking-[.22em] shrink-0"
        style={{ fontFamily: 'var(--font-cinzel), Georgia, serif' }}
      >
        {children}
      </h3>
      <span className="flex-1 h-px bg-gradient-to-r from-[rgba(212,175,55,.35)] to-transparent" />
      {right}
    </div>
  )
}

export const copyToClipboard = (t: string) =>
  navigator.clipboard?.writeText(t).catch(() => {}) ?? Promise.resolve()

export function daysLeftLabel(s: { mode: string; daysLeft?: number | null; untilIso?: string | null; reason?: string | null }) {
  if (s.mode === 'licensed') {
    if (s.daysLeft == null) return 'Vitalícia'
    if (s.daysLeft <= 0) return 'Vence hoje'
    return `${s.daysLeft} dia${s.daysLeft === 1 ? '' : 's'}` + (s.untilIso ? ` · até ${fmtD(s.untilIso)}` : '')
  }
  if (s.mode === 'trial') {
    if ((s.daysLeft ?? 0) <= 0) return 'Último dia'
    return `${s.daysLeft} dia${s.daysLeft === 1 ? '' : 's'}` + (s.untilIso ? ` · até ${fmtD(s.untilIso)}` : '')
  }
  if (s.reason === 'blocked') return '—'
  return 'Venceu' + (s.untilIso ? ` em ${fmtD(s.untilIso)}` : '')
}

/* Selo dourado da licença — mesmo visual do app e do rastreio do cliente */
export function SeloLic({ s }: { s: { mode: string; daysLeft?: number | null; untilIso?: string | null; reason?: string | null; planNote?: string | null } }) {
  const txt = s.mode === 'licensed'
    ? '💎 ' + (s.planNote ? `SISTEMA ATIVO · ${s.planNote}` : 'SISTEMA ATIVO · ' + daysLeftLabel(s))
    : s.mode === 'trial'
      ? '💎 TRIAL · ' + daysLeftLabel(s)
      : '🚫 ' + daysLeftLabel(s).toUpperCase()
  return <span className="seloLic">{txt}</span>
}

export const DIAMOND_SM = (
  <svg width="30" height="30" viewBox="0 0 72 72" aria-hidden="true">
    <path d="M36 4 68 36 36 68 4 36Z" fill="#080808" stroke="#d4af37" strokeWidth="3" />
    <text x="36" y="48" fontFamily="Georgia,serif" fontSize="30" fontWeight="bold" fill="#d4af37" textAnchor="middle">N</text>
  </svg>
)

export { Badge }
