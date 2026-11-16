'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { useToast } from '@/hooks/use-toast'
import {
  api,
  money,
  fmtD,
  fmtDT,
  StatusBadge,
  SectionTitle,
  copyToClipboard,
  daysLeftLabel,
  type StoreApi,
} from './shared'

/* ===================== LOJAS — lista e ações ===================== */

const PLANS: Array<{ days: number | null; title: string; sub: string }> = [
  { days: 30, title: '30 DIAS', sub: '1 mês de licença' },
  { days: 60, title: '60 DIAS', sub: '2 meses de licença' },
  { days: 90, title: '90 DIAS', sub: '3 meses de licença' },
  { days: 365, title: '1 ANO', sub: '12 meses de licença' },
  { days: null, title: 'VITALÍCIO', sub: 'nunca mais vence' },
]

// ===== 2 - BOTÃO SEGURAR PARA EXCLUIR =====
function BotaoExcluirSegurar({ onSegurou }: { onSegurou: () => void }) {
  const [progresso, setProgresso] = useState(0)
  const timer = useRef<ReturnType<typeof setInterval> | null>(null)
  const jaDisparou = useRef(false)

  const comecar = () => {
    jaDisparou.current = false
    setProgresso(0)
    if (timer.current) clearInterval(timer.current)
    timer.current = setInterval(() => {
      setProgresso((v) => {
        const novo = v + 6
        if (novo >= 100) {
          if (timer.current) clearInterval(timer.current)
          if (!jaDisparou.current) {
            jaDisparou.current = true
            setTimeout(() => onSegurou(), 50)
          }
          return 100
        }
        return novo
      })
    }, 90)
  }

  const soltar = () => {
    if (timer.current) clearInterval(timer.current)
    if (!jaDisparou.current) setProgresso(0)
    setTimeout(() => setProgresso(0), 400)
  }

  useEffect(() => () => { if (timer.current) clearInterval(timer.current) }, [])

  return (
    <button
      onMouseDown={comecar}
      onMouseUp={soltar}
      onMouseLeave={soltar}
      onTouchStart={comecar}
      onTouchEnd={soltar}
      className="relative overflow-hidden h-9 px-3 rounded-lg border border-[rgba(224,112,112,.4)] text-[#e07070] text-[11px] font-bold hover:bg-[rgba(224,112,112,.08)] select-none touch-none shrink-0"
    >
      <span className="absolute left-0 top-0 bottom-0 bg-[rgba(224,112,112,.35)] transition-none" style={{ width: `${progresso}%` }} />
      <span className="relative">{progresso > 0 && progresso < 100 ? 'SEGURE...' : 'EXCLUIR'}</span>
    </button>
  )
}

