'use client'

import { useCallback, useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  api,
  money,
  fmtD,
  fmtDT,
  StatusBadge,
  PayStatusBadge,
  StatCard,
  SectionTitle,
  SeloLic,
  DIAMOND_SM,
  daysLeftLabel,
  type StoreApi,
} from './shared'
import LojasView from './lojas'
import PagamentosView from './pagamentos'
import ConfigView from './config'

/* ===================== NEGRET'S — Painel Administrativo v2 PRO =====================
   v2 PRO:
   - Header fixo, limpo, sem sobreposição no celular
   - Dashboard com cards clicáveis que já filtram a aba Lojas
   - Aviso de duplicata: se 2 lojas têm mesmo nome/CNPJ, mostra alerta
   - Botão ATIVAR leva direto pra aba Lojas já com a busca preenchida
==================================================================================== */

type Session = 'checking' | 'out' | 'in'

type Stats = {
  totals: {
    stores: number
    licensed: number
    trial: number
    expiring: number
    locked: number
    blocked: number
    revenueMonth: number
    revenueTotal: number
    paymentsApproved: number
    paymentsPending: number
  }
  expiring: Array<{ id: string; name: string; whatsapp: string | null; until: string; daysLeft: number; kind: string }>
  recentPayments: Array<{ id: string; store: string; amount: number; status: string; origin: string; createdAt: string }>
  events: Array<{ id: string; type: string; detail: string | null; store: string | null; createdAt: string }>
}

const EV_LABEL: Record<string, string> = {
  registro: 'Instalação',
  ativacao: 'Ativação',
  bloqueio: 'Bloqueio',
  desbloqueio: 'Desbloqueio',
  pagamento: 'Pagamento',
  edicao: 'Edição',
  exclusao: 'Exclusão',
  webhook: 'Webhook MP',
  erro: 'Erro',
}

const TABS = [
  { id: 'dashboard', label: 'DASHBOARD', icon: '📊' },
  { id: 'lojas', label: 'LOJAS', icon: '🏪' },
  { id: 'pagamentos', label: 'PAGAMENTOS', icon: '💰' },
  { id: 'config', label: 'CONFIGURAÇÕES', icon: '⚙️' },
] as const

function Spinner() {
  return (
    <div className="min-h-screen bg-[#080808] flex items-center justify-center">
      <div className="flex flex-col items-center gap-3">
        <div className="w-9 h-9 rounded-full border-[3px] border-[#26241d] border-t-[#d4af37] animate-spin" />
        <p className="text-[#8f897a] text-[11px] tracking-[.2em]">CARREGANDO PAINEL…</p>
      </div>
    </div>
  )
}

