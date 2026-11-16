'use client'

import { useCallback, useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { useToast } from '@/hooks/use-toast'
import {
  api,
  money,
  fmtDT,
  PayStatusBadge,
  OriginBadge,
  SectionTitle,
  copyToClipboard,
  type PayApi,
} from './shared'

/* ===================== PAGAMENTOS — histórico Pix ===================== */

const FILTERS = [
  { id: '', label: 'TODOS' },
  { id: 'approved', label: 'APROVADOS' },
  { id: 'pending', label: 'PENDENTES' },
  { id: 'rejected', label: 'RECUSADOS' },
] as const

export default function PagamentosView({ refreshKey }: { refreshKey: number }) {
  const { toast } = useToast()
  const [list, setList] = useState<PayApi[]>([])
  const [status, setStatus] = useState('')
  const [q, setQ] = useState('')
  const [loading, setLoading] = useState(true)
  const [qr, setQr] = useState<{ b64: string; copia: string } | null>(null)

  // --- EXCLUIR COM SEGURANÇA ---
  const [delTarget, setDelTarget] = useState<PayApi | null>(null)
  const [confirmText, setConfirmText] = useState('')
  const [deleting, setDeleting] = useState(false)
  const canDelete = (p: PayApi) => p.status === 'pending' || p.status === 'rejected'
  const confirmOk = confirmText.trim().toUpperCase() === 'EXCLUIR'

  const load = useCallback(() => {
    setLoading(true)
    api<{ payments: PayApi[] }>(`/api/admin/payments?status=${status}&q=${encodeURIComponent(q)}`)
      .then((j) => setList(j.payments))
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [status, q])

  useEffect(() => {
    const t = setTimeout(load, q ? 250 : 0)
    return () => clearTimeout(t)
  }, [load, refreshKey])

  const simulate = async (p: PayApi) => {
    try {
      await api(`/api/admin/payments/${p.id}`, { method: 'POST', body: JSON.stringify({ action: 'simulate' }) })
      toast({ title: 'Pagamento DEMO aprovado ✔', description: 'A licença da loja foi renovada +30 dias.' })
      load()
    } catch (e) {
      toast({ title: 'Erro', description: e instanceof Error ? e.message : '', variant: 'destructive' })
    }
  }

  const showQr = async (p: PayApi) => {
    try {
      const j = await api<{ qrBase64: string; copiaCola: string }>(`/api/admin/payments/${p.id}`, {
        method: 'POST',
        body: JSON.stringify({ action: 'getQr' }),
      })
      if (!j.qrBase64) {
        toast({ title: 'Sem QR salvo para este pagamento' })
        return
      }
      setQr({ b64: j.qrBase64, copia: j.copiaCola || '' })
    } catch (e) {
      toast({ title: 'Erro', description: e instanceof Error ? e.message : '', variant: 'destructive' })
    }
  }

  const openDelete = (p: PayApi) => {
    setDelTarget(p)
    setConfirmText('')
    setDeleting(false)
  }

  const doDelete = async () => {
    if (!delTarget || !confirmOk || deleting) return
    setDeleting(true)
    try {
      // Tenta DELETE direto, se o backend ainda não tiver, tenta POST action:delete
      try {
        await api(`/api/admin/payments/${delTarget.id}`, { method: 'DELETE' })
      } catch (e1) {
        await api(`/api/admin/payments/${delTarget.id}`, {
          method: 'POST',
          body: JSON.stringify({ action: 'delete' }),
        })
      }
      toast({ title: 'Pagamento excluído ✔', description: `${delTarget.store} — ${money(delTarget.amount)} removido.` })
      setDelTarget(null)
      setConfirmText('')
      load()
    } catch (e) {
      toast({ title: 'Não consegui excluir', description: e instanceof Error ? e.message : 'Tente de novo.', variant: 'destructive' })
    } finally {
      setDeleting(false)
    }
  }

  const sumApproved = list.filter((p) => p.status === 'approved').reduce((a, p) => a + p.amount, 0)

  return (
    <div>
      <SectionTitle
        right={
          <a
            href="/api/admin/export?type=payments"
            className="text-[10px] tracking-[.12em] text-[#d4af37] underline underline-offset-2"
          >
            EXPORTAR CSV
          </a>
        }
      >
        HISTÓRICO DE PAGAMENTOS
      </SectionTitle>

      <div className="flex gap-1.5 flex-wrap mb-3">
        {FILTERS.map((f) => (
          <button
            key={f.id}
            onClick={() => setStatus(f.id)}
            className={`rounded-full px-3.5 py-1.5 text-[10.5px] tracking-[.12em] border transition-colors ${
              status === f.id
                ? 'bg-[rgba(212,175,55,.16)] border-[#a8842c] text-[#d4af37]'
                : 'border-[#242218] text-[#8f897a] hover:border-[#3a352a]'
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>
      <Input
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Buscar por loja, ID da cobrança ou ID do Mercado Pago…"
        className="bg-[#0d0d0d] border-[#242218] rounded-xl h-11 mb-4"
      />

      {list.length > 0 && (
        <p className="mb-3 text-[12px] text-[#8f897a]">
          Soma dos aprovados nesta lista: <b className="text-[#d4af37]">{money(sumApproved)}</b>
        </p>
      )}

      {loading && list.length === 0 ? (
        <div className="py-14 flex justify-center">
          <div className="w-8 h-8 rounded-full border-[3px] border-[#26241d] border-t-[#d4af37] animate-spin" />
        </div>
      ) : list.length === 0 ? (
        <p className="text-[#8f897a] text-[13px] border border-dashed border-[#242218] rounded-xl p-6 text-center">
          Nenhum pagamento {status ? 'nesse filtro' : 'ainda'}. Os Pix gerados nas telas de ativação aparecem aqui.
        </p>
      ) : (
        <div className="space-y-2">
          {list.map((p) => (
            <div key={p.id} className="rounded-xl border border-[#1e1e1e] bg-[#0d0d0d] px-3.5 py-3 flex items-center gap-3 flex-wrap">
              <div className="flex-1 min-w-[180px]">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-[13.5px] text-[#ece7dc] font-medium">{p.store}</span>
                  <PayStatusBadge status={p.status} />
                  <OriginBadge origin={p.origin} />
                </div>
                <div className="text-[11px] text-[#8f897a] mt-0.5">
                  {fmtDT(p.createdAt)}
                  {p.approvedAt ? ` · aprovado ${fmtDT(p.approvedAt)}` : ''} · {p.planLabel || '—'}
                  {p.mpPaymentId ? ` · MP ${p.mpPaymentId}` : ''}
                </div>
              </div>
              <div className="text-right mr-1">
                <div className={`font-semibold text-[14px] ${p.status === 'approved' ? 'text-[#8fd48f]' : 'text-[#d4af37]'}`}>
                  {money(p.amount)}
                </div>
              </div>
              <div className="flex gap-1.5 flex-wrap">
                {p.hasQr && (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => showQr(p)}
                    className="h-8 rounded-lg border border-[#26241d] text-[#b6b0a0] text-[10.5px]"
                  >
                    QR
                  </Button>
                )}
                {p.copiaCola && (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      copyToClipboard(p.copiaCola || '')
                      toast({ title: 'Código copiado ✔' })
                    }}
                    className="h-8 rounded-lg border border-[#26241d] text-[#b6b0a0] text-[10.5px]"
                  >
                    ⧉ CÓDIGO
                  </Button>
                )}
                {p.origin === 'demo' && p.status === 'pending' && (
                  <Button
                    size="sm"
                    onClick={() => simulate(p)}
                    className="h-8 rounded-lg bg-gradient-to-b from-[#e7c94f] to-[#b8912a] text-[#080808] text-[10.5px] font-bold"
                  >
                    SIMULAR PAGAMENTO
                  </Button>
                )}
                {canDelete(p) && (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => openDelete(p)}
                    className="h-8 rounded-lg border border-[rgba(224,112,112,.4)] text-[#e07070] text-[10.5px] hover:bg-[rgba(224,112,112,.08)]"
                  >
                    🗑️ EXCLUIR
                  </Button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}      <Dialog open={!!qr} onOpenChange={(o) => !o && setQr(null)}>
        <DialogContent className="bg-[#101010] border-[#242218] text-[#ece7dc] max-w-[360px] rounded-2xl">
          <DialogHeader>
            <DialogTitle className="text-[#d4af37] text-center tracking-[.1em]" style={{ fontFamily: 'var(--font-cinzel), Georgia, serif' }}>
              PIX DA COBRANÇA
            </DialogTitle>
          </DialogHeader>
          {qr && (
            <div className="flex flex-col items-center gap-3">
              <div className="bg-white rounded-2xl p-3">
                <img src={`data:image/png;base64,${qr.b64}`} alt="QR Pix" className="w-[220px] h-[220px]" />
              </div>
              <div className="w-full max-h-24 overflow-y-auto rounded-xl border border-dashed border-[#2c2718] bg-[#0a0a0a] p-2.5 text-[10px] font-mono break-all text-[#b6b0a0]">
                {qr.copia}
              </div>
              <Button
                onClick={() => {
                  copyToClipboard(qr.copia)
                  toast({ title: 'Código copiado ✔' })
                }}
                className="w-full rounded-xl bg-gradient-to-b from-[#e7c94f] to-[#b8912a] text-[#080808] font-semibold"
              >
                COPIAR CÓDIGO PIX
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* MODAL EXCLUIR COM SEGURANÇA */}
      <Dialog open={!!delTarget} onOpenChange={(o) => !o && !deleting && setDelTarget(null)}>
        <DialogContent className="bg-[#101010] border-[rgba(224,112,112,.4)] text-[#ece7dc] max-w-[400px] rounded-2xl">
          <DialogHeader>
            <DialogTitle className="text-[#e07070] text-center tracking-[.1em]" style={{ fontFamily: 'var(--font-cinzel), Georgia, serif' }}>
              EXCLUIR PAGAMENTO?
            </DialogTitle>
          </DialogHeader>
          {delTarget && (
            <div className="space-y-3">
              <p className="text-[13px] text-[#b6b0a0] text-center leading-relaxed">
                Você vai excluir <b className="text-[#ece7dc]">{delTarget.store} — {money(delTarget.amount)}</b>
                <br />
                <span className="text-[#e07070]">Essa ação não pode ser desfeita.</span>
                <br />
                Pagamentos aprovados não podem ser excluídos por aqui.
              </p>
              <div className="rounded-xl border border-[#242218] bg-[#0a0a0a] px-3 py-2.5 text-[12px] text-[#8f897a] text-center">
                {fmtDT(delTarget.createdAt)} · {delTarget.status.toUpperCase()} · {delTarget.planLabel || '—'}
              </div>
              <div>
                <p className="text-[11px] tracking-[.12em] text-[#8f897a] mb-1.5 text-center">
                  DIGITE <b className="text-[#ece7dc]">EXCLUIR</b> PARA CONFIRMAR
                </p>
                <Input
                  value={confirmText}
                  onChange={(e) => setConfirmText(e.target.value)}
                  placeholder="EXCLUIR"
                  autoFocus
                  className="bg-[#0d0d0d] border-[#242218] rounded-xl h-11 text-center tracking-[.2em] uppercase text-[#ece7dc]"
                />
              </div>
              <div className="flex gap-2 pt-1">
                <Button
                  variant="ghost"
                  onClick={() => setDelTarget(null)}
                  disabled={deleting}
                  className="flex-1 h-11 rounded-xl border border-[#26241d] text-[#b6b0a0]"
                >
                  CANCELAR
                </Button>
                <Button
                  onClick={doDelete}
                  disabled={!confirmOk || deleting}
                  className="flex-1 h-11 rounded-xl bg-[#a33a3a] hover:bg-[#c04a4a] text-white font-bold disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  {deleting ? 'EXCLUINDO…' : 'EXCLUIR MESMO'}
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}
