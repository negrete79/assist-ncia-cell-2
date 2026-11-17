'use client'

import { useCallback, useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useToast } from '@/hooks/use-toast'
import { api, money, SectionTitle, copyToClipboard } from './shared'

/* ===================== CONFIGURAÇÕES do sistema comercial ===================== */

type Cfg = {
  price: number
  trialDays: number
  suporteZap: string
  mpMode: 'demo' | 'test' | 'prod'
  tokenSet: boolean
  tokenMasked: string | null
  webhookUrl: string
}

const MP_MODE_BADGE: Record<string, { l: string; c: string }> = {
  demo: { l: 'MODO DEMO — QR DE TESTE (sem token)', c: 'text-[#e8a44c] border-[rgba(232,164,76,.5)] bg-[rgba(232,164,76,.08)]' },
  test: { l: 'SANDBOX — TOKEN DE TESTE', c: 'text-[#7fb8e8] border-[rgba(127,184,232,.45)] bg-[rgba(127,184,232,.08)]' },
  prod: { l: 'PRODUÇÃO — PIX REAL', c: 'text-[#8fd48f] border-[rgba(143,212,143,.5)] bg-[rgba(143,212,143,.08)]' },
}

export default function ConfigView() {
  const { toast } = useToast()
  const [cfg, setCfg] = useState<Cfg | null>(null)
  const [price, setPrice] = useState('')
  const [trialDays, setTrialDays] = useState('')
  const [suporteZap, setSuporteZap] = useState('')
  const [token, setToken] = useState('')
  const [curPass, setCurPass] = useState('')
  const [nextPass, setNextPass] = useState('')
  const [repPass, setRepPass] = useState('')
  const [busy, setBusy] = useState('')

  const load = useCallback(() => {
    api<Cfg>('/api/admin/settings')
      .then((j) => {
        setCfg(j)
        setPrice(j.price.toFixed(2).replace('.', ','))
        setTrialDays(String(j.trialDays))
        setSuporteZap(j.suporteZap || '')
      })
      .catch((e) => toast({ title: 'Erro', description: e.message, variant: 'destructive' }))
  }, [toast])

  useEffect(() => {
    load()
  }, [load])

  const saveBilling = async () => {
    setBusy('billing')
    try {
      await api('/api/admin/settings', {
        method: 'PATCH',
        body: JSON.stringify({
          price: parseFloat(price.replace(',', '.')),
          trialDays: parseInt(trialDays, 10),
          suporteZap,
        }),
      })
      toast({
        title: 'Cobrança atualizada ✔',
        description: `R$ ${price}/mês · trial ${trialDays} dias · suporte ${suporteZap}.`,
      })
      load()
    } catch (e) {
      toast({ title: 'Erro', description: e instanceof Error ? e.message : '', variant: 'destructive' })
    } finally {
      setBusy('')
    }
  }

  const saveToken = async () => {
    setBusy('token')
    try {
      const j = await api<{ mpMode: string }>('/api/admin/settings', {
        method: 'PATCH',
        body: JSON.stringify({ mpToken: token.trim() || null }),
      })
      setToken('')
      toast({
        title: 'Token salvo e validado ✔',
        description: j.mpMode === 'test' ? 'Modo SANDBOX — QR de teste do Mercado Pago.' : 'Modo PRODUÇÃO — Pix real ativo!',
      })
      load()
    } catch (e) {
      toast({ title: 'Token recusado', description: e instanceof Error ? e.message : '', variant: 'destructive' })
    } finally {
      setBusy('')
    }
  }

  const clearToken = async () => {
    setBusy('token')
    try {
      await api('/api/admin/settings', { method: 'PATCH', body: JSON.stringify({ mpToken: null }) })
      toast({ title: 'Token removido — voltou para MODO DEMO' })
      load()
    } finally {
      setBusy('')
    }
  }

  const changePass = async () => {
    if (nextPass !== repPass) {
      toast({ title: 'As duas senhas novas não conferem', variant: 'destructive' })
      return
    }
    setBusy('pass')
    try {
      await api('/api/admin/settings', {
        method: 'PATCH',
        body: JSON.stringify({ currentPass: curPass, nextPass }),
      })
      toast({ title: 'Senha alterada ✔', description: 'Use a nova senha no próximo login.' })
      setCurPass(''); setNextPass(''); setRepPass('')
    } catch (e) {
      toast({ title: 'Erro', description: e instanceof Error ? e.message : '', variant: 'destructive' })
    } finally {
      setBusy('')
    }
  }

  const badge = cfg ? MP_MODE_BADGE[cfg.mpMode] : null

  return (
    <div className="max-w-[620px]">
      {/* COBRANÇA */}
      <SectionTitle>COBRANÇA</SectionTitle>
      <div className="rounded-2xl border border-[#1e1e1e] bg-[#0e0e0e] p-4 space-y-3">
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label className="text-[10px] tracking-[.18em] text-[#8f897a]">MENSALIDADE (R$/MÊS)</Label>
            <Input
              value={price}
              onChange={(e) => setPrice(e.target.value.replace(/[^\d,.]/g, ''))}
              inputMode="decimal"
              className="bg-[#0d0d0d] border-[#242218] rounded-xl h-10"
            />
          </div>
          <div className="space-y-1.5">
            <Label className="text-[10px] tracking-[.18em] text-[#8f897a]">TRIAL GRÁTIS (DIAS)</Label>
            <Input
              value={trialDays}
              onChange={(e) => setTrialDays(e.target.value.replace(/\D/g, '').slice(0, 3))}
              inputMode="numeric"
              className="bg-[#0d0d0d] border-[#242218] rounded-xl h-10"
            />
          </div>
        </div>
        <div className="space-y-1.5">
          <Label className="text-[10px] tracking-[.18em] text-[#8f897a]">
            WHATSAPP DE SUPORTE (REATIVAÇÃO — COM PAÍS E DDD, SÓ NÚMEROS)
          </Label>
          <Input
            value={suporteZap}
            onChange={(e) => setSuporteZap(e.target.value.replace(/\D/g, '').slice(0, 15))}
            inputMode="numeric"
            placeholder="5531982517147"
            className="bg-[#0d0d0d] border-[#242218] rounded-xl h-10 font-mono text-[12px]"
          />
          <p className="text-[11.5px] text-[#8f897a]">
            Aparece no botão de reativação da tela de bloqueio. A mensagem já sai preenchida com o nome da loja,
            o código de licença (NEG-XXXX) e o Device ID do cliente.
          </p>
        </div>
        <p className="text-[11.5px] text-[#8f897a]">
          Modelo atual: trial de {cfg?.trialDays ?? '—'} dias + mensalidade de{' '}
          <b className="text-[#d4af37]">{cfg ? money(cfg.price) : '—'}</b>. Quem não paga, bloqueia no dia seguinte ao
          vencimento (seus dados ficam salvos).
        </p>
        <Button
          onClick={saveBilling}
          disabled={busy === 'billing'}
          className="h-10 rounded-xl bg-gradient-to-b from-[#e7c94f] to-[#b8912a] text-[#080808] font-bold text-[12px]"
        >
          {busy === 'billing' ? 'SALVANDO…' : 'SALVAR COBRANÇA'}
        </Button>
      </div>

      {/* MERCADO PAGO */}
      <SectionTitle>MERCADO PAGO — PIX</SectionTitle>
      <div className="rounded-2xl border border-[#1e1e1e] bg-[#0e0e0e] p-4 space-y-3">
        {badge && (
          <span className={`inline-block text-[10px] tracking-[.14em] px-3 py-1.5 rounded-full border ${badge.c}`}>{badge.l}</span>
        )}
        <div className="space-y-1.5">
          <Label className="text-[10px] tracking-[.18em] text-[#8f897a]">
            ACCESS TOKEN {cfg?.tokenMasked ? `— ATUAL: ${cfg.tokenMasked}` : '— NENHUM TOKEN SALVO'}
          </Label>
          <Input
            type="password"
            value={token}
            onChange={(e) => setToken(e.target.value)}
            placeholder="TEST-… (teste) ou APP_USR-… (produção)"
            className="bg-[#0d0d0d] border-[#242218] rounded-xl h-10 font-mono text-[12px]"
            autoComplete="off"
          />
          <p className="text-[11.5px] text-[#8f897a] leading-relaxed">
            Pegue em <b className="text-[#cfc9b8]">mercadopago.com.br → Sua integração → Detalhes da aplicação → Produção →
            Access token</b>. Cole aqui e o sistema valida na hora. O token fica salvo <b className="text-[#cfc9b8]">criptografado</b> no
            servidor. Com token de teste, os QRs são de homologação (sandbox); com APP_USR-, o Pix é real.
          </p>
        </div>
        <div className="flex gap-2 flex-wrap">
          <Button
            onClick={saveToken}
            disabled={busy === 'token' || !token.trim()}
            className="h-10 rounded-xl bg-gradient-to-b from-[#e7c94f] to-[#b8912a] text-[#080808] font-bold text-[12px]"
          >
            {busy === 'token' ? 'VALIDANDO…' : 'SALVAR TOKEN'}
          </Button>
          {cfg?.tokenSet && (
            <Button
              onClick={clearToken}
              disabled={busy === 'token'}
              variant="ghost"
              className="h-10 rounded-xl border border-[rgba(224,112,112,.4)] text-[#e07070] text-[12px]"
            >
              REMOVER TOKEN (VOLTAR AO DEMO)
            </Button>
          )}
        </div>

        <div className="rounded-xl border border-[#242218] bg-[#0b0b0b] p-3 space-y-1.5">
          <div className="text-[10px] tracking-[.18em] text-[#8f897a]">WEBHOOK (URL DE NOTIFICAÇÃO DO MP)</div>
          <div className="flex items-center gap-2">
            <code className="flex-1 min-w-0 text-[11px] text-[#b6b0a0] bg-[#080808] border border-[#1c1c1c] rounded-lg px-2.5 py-2 break-all">
              {cfg?.webhookUrl || '—'}
            </code>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                copyToClipboard(cfg?.webhookUrl || '')
                toast({ title: 'URL copiada ✔' })
              }}
              className="h-9 rounded-lg border border-[#26241d] text-[#b6b0a0] text-[10.5px]"
            >
              COPIAR
            </Button>
          </div>
          <p className="text-[11px] text-[#8f897a] leading-relaxed">
            Cadastre no painel do Mercado Pago: <b className="text-[#cfc9b8]">Sua integração → Webhooks → Notificação de
            pagamento</b>. Assim o pagamento aprovado ativa a licença automaticamente (sem depender do botão VERIFICAR).
          </p>
        </div>
      </div>

      {/* SEGURANÇA */}
      <SectionTitle>SEGURANÇA</SectionTitle>
      <div className="rounded-2xl border border-[#1e1e1e] bg-[#0e0e0e] p-4 space-y-3">
        <div className="grid gap-3">
          <div className="space-y-1.5">
            <Label className="text-[10px] tracking-[.18em] text-[#8f897a]">SENHA ATUAL</Label>
            <Input
              type="password"
              value={curPass}
              onChange={(e) => setCurPass(e.target.value)}
              className="bg-[#0d0d0d] border-[#242218] rounded-xl h-10"
              autoComplete="current-password"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label className="text-[10px] tracking-[.18em] text-[#8f897a]">NOVA SENHA</Label>
              <Input
                type="password"
                value={nextPass}
                onChange={(e) => setNextPass(e.target.value)}
                className="bg-[#0d0d0d] border-[#242218] rounded-xl h-10"
                autoComplete="new-password"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-[10px] tracking-[.18em] text-[#8f897a]">REPETIR NOVA SENHA</Label>
              <Input
                type="password"
                value={repPass}
                onChange={(e) => setRepPass(e.target.value)}
                className="bg-[#0d0d0d] border-[#242218] rounded-xl h-10"
                autoComplete="new-password"
              />
            </div>
          </div>
        </div>
        <Button
          onClick={changePass}
          disabled={busy === 'pass' || !curPass || !nextPass}
          className="h-10 rounded-xl bg-gradient-to-b from-[#e7c94f] to-[#b8912a] text-[#080808] font-bold text-[12px]"
        >
          {busy === 'pass' ? 'TROCANDO…' : 'TROCAR SENHA'}
        </Button>
      </div>

      {/* DADOS */}
      <SectionTitle>EXPORTAR DADOS</SectionTitle>
      <div className="rounded-2xl border border-[#1e1e1e] bg-[#0e0e0e] p-4 flex gap-2 flex-wrap">
        <a href="/api/admin/export?type=stores">
          <Button className="h-10 rounded-xl bg-gradient-to-b from-[#e7c94f] to-[#b8912a] text-[#080808] font-bold text-[12px]">
            LOJAS (CSV)
          </Button>
        </a>
        <a href="/api/admin/export?type=payments">
          <Button
            variant="ghost"
            className="h-10 rounded-xl border border-[#2e2a1f] text-[#d4af37] text-[12px]"
          >
            PAGAMENTOS (CSV)
          </Button>
        </a>
      </div>

      {/* SOBRE */}
      <SectionTitle>SOBRE</SectionTitle>
      <div className="rounded-2xl border border-[#1e1e1e] bg-[#0e0e0e] p-4 text-[12.5px] text-[#8f897a] space-y-1.5">
        <p>
          <b className="text-[#cfc9b8]">NEGRET&apos;S — Camada Comercial v1.0</b> · trial por aparelho + WhatsApp ·
          bloqueio total ao vencer · Pix QR via API Mercado Pago · chaves avulsas · ativação manual 30/60/90/1 ano/vitalício.
        </p>
        <p>
          O app do lojista continua em <a href="/app.html" target="_blank" rel="noreferrer" className="text-[#d4af37] underline underline-offset-2">/app.html</a> —
          nenhuma lógica original foi alterada; a licença é uma camada externa.
        </p>
      </div>
    </div>
  )
}
