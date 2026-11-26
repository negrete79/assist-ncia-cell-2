'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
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
import { Eye, EyeOff } from 'lucide-react'
import {
  api,
  money,
  fmtD,
  fmtDT,
  StatusBadge,
  SeloLic,
  SectionTitle,
  copyToClipboard,
  daysLeftLabel,
  type StoreApi,
} from './shared'

/* ===================== LOJAS — lista e ações =====================
   v1.9.8.13: voltou ATIVAR DIRETO no painel.
   - GERAR CHAVE = cliente digita no app
   - ATIVAR DIRETO = ativa na hora, sem chave
   - DESATIVAR = bloqueia na hora */

type KeyApi = {
  id: string
  key: string
  days: number | null
  note: string | null
  usedByStoreId?: string | null
  usedBy?: string | null
  usedAt: string | null
  usedByName?: string | null
  label?: string
  createdAt: string
}

function ChavesCard() {
  const { toast } = useToast()
  const [open, setOpen] = useState(false)
  const [list, setList] = useState<KeyApi[]>([])
  const [days, setDays] = useState('30')
  const [qty, setQty] = useState('1')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [delKey, setDelKey] = useState<KeyApi | null>(null)
  const [clearAll, setClearAll] = useState(false)

  const load = useCallback(() => {
    api<{ keys: KeyApi[] }>('/api/admin/keys')
      .then((j) => setList(j.keys || []))
      .catch(() => {})
  }, [])

  useEffect(() => {
    if (open) load()
  }, [open, load])

  const gerar = async () => {
    setBusy(true)
    try {
      const j = await api<{ keys: string[] | KeyApi[] }>('/api/admin/keys', {
        method: 'POST',
        body: JSON.stringify({
          days: days === 'vitalicia' ? null : parseInt(days, 10),
          note,
          qty: parseInt(qty, 10) || 1,
        }),
      })
      setNote('')
      toast({
        title: 'Chave(s) gerada(s) ✔',
        description: 'Copie e mande pelo WhatsApp — o cliente digita no app e ativa na hora.',
      })
      load()
    } catch (e) {
      toast({ title: 'Erro ao gerar chave', description: e instanceof Error ? e.message : '', variant: 'destructive' })
    } finally {
      setBusy(false)
    }
  }

  const usadas = list.filter((k) => k.usedByStoreId || k.usedBy || k.usedByName).length

  const delRun = async () => {
    if (!delKey) return
    setBusy(true)
    try {
      await api('/api/admin/keys', { method: 'DELETE', body: JSON.stringify({ id: delKey.id }) })
      toast({ title: 'Chave excluída', description: `${delKey.key} foi apagada e ninguém pode mais usá-la.` })
      setDelKey(null)
      load()
    } catch (e) {
      toast({ title: 'Não excluiu', description: e instanceof Error ? e.message : '', variant: 'destructive' })
    } finally {
      setBusy(false)
    }
  }

  const clearRun = async () => {
    setBusy(true)
    try {
      await api('/api/admin/keys', { method: 'DELETE', body: JSON.stringify({ all: true }) })
      toast({ title: 'Histórico limpo', description: 'Todas as chaves foram apagadas.' })
      setClearAll(false)
      load()
    } catch (e) {
      toast({ title: 'Não limpou', description: e instanceof Error ? e.message : '', variant: 'destructive' })
    } finally {
      setBusy(false)
    }
  }

  const labelOf = (k: KeyApi) => {
    if (k.label) return k.label
    return k.days == null ? 'Vitalício' : `${k.days} dias`
  }

  return (
    <div className="rounded-2xl border border-[#2e2a1f] bg-gradient-to-br from-[#111] to-[#0c0c0c] p-4 mb-4">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className="w-full flex items-center justify-between gap-2 text-left"
      >
        <span className="text-[13px] tracking-[.14em] text-[#d4af37] font-bold">
          🔑 CHAVES DE ATIVAÇÃO MANUAL
        </span>
        <span className="text-[11px] text-[#8f897a]">
          {list.length ? `${list.length} chave(s) · ${usadas} usada(s)` : 'ativar sem Pix'} {open ? '▲' : '▼'}
        </span>
      </button>
      {open && (
        <div className="mt-3">
          <p className="text-[12px] text-[#8f897a] leading-relaxed mb-3">
            Gere a chave, mande pelo WhatsApp e peça pro cliente tocar em <b className="text-[#ece7dc]">LICENÇA → PAGUEI E NÃO ATIVOU? AJUDA</b> — lá
            tem o campo <b className="text-[#ece7dc]">TEM UMA CHAVE DE ATIVAÇÃO?</b> pra digitar e liberar na hora.
          </p>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-2">
            <div className="space-y-1">
              <Label className="text-[9px] tracking-[.14em] text-[#8f897a]">DURAÇÃO</Label>
              <select
                value={days}
                onChange={(e) => setDays(e.target.value)}
                className="w-full h-10 rounded-xl bg-[#0d0d0d] border border-[#242218] text-[#ece7dc] text-[12px] px-2"
              >
                <option value="30">30 dias</option>
                <option value="90">90 dias</option>
                <option value="180">180 dias</option>
                <option value="365">1 ano</option>
                <option value="vitalicia">Vitalício</option>
              </select>
            </div>
            <div className="space-y-1">
              <Label className="text-[9px] tracking-[.14em] text-[#8f897a]">QUANTAS</Label>
              <Input
                value={qty}
                onChange={(e) => setQty(e.target.value.replace(/\D/g, '').slice(0, 2))}
                inputMode="numeric"
                className="bg-[#0d0d0d] border-[#242218] rounded-xl h-10"
              />
            </div>
            <div className="space-y-1 col-span-2">
              <Label className="text-[9px] tracking-[.14em] text-[#8f897a]">ANOTAÇÃO (OPCIONAL)</Label>
              <Input
                value={note}
                onChange={(e) => setNote(e.target.value.slice(0, 120))}
                placeholder="Ex: Maria — Cell Vetor Sul"
                className="bg-[#0d0d0d] border-[#242218] rounded-xl h-10"
              />
            </div>
          </div>
          <Button
            onClick={gerar}
            disabled={busy}
            className="w-full h-10 rounded-xl bg-gradient-to-b from-[#e7c94f] to-[#b8912a] text-[#080808] font-bold tracking-[.08em] hover:brightness-110"
          >
            {busy ? 'GERANDO…' : '🔑 GERAR CHAVE(S)'}
          </Button>
          {list.length > 0 && (
            <div className="mt-3 flex justify-end">
              <button onClick={() => setClearAll(true)} className="text-[11px] text-[#e07070] underline underline-offset-2">
                🗑️ LIMPAR TUDO
              </button>
            </div>
          )}
          {list.length > 0 && (
            <div className="mt-2 space-y-1.5 max-h-[240px] overflow-y-auto">
              {list.map((k) => {
                const usedName = k.usedByName || k.usedBy || null
                const isUsed = !!(k.usedByStoreId || k.usedBy || k.usedByName)
                return (
                  <div
                    key={k.id}
                    className="flex items-center gap-2 flex-wrap rounded-xl border border-[#1e1e1e] bg-[#0d0d0d] px-3 py-2"
                  >
                    <b className="font-mono text-[12.5px] text-[#ece7dc] tracking-wide">{k.key}</b>
                    <span className="text-[10px] text-[#5d594e]">{labelOf(k)}</span>
                    {usedName ? (
                      <span className="text-[10px] text-[#e07070]">
                        · usada por {usedName} {k.usedAt ? `em ${fmtDT(k.usedAt)}` : ''}
                      </span>
                    ) : (
                      <span className="text-[10px] text-[#8fd48f]">· livre</span>
                    )}
                    {k.note && <span className="text-[10px] text-[#8f897a] w-full">📝 {k.note}</span>}
                    <div className="ml-auto flex gap-1.5">
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => copyToClipboard(k.key)}
                        className="h-7 rounded-lg border border-[#26241d] text-[#d4af37] text-[10px] hover:bg-[rgba(212,175,55,.08)]"
                        title="Copiar chave"
                      >
                        ⧉ COPIAR
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => setDelKey(k)}
                        className="h-7 rounded-lg border border-[rgba(224,112,112,.4)] text-[#e07070] text-[10px] hover:bg-[rgba(224,112,112,.08)]"
                        title="Excluir chave"
                      >
                        EXCLUIR
                      </Button>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}
      {delKey && (
        <AlertDialog open onOpenChange={(o) => !o && setDelKey(null)}>
          <AlertDialogContent className="bg-[#101010] border-[rgba(224,112,112,.45)] text-[#ece7dc] max-w-[420px] rounded-2xl">
            <AlertDialogHeader>
              <AlertDialogTitle className="text-[#e07070] tracking-[.06em]">EXCLUIR CHAVE GERADA?</AlertDialogTitle>
              <AlertDialogDescription className="text-[#b6b0a0]">
                A chave <b className="font-mono text-[#ece7dc]">{delKey.key}</b> ({labelOf(delKey)}) será apagada e{' '}
                <b className="text-[#e07070]">ninguém poderá mais usá-la</b>.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel className="rounded-xl border-[#242218] bg-transparent text-[#8f897a] hover:bg-[#161616] hover:text-[#ece7dc]">
                CANCELAR
              </AlertDialogCancel>
              <AlertDialogAction
                onClick={(e) => {
                  e.preventDefault()
                  delRun()
                }}
                disabled={busy}
                className="rounded-xl bg-[#e07070] text-[#141414] font-bold hover:bg-[#c95c5c]"
              >
                {busy ? 'EXCLUINDO…' : 'EXCLUIR CHAVE'}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      )}
      {clearAll && (
        <AlertDialog open onOpenChange={(o) => !o && setClearAll(false)}>
          <AlertDialogContent className="bg-[#101010] border-[rgba(224,112,112,.45)] text-[#ece7dc] max-w-[420px] rounded-2xl">
            <AlertDialogHeader>
              <AlertDialogTitle className="text-[#e07070] tracking-[.06em]">LIMPAR TODO O HISTÓRICO?</AlertDialogTitle>
              <AlertDialogDescription className="text-[#b6b0a0]">
                Todas as {list.length} chave(s) serão apagadas, inclusive as já usadas. Não dá para desfazer.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel className="rounded-xl border-[#242218] bg-transparent text-[#8f897a] hover:bg-[#161616] hover:text-[#ece7dc]">
                CANCELAR
              </AlertDialogCancel>
              <AlertDialogAction
                onClick={(e) => {
                  e.preventDefault()
                  clearRun()
                }}
                disabled={busy}
                className="rounded-xl bg-[#e07070] text-[#141414] font-bold hover:bg-[#c95c5c]"
              >
                {busy ? 'LIMPANDO…' : 'LIMPAR TUDO'}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      )}
    </div>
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
  const [show, setShow] = useState(false)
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
      <AlertDialogContent
        className="bg-[#101010] border-[rgba(224,112,112,.45)] text-[#ece7dc] max-w-[420px] rounded-2xl max-h-[90vh] overflow-y-auto"
        style={{ paddingBottom: 'calc(env(safe-area-inset-bottom) + 20px)' }}
      >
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
        <div className="relative">
          <Input
            type={show ? 'text' : 'password'}
            value={pass}
            onChange={(e) => setPass(e.target.value)}
            placeholder="Senha do admin"
            className="bg-[#0d0d0d] border-[#242218] rounded-xl h-10 pr-10 text-[16px]"
            autoComplete="current-password"
          />
          <button
            type="button"
            onClick={() => setShow(!show)}
            aria-label={show ? 'Ocultar senha' : 'Mostrar senha'}
            className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-[#8f897a] hover:text-[#d4af37] transition-colors"
          >
            {show ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
          </button>
        </div>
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

/* ATIVAÇÃO POR LOJA (v1.9.8.13): agora com 3 opções
   - GERAR CHAVE = manda pro cliente digitar
   - ATIVAR DIRETO = ativa na hora, sem chave
   - DESATIVAR = bloqueia na hora */
function AtivarDialog({ store, onClose, onDone }: { store: StoreApi; onClose: () => void; onDone: () => void }) {
  const { toast } = useToast()
  const [days, setDays] = useState('30')
  const [busy, setBusy] = useState(false)
  const [made, setMade] = useState<KeyApi | null>(null)

  const gerar = async () => {
    setBusy(true)
    try {
      const j = await api<{ keys: KeyApi[] }>('/api/admin/keys', {
        method: 'POST',
        body: JSON.stringify({
          days: days === 'vitalicia' ? null : parseInt(days, 10),
          note: store.name || store.deviceId,
          qty: 1,
        }),
      })
      const first: any = Array.isArray(j.keys) ? j.keys[0] : null
      if (typeof first === 'string') {
        setMade({ id: 'tmp', key: first, days: days === 'vitalicia' ? null : parseInt(days, 10), note: null, usedAt: null, createdAt: '' })
      } else if (first) {
        setMade(first)
      }
      onDone()
      toast({ title: 'Chave gerada ✔', description: 'Mande pelo WhatsApp — o cliente digita no app e ativa na hora.' })
    } catch (e) {
      toast({ title: 'Erro ao gerar chave', description: e instanceof Error ? e.message : '', variant: 'destructive' })
    } finally {
      setBusy(false)
    }
  }

  const ativarDireto = async () => {
    setBusy(true)
    try {
      await api('/api/admin/stores', {
        method: 'POST',
        body: JSON.stringify({
          storeId: store.id,
          days: days === 'vitalicia' ? null : parseInt(days, 10),
          action: 'activate',
        }),
      })
      toast({ title: 'Loja ativada direto ✔', description: `${store.name || 'Loja'} já está ativa, sem precisar de chave.` })
      onDone()
      onClose()
    } catch (e) {
      toast({ title: 'Erro ao ativar direto', description: e instanceof Error ? e.message : '', variant: 'destructive' })
    } finally {
      setBusy(false)
    }
  }

  const desativar = async () => {
    if (!confirm(`Desativar ${store.name || 'esta loja'} agora?`)) return
    setBusy(true)
    try {
      await api('/api/admin/stores', {
        method: 'POST',
        body: JSON.stringify({ storeId: store.id, action: 'deactivate' }),
      })
      toast({ title: 'Loja desativada ⛔', description: `${store.name || 'Loja'} foi bloqueada.` })
      onDone()
      onClose()
    } catch (e) {
      toast({ title: 'Erro ao desativar', description: e instanceof Error ? e.message : '', variant: 'destructive' })
    } finally {
      setBusy(false)
    }
  }

  const zapDigits = (store.whatsapp || '').replace(/\D/g, '')
  const zap = zapDigits ? (zapDigits.startsWith('55') ? zapDigits : '55' + zapDigits) : ''
  const waMsg = made
    ? "Olá! Aqui está a sua chave de ativação do NEGRET'S:\n\n" +
      made.key +
      '\n\nPra ativar agora: abra o sistema, toque em LICENÇA → TEM UMA CHAVE DE ATIVAÇÃO?, digite a chave e pronto — ativa na hora.'
    : ''

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="bg-[#101010] border-[#242218] text-[#ece7dc] max-w-[440px] rounded-2xl">
        <DialogHeader>
          <DialogTitle className="text-[#d4af37] tracking-[.08em]" style={{ fontFamily: 'var(--font-cinzel), Georgia, serif' }}>
            ATIVAR LOJA
          </DialogTitle>
          <DialogDescription className="text-[#8f897a]">
            Ative <b className="text-[#ece7dc]">{store.name || store.deviceId}</b> do jeito que preferir: gera chave pra mandar
            no WhatsApp, ou ativa direto aqui sem chave.
          </DialogDescription>
        </DialogHeader>
        {!made ? (
          <div className="space-y-3 mt-1">
            <div className="space-y-1.5">
              <Label className="text-[10px] tracking-[.18em] text-[#8f897a]">DURAÇÃO</Label>
              <select
                value={days}
                onChange={(e) => setDays(e.target.value)}
                className="w-full h-10 rounded-xl bg-[#0d0d0d] border border-[#242218] text-[#ece7dc] text-[12px] px-2"
              >
                <option value="30">30 dias</option>
                <option value="90">90 dias</option>
                <option value="180">180 dias</option>
                <option value="365">1 ano</option>
                <option value="vitalicia">Vitalício</option>
              </select>
            </div>
            <Button
              onClick={gerar}
              disabled={busy}
              className="w-full h-11 rounded-xl bg-gradient-to-b from-[#e7c94f] to-[#b8912a] text-[#080808] font-bold tracking-[.08em] hover:brightness-110"
            >
              {busy ? 'GERANDO…' : '🔑 GERAR CHAVE'}
            </Button>
            <div className="grid grid-cols-2 gap-2">
              <Button
                onClick={ativarDireto}
                disabled={busy}
                className="h-11 rounded-xl bg-[#22c55e] text-white font-bold tracking-[.06em] hover:bg-[#16a34a]"
              >
                {busy ? 'ATIVANDO…' : '✅ ATIVAR DIRETO'}
              </Button>
              <Button
                onClick={desativar}
                disabled={busy}
                className="h-11 rounded-xl bg-[#ef4444] text-white font-bold tracking-[.06em] hover:bg-[#dc2626]"
              >
                ⛔ DESATIVAR
              </Button>
            </div>
            <p className="text-[11px] text-[#8f897a] text-center leading-relaxed">
              Ativar direto já libera a loja na hora, sem o cliente precisar digitar nada.
            </p>
          </div>
        ) : (
          <div className="space-y-3 mt-1">
            <div className="rounded-xl border border-[#d4af37] bg-[rgba(212,175,55,.08)] px-4 py-3 text-center">
              <div className="text-[9px] tracking-[.18em] text-[#8f897a]">CHAVE GERADA · {labelOf(made).toUpperCase()}</div>
              <div className="font-mono text-[17px] text-[#d4af37] font-bold tracking-wider mt-1 break-all">{made.key}</div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <Button
                variant="ghost"
                onClick={() => copyToClipboard(made.key)}
                className="h-11 rounded-xl border border-[#26241d] text-[#d4af37] text-[11px] hover:bg-[rgba(212,175,55,.08)]"
              >
                ⧉ COPIAR
              </Button>
              {zap ? (
                <a
                  href={'https://wa.me/' + zap + '?text=' + encodeURIComponent(waMsg)}
                  target="_blank"
                  rel="noopener"
                  className="h-11 rounded-xl border border-[rgba(13,148,136,.7)] bg-[rgba(4,47,46,.6)] text-[#ccfbf1] text-[11px] font-bold tracking-wide flex items-center justify-center gap-1.5 hover:bg-[rgba(4,47,46,.9)]"
                >
                  📱 MANDAR NO WHATSAPP
                </a>
              ) : (
                <Button
                  variant="ghost"
                  disabled
                  className="h-11 rounded-xl border border-[#242218] text-[#5d594e] text-[10px]"
                >
                  SEM WHATSAPP CADASTRADO
                </Button>
              )}
            </div>
            <button
              type="button"
              onClick={() => setMade(null)}
              className="w-full text-[11px] tracking-[.1em] text-[#8f897a] hover:text-[#d4af37]"
            >
              GERAR OUTRA CHAVE
            </button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}

export default function LojasView({ refreshKey }: { refreshKey: number }) {
  const { toast } = useToast()
  const [list, setList] = useState<StoreApi[]>([])
  const [q, setQ] = useState('')
  const [loading, setLoading] = useState(true)
  const [edit, setEdit] = useState<StoreApi | null>(null)
  const [del, setDel] = useState<StoreApi | null>(null)
  const [ativar, setAtivar] = useState<StoreApi | null>(null)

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

      <ChavesCard />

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
            <div key={s.id} className="rounded-2xl border border-[#1e1e1e] bg-gradient-to-br from-[#111] to-[#0c0c0c] p-4 overflow-hidden">
              <div className="flex items-start gap-3 flex-wrap">
                <div className="flex-1 min-w-[200px]">
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <span className="text-[15px] text-[#ece7dc] font-medium">{s.name || 'Loja sem nome'}</span>
                    <StatusBadge s={s} />
                    <SeloLic s={s} />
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
                <div className="flex gap-2 flex-wrap">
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
                    onClick={() => setAtivar(s)}
                    className="h-9 rounded-lg border border-[#d4af37] bg-[rgba(212,175,55,.12)] text-[#d4af37] text-[11px] font-bold hover:bg-[rgba(212,175,55,.22)]"
                  >
                    🔑 ATIVAR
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
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => setDel(s)}
                    className="h-9 rounded-lg border border-[rgba(224,112,112,.4)] text-[#e07070] text-[11px] hover:bg-[rgba(224,112,112,.08)]"
                  >
                    EXCLUIR
                  </Button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {edit && <EditDialog store={edit} onClose={() => setEdit(null)} onDone={load} />}
      {del && <DeleteDialog store={del} onClose={() => setDel(null)} onDone={load} />}
      {ativar && <AtivarDialog store={ativar} onClose={() => setAtivar(null)} onDone={load} />}
    </div>
  )
}