function ActivateDialog({
  store,
  onClose,
  onDone,
}: {
  store: StoreApi
  onClose: () => void
  onDone: () => void
}) {
  const { toast } = useToast()
  const [sel, setSel] = useState<number | null>(30)
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)

  const run = async () => {
    setBusy(true)
    try {
      await api(`/api/admin/stores/${store.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ action: 'activate', days: sel, note }),
      })
      toast({
        title: 'Licença ativada ✔',
        description: `${store.name || 'Loja'} — ${sel == null ? 'vitalícia' : sel + ' dias'}.`,
      })
      onDone()
      onClose()
    } catch (e) {
      toast({ title: 'Erro ao ativar', description: e instanceof Error ? e.message : '', variant: 'destructive' })
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="bg-[#101010] border-[#242218] text-[#ece7dc] max-w-[440px] rounded-2xl">
        <DialogHeader>
          <DialogTitle className="text-[#d4af37] tracking-[.08em]" style={{ fontFamily: 'var(--font-cinzel), Georgia, serif' }}>
            ATIVAR LICENÇA
          </DialogTitle>
          <DialogDescription className="text-[#8f897a]">
            {store.name || 'Loja sem nome'} {store.whatsapp ? `· ${store.whatsapp}` : ''} — escolha o período concedido manualmente.
          </DialogDescription>
        </DialogHeader>
        <div className="grid grid-cols-2 gap-2 mt-1">
          {PLANS.map((p) => (
            <button
              key={p.title}
              onClick={() => setSel(p.days)}
              className={`rounded-xl border px-3 py-3 text-left transition-colors ${
                sel === p.days
                  ? 'border-[#d4af37] bg-[rgba(212,175,55,.14)]'
                  : 'border-[#242218] bg-[#0d0d0d] hover:border-[#3a352a]'
              } ${p.days == null ? 'col-span-2' : ''}`}
            >
              <div className={`text-[13px] font-bold tracking-[.1em] ${sel === p.days ? 'text-[#d4af37]' : 'text-[#ece7dc]'}`}>
                {p.title}
              </div>
              <div className="text-[10.5px] text-[#8f897a] mt-0.5">{p.sub}</div>
            </button>
          ))}
        </div>
        <div className="space-y-1.5 mt-2">
          <Label className="text-[10px] tracking-[.18em] text-[#8f897a]">OBSERVAÇÃO (OPCIONAL)</Label>
          <Input
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Ex.: pagamento no balcão, cortesia…"
            className="bg-[#0d0d0d] border-[#242218] rounded-xl h-10"
          />
        </div>
        <Button
          onClick={run}
          disabled={busy}
          className="w-full mt-2 h-11 rounded-xl bg-gradient-to-b from-[#e7c94f] to-[#b8912a] text-[#080808] font-bold tracking-[.08em] hover:brightness-110"
        >
          {busy ? 'ATIVANDO…' : 'CONFIRMAR ATIVAÇÃO'}
        </Button>
      </DialogContent>
    </Dialog>
  )
}

function EditDialog({ store, onClose, onDone }: { store: StoreApi; onClose: () => void; onDone: () => void }) {
  const { toast } = useToast()
  const [name, setName] = useState(store.name || '')
  const [whatsapp, setWhatsapp] = useState(store.whatsapp || '')
  const [cnpj, setCnpj] = useState(store.cnpj || '')
  const [deviceId, setDeviceId] = useState(store.deviceId)
  const [status, setStatus] = useState(store.status)
  const [busy, setBusy] = useState(false)

  const run = async () => {
    setBusy(true)
    try {
      await api(`/api/admin/stores/${store.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ action: 'edit', name, whatsapp, cnpj, deviceId, status }),
      })
      toast({ title: 'Loja atualizada ✔' })
      onDone()
      onClose()
    } catch (e) {
      toast({ title: 'Erro ao editar', description: e instanceof Error ? e.message : '', variant: 'destructive' })
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="bg-[#101010] border-[#242218] text-[#ece7dc] max-w-[440px] rounded-2xl">
        <DialogHeader>
          <DialogTitle className="text-[#d4af37] tracking-[.08em]" style={{ fontFamily: 'var(--font-cinzel), Georgia, serif' }}>
            EDITAR LOJA
          </DialogTitle>
          <DialogDescription className="text-[#8f897a]">
            Altere os dados, troque o aparelho (Device ID) ou ajuste o status bruto.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3 mt-1">
          <div className="space-y-1.5">
            <Label className="text-[10px] tracking-[.18em] text-[#8f897a]">NOME DA LOJA</Label>
            <Input value={name} onChange={(e) => setName(e.target.value)} className="bg-[#0d0d0d] border-[#242218] rounded-xl h-10" />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1.5">
              <Label className="text-[10px] tracking-[.18em] text-[#8f897a]">WHATSAPP</Label>
              <Input value={whatsapp} onChange={(e) => setWhatsapp(e.target.value)} inputMode="tel" className="bg-[#0d0d0d] border-[#242218] rounded-xl h-10" />
            </div>
            <div className="space-y-1.5">
              <Label className="text-[10px] tracking-[.18em] text-[#8f897a]">CNPJ</Label>
              <Input value={cnpj} onChange={(e) => setCnpj(e.target.value)} inputMode="numeric" className="bg-[#0d0d0d] border-[#242218] rounded-xl h-10" />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label className="text-[10px] tracking-[.18em] text-[#8f897a]">DEVICE ID (TROCA DE APARELHO)</Label>
            <Input
              value={deviceId}
              onChange={(e) => setDeviceId(e.target.value)}
              className="bg-[#0d0d0d] border-[#242218] rounded-xl h-10 font-mono text-[12px]"
            />
          </div>
          <div className="space-y-1.5">
            <Label className="text-[10px] tracking-[.18em] text-[#8f897a]">STATUS INTERNO</Label>
            <div className="flex gap-2">
              {(['trial', 'active', 'blocked'] as const).map((s) => (
                <button
                  key={s}
                  onClick={() => setStatus(s)}
                  className={`flex-1 rounded-xl border px-2 py-2 text-[11px] tracking-[.1em] ${
                    status === s ? 'border-[#d4af37] bg-[rgba(212,175,55,.14)] text-[#d4af37]' : 'border-[#242218] text-[#8f897a]'
                  }`}
                >
                  {s === 'trial' ? 'TRIAL' : s === 'active' ? 'ATIVA' : 'BLOQUEADA'}
                </button>
              ))}
            </div>
          </div>
        </div>
        <Button
          onClick={run}
          disabled={busy}
          className="w-full mt-2 h-11 rounded-xl bg-gradient-to-b from-[#e7c94f] to-[#b8912a] text-[#080808] font-bold tracking-[.08em] hover:brightness-110"
        >
          {busy ? 'SALVANDO…' : 'SALVAR ALTERAÇÕES'}
        </Button>
      </DialogContent>
    </Dialog>
  )
}

