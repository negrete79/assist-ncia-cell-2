'use client'

import { useCallback, useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useToast } from '@/hooks/use-toast'
import { api, fmtDT, SectionTitle, copyToClipboard, type KeyApi } from './shared'

/* ===================== CHAVES — ativação avulsa ===================== */

const DURATIONS = [
  { v: 30, l: '30 dias' },
  { v: 60, l: '60 dias' },
  { v: 90, l: '90 dias' },
  { v: 365, l: '1 ano' },
  { v: -1, l: 'Vitalício' },
] as const

export default function ChavesView() {
  const { toast } = useToast()
  const [list, setList] = useState<KeyApi[]>([])
  const [days, setDays] = useState<number>(30)
  const [qty, setQty] = useState('1')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [fresh, setFresh] = useState<string[]>([])

  const load = useCallback(() => {
    api<{ keys: KeyApi[] }>('/api/admin/keys')
      .then((j) => setList(j.keys))
      .catch(() => {})
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const generate = async () => {
    setBusy(true)
    try {
      const j = await api<{ keys: string[] }>('/api/admin/keys', {
        method: 'POST',
        body: JSON.stringify({ days: days === -1 ? null : days, qty: parseInt(qty, 10) || 1, note }),
      })
      setFresh(j.keys)
      toast({ title: `${j.keys.length} chave(s) gerada(s) ✔` })
      load()
    } catch (e) {
      toast({ title: 'Erro ao gerar', description: e instanceof Error ? e.message : '', variant: 'destructive' })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div>
      <SectionTitle>GERAR CHAVES DE ATIVAÇÃO</SectionTitle>
      <div className="rounded-2xl border border-[#1e1e1e] bg-[#0e0e0e] p-4">
        <p className="text-[12.5px] text-[#8f897a] mb-4 leading-relaxed">
          Chave avulsa é para quem paga <b className="text-[#cfc9b8]">por fora do Pix</b> (dinheiro, cartão na loja,
          transferência). O lojista digita a chave na tela de ativação do app e a licença libera na hora.
        </p>
        <div className="flex flex-wrap gap-2 mb-3">
          {DURATIONS.map((d) => (
            <button
              key={d.v}
              onClick={() => setDays(d.v)}
              className={`rounded-full px-3.5 py-2 text-[11px] tracking-[.08em] border transition-colors ${
                days === d.v
                  ? 'bg-[rgba(212,175,55,.16)] border-[#a8842c] text-[#d4af37]'
                  : 'border-[#242218] text-[#8f897a] hover:border-[#3a352a]'
              }`}
            >
              {d.l.toUpperCase()}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label className="text-[10px] tracking-[.18em] text-[#8f897a]">QUANTIDADE (1–100)</Label>
            <Input
              value={qty}
              onChange={(e) => setQty(e.target.value.replace(/\D/g, '').slice(0, 3))}
              inputMode="numeric"
              className="bg-[#0d0d0d] border-[#242218] rounded-xl h-10"
            />
          </div>
          <div className="space-y-1.5">
            <Label className="text-[10px] tracking-[.18em] text-[#8f897a]">OBSERVAÇÃO (OPCIONAL)</Label>
            <Input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Ex.: venda p/ João da Informática"
              className="bg-[#0d0d0d] border-[#242218] rounded-xl h-10"
            />
          </div>
        </div>
        <Button
          onClick={generate}
          disabled={busy}
          className="w-full mt-4 h-11 rounded-xl bg-gradient-to-b from-[#e7c94f] to-[#b8912a] text-[#080808] font-bold tracking-[.08em] hover:brightness-110"
        >
          {busy ? 'GERANDO…' : 'GERAR CHAVES'}
        </Button>

        {fresh.length > 0 && (
          <div className="mt-4 rounded-xl border border-[rgba(212,175,55,.45)] bg-[rgba(212,175,55,.06)] p-3.5">
            <div className="flex items-center justify-between mb-2">
              <span className="text-[10px] tracking-[.2em] text-[#d4af37]">CHAVES GERADAS AGORA</span>
              <button
                onClick={() => {
                  copyToClipboard(fresh.join('\n'))
                  toast({ title: 'Chaves copiadas ✔' })
                }}
                className="text-[10px] tracking-[.1em] text-[#d4af37] underline underline-offset-2"
              >
                COPIAR TODAS
              </button>
            </div>
            <div className="font-mono text-[13px] text-[#ece7dc] space-y-1">
              {fresh.map((k) => (
                <div key={k} className="select-all">
                  {k}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      <SectionTitle>TODAS AS CHAVES ({list.length})</SectionTitle>
      {list.length === 0 ? (
        <p className="text-[#8f897a] text-[13px] border border-dashed border-[#242218] rounded-xl p-6 text-center">
          Nenhuma chave gerada ainda.
        </p>
      ) : (
        <div className="space-y-1.5">
          {list.map((k) => (
            <div key={k.id} className="flex items-center gap-3 rounded-xl border border-[#1e1e1e] bg-[#0d0d0d] px-3.5 py-2.5 flex-wrap">
              <button
                onClick={() => {
                  copyToClipboard(k.key)
                  toast({ title: 'Chave copiada ✔' })
                }}
                className="font-mono text-[13px] text-[#d4af37] hover:underline text-left"
                title="Copiar chave"
              >
                {k.key} ⧉
              </button>
              <span className="text-[10px] tracking-[.1em] text-[#8f897a] border border-[#242218] rounded-full px-2 py-0.5">
                {k.days == null ? 'VITALÍCIO' : k.days === 365 ? '1 ANO' : `${k.days} DIAS`}
              </span>
              {k.usedBy ? (
                <span className="text-[11px] text-[#8fd48f]">
                  usada por {k.usedBy} em {fmtDT(k.usedAt)}
                </span>
              ) : (
                <span className="text-[11px] text-[#8f897a]">disponível</span>
              )}
              {k.note && <span className="text-[11px] text-[#5d594e] truncate flex-1 min-w-[120px]">· {k.note}</span>}
              <span className="text-[10.5px] text-[#3f3c34] ml-auto">{fmtDT(k.createdAt)}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