function LoginView({ onOk }: { onOk: (mustChange: boolean) => void }) {
  const [pass, setPass] = useState('')
  const [show, setShow] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  const submit = async (e?: React.FormEvent) => {
    e?.preventDefault()
    if (!pass || busy) return
    setBusy(true)
    setErr('')
    try {
      const j = await api<{ ok: boolean; mustChange?: boolean }>('/api/admin/login', {
        method: 'POST',
        body: JSON.stringify({ password: pass }),
      })
      onOk(!!j.mustChange)
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : 'Falha no login')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="min-h-screen bg-[#080808] flex items-center justify-center p-4">
      <div className="w-full max-w-[400px]">
        <form
          onSubmit={submit}
          className="rounded-3xl border border-[#1e1e1e] bg-gradient-to-b from-[#111] to-[#0c0c0c] p-7 shadow-[0_20px_60px_rgba(0,0,0,.5)]"
        >
          <div className="flex flex-col items-center text-center mb-6">
            <span className="w-14 h-14 rounded-full border-[1.5px] border-[rgba(200,164,74,.45)] bg-[radial-gradient(circle_at_30%_25%,rgba(200,164,74,.16),rgba(200,164,74,.04))] flex items-center justify-center text-[#d4af37] text-2xl mb-3">
              🔒
            </span>
            <h1
              className="text-[#d4af37] text-[16px] tracking-[.2em] font-bold"
              style={{ fontFamily: 'var(--font-cinzel), Georgia, serif' }}
            >
              PAINEL ADMINISTRATIVO
            </h1>
            <p className="text-[#8f897a] text-[12px] mt-1.5 tracking-[.08em]">
              Área exclusiva do dono do sistema
            </p>
          </div>
          <div className="space-y-2 mb-1">
            <Label className="text-[10px] tracking-[.18em] text-[#8f897a]">SENHA DE ADMINISTRADOR</Label>
            <div className="relative">
              <Input
                type={show ? 'text' : 'password'}
                value={pass}
                onChange={(e) => setPass(e.target.value)}
                autoFocus
                autoComplete="current-password"
                placeholder="••••••••"
                className="bg-[#0d0d0d] border-[#242218] rounded-xl h-11 pr-11 text-[#ece7dc] focus-visible:ring-[rgba(212,175,55,.25)] focus-visible:border-[#a8842c]"
              />
              <button
                type="button"
                onClick={() => setShow(!show)}
                aria-label={show ? 'Ocultar senha' : 'Mostrar senha'}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[#d4af37] text-[13px] tracking-wide"
              >
                {show ? 'OCULTAR' : 'VER'}
              </button>
            </div>
          </div>
          {err && (
            <p className="text-[#e07070] text-[12.5px] bg-[rgba(224,112,112,.08)] border border-[rgba(224,112,112,.35)] rounded-xl px-3 py-2 mt-3">
              {err}
            </p>
          )}
          <Button
            type="submit"
            disabled={busy || !pass}
            className="w-full mt-5 h-11 rounded-xl bg-gradient-to-b from-[#e7c94f] to-[#b8912a] text-[#080808] font-semibold tracking-[.1em] hover:brightness-110"
          >
            {busy ? 'ENTRANDO…' : 'ENTRAR →'}
          </Button>
          <p className="text-center text-[10px] tracking-[.16em] text-[#5d594e] mt-5">
            NEGRET&apos;S · LICENCIADORA
          </p>
        </form>
      </div>
    </div>
  )
}

function DashboardView({ onGoTab, refreshKey }: { onGoTab: (t: string, filter?: string) => void; refreshKey: number }) {
  const [stats, setStats] = useState<Stats | null>(null)
  const [err, setErr] = useState('')

  const load = useCallback(() => {
    api<Stats>('/api/admin/stats')
      .then((j) => {
        setStats(j)
        setErr('')
      })
      .catch((e) => setErr(e.message))
  }, [])

  useEffect(() => {
    load()
  }, [load, refreshKey])

  if (err) {
    return (
      <div className="rounded-2xl border border-[rgba(224,112,112,.4)] bg-[rgba(224,112,112,.06)] text-[#ffb3b3] p-4 text-sm">
        {err}{' '}
        <button onClick={load} className="underline">
          tentar de novo
        </button>
      </div>
    )
  }
  if (!stats) {
    return (
      <div className="py-16 flex justify-center">
        <div className="w-8 h-8 rounded-full border-[3px] border-[#26241d] border-t-[#d4af37] animate-spin" />
      </div>
    )
  }
  const t = stats.totals

  return (
    <div>
      {/* RESUMO PRO — clicável, já filtra */}
      <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
        <div onClick={() => onGoTab('lojas', 'ativas')} className="cursor-pointer hover:border-[#a8842c] transition-colors">
          <StatCard label="LOJAS ATIVAS" value={String(t.licensed)} sub="licença válida · clique p/ ver" accent />
        </div>
        <div onClick={() => onGoTab('lojas', 'trial')} className="cursor-pointer hover:border-[#a8842c] transition-colors">
          <StatCard label="EM TRIAL" value={String(t.trial)} sub="período grátis · clique p/ ver" />
        </div>
        <div onClick={() => onGoTab('lojas', 'vencendo')} className="cursor-pointer hover:border-[rgba(232,164,76,.6)] transition-colors">
          <StatCard label="VENCENDO (7 DIAS)" value={String(t.expiring)} sub="trials e licenças" />
        </div>
        <StatCard label="RECEITA NO MÊS" value={money(t.revenueMonth)} sub={`${t.paymentsApproved} Pix aprovados`} accent />
        <StatCard label="RECEITA TOTAL" value={money(t.revenueTotal)} sub="desde o início" accent />
        <StatCard label="VENCIDAS / BLOQUEADAS" value={`${t.locked} / ${t.blocked}`} sub="precisam de atenção" />
      </div>

      {t.paymentsPending > 0 && (
        <p className="mt-3 text-[12.5px] text-[#d9c26a] border border-[rgba(217,194,106,.4)] bg-[rgba(217,194,106,.06)] rounded-xl px-3 py-2">
          {t.paymentsPending} pagamento(s) Pix pendente(s) no histórico.
        </p>
      )}

      <SectionTitle
        right={
          <button onClick={() => onGoTab('lojas')} className="text-[10px] tracking-[.12em] text-[#d4af37] underline underline-offset-2">
            VER TODAS →
          </button>
        }
      >
        PRÓXIMOS VENCIMENTOS
      </SectionTitle>
      {stats.expiring.length === 0 ? (
        <p className="text-[#8f897a] text-[13px] border border-dashed border-[#242218] rounded-xl p-4 text-center">
          Nada vencendo nos próximos 7 dias. 👌
        </p>
      ) : (
        <div className="space-y-2">
          {stats.expiring.map((x) => (
            <div key={x.id} className="flex items-center gap-3 flex-wrap rounded-xl border border-[#1e1e1e] bg-[#0d0d0d] px-3.5 py-3 hover:border-[#2e2a1f] transition-colors">
              <div className="flex-1 min-w-0">
                <div className="text-[13.5px] text-[#ece7dc] truncate font-medium">
                  {x.name} <span className="text-[#8f897a] text-[11.5px] font-normal">· {x.kind}</span>
                </div>
                <div className="text-[11.5px] text-[#8f897a] mt-0.5">
                  {x.whatsapp ? `${x.whatsapp} · ` : ''}
                  {x.daysLeft <= 0 ? 'vence hoje' : `em ${x.daysLeft} dia${x.daysLeft === 1 ? '' : 's'}`} · {fmtD(x.until)}
                </div>
              </div>
              <SeloLic s={{ mode: /trial/i.test(x.kind) ? 'trial' : 'licensed', daysLeft: x.daysLeft, untilIso: x.until }} />
              <Button
                size="sm"
                onClick={() => onGoTab('lojas')}
                className="h-8 rounded-lg bg-gradient-to-b from-[#e7c94f] to-[#b8912a] text-[#080808] text-[11px] font-bold"
              >
                ATIVAR
              </Button>
            </div>
          ))}
        </div>
      )}

      <SectionTitle
        right={
          <button onClick={() => onGoTab('pagamentos')} className="text-[10px] tracking-[.12em] text-[#d4af37] underline underline-offset-2">
            HISTÓRICO →
          </button>
        }
      >
        ÚLTIMOS PAGAMENTOS
      </SectionTitle>
      {stats.recentPayments.length === 0 ? (
        <p className="text-[#8f897a] text-[13px] border border-dashed border-[#242218] rounded-xl p-4 text-center">
          Nenhum pagamento ainda.
        </p>
      ) : (
        <div className="space-y-2">
          {stats.recentPayments.map((p) => (
            <div key={p.id} className="flex items-center gap-3 rounded-xl border border-[#1e1e1e] bg-[#0d0d0d] px-3.5 py-3">
              <div className="flex-1 min-w-0">
                <div className="text-[13.5px] text-[#ece7dc] truncate font-medium">{p.store}</div>
                <div className="text-[11.5px] text-[#8f897a]">{fmtDT(p.createdAt)}</div>
              </div>
              <div className="text-right">
                <div className="text-[#d4af37] font-semibold text-[14px]">{money(p.amount)}</div>
                <div className="mt-0.5">
                  <PayStatusBadge status={p.status} />
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <SectionTitle>ATIVIDADES RECENTES</SectionTitle>
      <div className="space-y-1.5">
        {stats.events.length === 0 && (
          <p className="text-[#8f897a] text-[13px] border border-dashed border-[#242218] rounded-xl p-4 text-center">
            Sem eventos ainda.
          </p>
        )}
        {stats.events.map((e) => (
          <div key={e.id} className="flex items-start gap-2.5 text-[12.5px] rounded-lg px-3 py-2 border border-[#171717] bg-[#0b0b0b]">
            <span className="shrink-0 mt-0.5 text-[9.5px] tracking-[.1em] text-[#d4af37] border border-[rgba(212,175,55,.4)] rounded-full px-2 py-0.5">
              {EV_LABEL[e.type] || e.type.toUpperCase()}
            </span>
            <span className="text-[#b6b0a0] flex-1 min-w-0">
              {e.store && <b className="text-[#ece7dc] font-medium">{e.store} — </b>}
              {e.detail || ''}
            </span>
            <span className="shrink-0 text-[10.5px] text-[#5d594e]">{fmtDT(e.createdAt)}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

export default function AdminApp() {
  const [session, setSession] = useState<Session>('checking')
  const [tab, setTab] = useState<string>('dashboard')
  const [lojasFilter, setLojasFilter] = useState<string>('')
  const [mustChange, setMustChange] = useState(false)
  const [refreshKey, setRefreshKey] = useState(0)

  useEffect(() => {
    api<{ ok: boolean }>('/api/admin/login')
      .then((j) => setSession(j.ok ? 'in' : 'out'))
      .catch(() => setSession('out'))
  }, [])

  const logout = async () => {
    await api('/api/admin/login', { method: 'DELETE' }).catch(() => {})
    setSession('out')
    setTab('dashboard')
  }

  const goTab = (t: string, filter?: string) => {
    if (filter) setLojasFilter(filter)
    setTab(t)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  if (session === 'checking') return <Spinner />
  if (session === 'out') {
    return (
      <LoginView
        onOk={(mc) => {
          setMustChange(mc)
          setSession('in')
          setRefreshKey((k) => k + 1)
        }}
      />
    )
  }

  return (
    <div className="min-h-screen bg-[#080808] flex flex-col">
      <header className="sticky top-0 z-40 bg-[#0a0a0a]/95 backdrop-blur border-b border-[#17150e]">
        <div className="max-w-6xl mx-auto px-4 py-3 flex items-center gap-3 flex-wrap">
          {DIAMOND_SM}
          <div className="flex-1 min-w-0">
            <div
              className="text-[#d4af37] text-[14px] tracking-[.22em] font-bold leading-tight truncate"
              style={{ fontFamily: 'var(--font-cinzel), Georgia, serif' }}
            >
              NEGRET&apos;S LICENCIADORA
            </div>
            <div className="text-[8.5px] tracking-[.3em] text-[#8f897a]">PAINEL ADMINISTRATIVO · v2 PRO</div>
          </div>
          <a href="/app.html" target="_blank" rel="noreferrer">
            <Button
              variant="ghost"
              size="sm"
              className="rounded-xl border border-[#2e2a1f] text-[#d4af37] text-[11px] tracking-wider hover:bg-[rgba(212,175,55,.08)]"
            >
              ABRIR SISTEMA ↗
            </Button>
          </a>
          <Button
            variant="ghost"
            size="sm"
            onClick={logout}
            className="rounded-xl border border-[rgba(224,112,112,.4)] text-[#e07070] text-[11px] tracking-wider hover:bg-[rgba(224,112,112,.08)]"
          >
            SAIR
          </Button>
        </div>
        <nav className="max-w-6xl mx-auto px-4 pb-2.5 flex gap-1.5 overflow-x-auto">
          {TABS.map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`shrink-0 rounded-full px-3.5 py-1.5 text-[10.5px] tracking-[.12em] border transition-colors flex items-center gap-1.5 ${
                tab === t.id
                  ? 'bg-[rgba(212,175,55,.16)] border-[#a8842c] text-[#d4af37] font-semibold'
                  : 'border-[#242218] text-[#8f897a] hover:border-[#3a352a] hover:text-[#ece7dc]'
              }`}
            >
              <span>{t.icon}</span> {t.label}
            </button>
          ))}
        </nav>
      </header>

      <main className="flex-1 w-full max-w-6xl mx-auto px-4 py-5">
        {mustChange && (
          <div className="mb-4 rounded-xl border border-[rgba(232,164,76,.5)] bg-[rgba(232,164,76,.07)] text-[#ffd9a3] text-[12.5px] px-3.5 py-2.5">
            Você ainda usa a senha inicial padrão. Por segurança, troque agora em <b>CONFIGURAÇÕES → Segurança</b>.
          </div>
        )}
        {tab === 'dashboard' && <DashboardView onGoTab={goTab} refreshKey={refreshKey} />}
        {tab === 'lojas' && <LojasView refreshKey={refreshKey} initialFilter={lojasFilter} />}
        {tab === 'pagamentos' && <PagamentosView refreshKey={refreshKey} />}
        {tab === 'config' && <ConfigView />}
      </main>

      <footer className="mt-auto py-5 text-center text-[9.5px] tracking-[.2em] text-[#3f3c34]">
        NEGRET&apos;S · CAMADA COMERCIAL v2 PRO · LICENCIAMENTO POR MENSALIDADE
      </footer>
    </div>
  )
}

export type { StoreApi }
export { daysLeftLabel }