function DeleteDialog({ store, onClose, onDone }: { store: StoreApi; onClose: () => void; onDone: () => void }) {
  const { toast } = useToast()
  const [pass, setPass] = useState('')
  const [busy, setBusy] = useState(false)

  const run = async () => {
    setBusy(true)
    try {
      await api(`/api/admin/stores/${store.id}`, {
        method: 'DELETE',
        body: JSON.stringify({ adminPass: pass }),
      })
      toast({ title: 'Loja excluída', description: `${store.name || store.deviceId} e seus pagamentos foram removidos.` })
      onDone()
      onClose()
    } catch (e) {
      toast({ title: 'Não excluiu', description: e instanceof Error ? e.message : '', variant: 'destructive' })
    } finally {
      setBusy(false)
    }
  }

  return (
    <AlertDialog open onOpenChange={(o) => !o && onClose()}>
      <AlertDialogContent className="bg-[#101010] border-[rgba(224,112,112,.45)] text-[#ece7dc] max-w-[420px] rounded-2xl">
        <AlertDialogHeader>
          <AlertDialogTitle className="text-[#e07070] tracking-[.06em]">EXCLUIR LOJA COM SEGURANÇA</AlertDialogTitle>
          <AlertDialogDescription className="text-[#b6b0a0]">
            Remove <b className="text-[#ece7dc]">{store.name || store.deviceId}</b>, suas {store.paymentsCount} cobrança(s) e o
            histórico. O aparelho perde a licença na próxima abertura. <b className="text-[#e07070]">Não dá para desfazer.</b>
            <br />
            <br />
            Digite sua senha de administrador para confirmar.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <Input
          type="password"
          value={pass}
          onChange={(e) => setPass(e.target.value)}
          placeholder="Senha do admin"
          className="bg-[#0d0d0d] border-[#242218] rounded-xl h-10"
          autoComplete="current-password"
        />
        <AlertDialogFooter>
          <AlertDialogCancel className="rounded-xl border-[#242218] bg-transparent text-[#8f897a] hover:bg-[#161616] hover:text-[#ece7dc]">
            CANCELAR
          </AlertDialogCancel>
          <AlertDialogAction
            onClick={(e) => {
              e.preventDefault()
              if (pass) run()
            }}
            disabled={!pass || busy}
            className="rounded-xl bg-[#e07070] text-[#141414] font-bold hover:bg-[#c95c5c]"
          >
            {busy ? 'EXCLUINDO…' : 'EXCLUIR DEFINITIVAMENTE'}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

export default function LojasView({ refreshKey }: { refreshKey: number }) {
  const { toast } = useToast()
  const [list, setList] = useState<StoreApi[]>([])
  const [q, setQ] = useState('')
  const [loading, setLoading] = useState(true)
  const [act, setAct] = useState<StoreApi | null>(null)
  const [edit, setEdit] = useState<StoreApi | null>(null)
  const [del, setDel] = useState<StoreApi | null>(null)

  const load = useCallback(() => {
    setLoading(true)
    api<{ stores: StoreApi[] }>(`/api/admin/stores?q=${encodeURIComponent(q)}`)
      .then((j) => setList(j.stores))
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [q])

  useEffect(() => {
    const t = setTimeout(load, q ? 250 : 0)
    return () => clearTimeout(t)
  }, [load, refreshKey])

  const toggleBlock = async (s: StoreApi) => {
    try {
      await api(`/api/admin/stores/${s.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ action: s.status === 'blocked' ? 'unblock' : 'block' }),
      })
      toast({ title: s.status === 'blocked' ? 'Loja desbloqueada ✔' : 'Loja bloqueada 🚫' })
      load()
    } catch (e) {
      toast({ title: 'Erro', description: e instanceof Error ? e.message : '', variant: 'destructive' })
    }
  }

  const total = useMemo(() => list.length, [list])

  return (
    <div>
      <SectionTitle
        right={
          <a
            href="/api/admin/export?type=stores"
            className="text-[10px] tracking-[.12em] text-[#d4af37] underline underline-offset-2"
          >
            EXPORTAR CSV
          </a>
        }
      >
        LOJAS INSTALADAS {total ? `(${total})` : ''}
      </SectionTitle>

      <Input
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Buscar por nome, WhatsApp, CNPJ, licença ou Device ID…"
        className="bg-[#0d0d0d] border-[#242218] rounded-xl h-11 mb-4"
      />

      {loading && list.length === 0 ? (
        <div className="py-14 flex justify-center">
          <div className="w-8 h-8 rounded-full border-[3px] border-[#26241d] border-t-[#d4af37] animate-spin" />
        </div>
      ) : list.length === 0 ? (
        <p className="text-[#8f897a] text-[13px] border border-dashed border-[#242218] rounded-xl p-6 text-center">
          Nenhuma loja encontrada. Assim que alguém abrir o sistema, a instalação aparece aqui.
        </p>
      ) : (
        <div className="space-y-2.5">
          {list.map((s) => (
            <div key={s.id} className="rounded-2xl border border-[#1e1e1e] bg-gradient-to-br from-[#111] to-[#0c0c0c] p-4">
              <div className="flex items-start gap-3 flex-wrap">
                <div className="flex-1 min-w-[200px]">
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <span className="text-[15px] text-[#ece7dc] font-medium">{s.name || 'Loja sem nome'}</span>
                    <StatusBadge s={s} />
                  </div>
                  <div className="text-[12px] text-[#8f897a] mt-1">
                    {s.whatsapp ? `📱 ${s.whatsapp}` : '📱 —'} {s.cnpj ? `· 🧾 ${s.cnpj}` : ''} · visto em {fmtDT(s.lastSeen)}
                  </div>
                  <div className="text-[12px] mt-1">
                    <span className="text-[#8f897a]">Licença: </span>
                    <b className={s.mode === 'licensed' ? 'text-[#8fd48f]' : s.mode === 'trial' ? 'text-[#d9c26a]' : 'text-[#e07070]'}>
                      {daysLeftLabel(s)}
                    </b>
                    {s.planNote && <span className="text-[#5d594e]"> · {s.planNote}</span>}
                  </div>
                  <div className="text-[10.5px] text-[#5d594e] mt-1.5 font-mono break-all">
                    DID {s.deviceId}
                    {s.licenseKey ? ` · ${s.licenseKey}` : ''} · {s.paymentsCount} pagamento(s)
                  </div>
                </div>
                <div className="flex gap-1.5 flex-wrap shrink-0">
                  <Button
                    size="sm"
                    onClick={() => setAct(s)}
                    className="h-9 rounded-lg bg-gradient-to-b from-[#e7c94f] to-[#b8912a] text-[#080808] text-[11px] font-bold hover:brightness-110"
                  >
                    ATIVAR
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => setEdit(s)}
                    className="h-9 rounded-lg border border-[#2e2a1f] text-[#d4af37] text-[11px] hover:bg-[rgba(212,175,55,.08)]"
                  >
                    EDITAR
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => toggleBlock(s)}
                    className="h-9 rounded-lg border border-[#26241d] text-[#b6b0a0] text-[11px] hover:bg-[rgba(255,255,255,.05)]"
                  >
                    {s.status === 'blocked' ? 'DESBLOQUEAR' : 'BLOQUEAR'}
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => copyToClipboard(s.licenseKey || s.deviceId)}
                    className="h-9 rounded-lg border border-[#26241d] text-[#8f897a] text-[11px] hover:bg-[rgba(255,255,255,.05)]"
                    title="Copiar chave de licença"
                  >
                    ⧉
                  </Button>
                  <BotaoExcluirSegurar onSegurou={() => setDel(s)} />
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {act && <ActivateDialog store={act} onClose={() => setAct(null)} onDone={load} />}
      {edit && <EditDialog store={edit} onClose={() => setEdit(null)} onDone={load} />}
      {del && <DeleteDialog store={del} onClose={() => setDel(null)} onDone={load} />}
    </div>
  )
}
