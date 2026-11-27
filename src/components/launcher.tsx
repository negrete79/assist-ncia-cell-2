'use client'

import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'

const DIAMOND = (
  <svg width="46" height="46" viewBox="0 0 72 72" aria-hidden="true">
    <path d="M36 4 68 36 36 68 4 36Z" fill="#080808" stroke="#d4af37" strokeWidth="3" />
    <path d="M36 16 56 36 36 56 16 36Z" fill="none" stroke="#d4af37" strokeWidth="1.4" />
    <text x="36" y="48" fontFamily="Georgia,serif" fontSize="30" fontWeight="bold" fill="#d4af37" textAnchor="middle">N</text>
  </svg>
)

type PubInfo = { price: number; trialDays: number; mpMode: 'demo' | 'test' | 'prod'; product: string }

const MP_BADGE: Record<string, { t: string; cls: string }> = {
  demo: { t: 'MODO DEMO — QR DE TESTE', cls: 'text-[#e8a44c] border-[rgba(232,164,76,.5)] bg-[rgba(232,164,76,.08)]' },
  test: { t: 'MERCADO PAGO — SANDBOX (TESTE)', cls: 'text-[#7fb8e8] border-[rgba(127,184,232,.45)] bg-[rgba(127,184,232,.08)]' },
  prod: { t: 'MERCADO PAGO — PRODUÇÃO', cls: 'text-[#8fd48f] border-[rgba(143,212,143,.5)] bg-[rgba(143,212,143,.08)]' },
}

function CardDoor(props: {
  title: string
  desc: string
  cta: string
  icon: string
  onClick?: () => void
  href?: string
  primary?: boolean
}) {
  return (
    <div
      className={`rounded-2xl border p-5 flex flex-col items-start gap-2 transition-transform active:scale-[.985] hover:-translate-y-0.5 ${
        props.primary
          ? 'border-[rgba(212,175,55,.55)] bg-gradient-to-br from-[#15130c] to-[#0c0b07]'
          : 'border-[#1e1e1e] bg-gradient-to-br from-[#121212] to-[#0d0d0d]'
      }`}
    >
      <span className="text-2xl" aria-hidden="true">{props.icon}</span>
      <h2
        className="text-[#d4af37] text-[15px] tracking-[.14em] font-semibold"
        style={{ fontFamily: 'var(--font-cinzel), Georgia, serif' }}
      >
        {props.title}
      </h2>
      <p className="text-[#8f897a] text-[13px] leading-relaxed">{props.desc}</p>
      {props.href ? (
        <a href={props.href} target="_blank" rel="noreferrer" className="w-full mt-2">
          <Button className="w-full rounded-xl bg-gradient-to-b from-[#e7c94f] to-[#b8912a] text-[#080808] font-semibold tracking-wider hover:brightness-110">
            {props.cta}
          </Button>
        </a>
      ) : (
        <Button
          onClick={props.onClick}
          className={`w-full mt-2 rounded-xl font-semibold tracking-wider ${
            props.primary
              ? 'bg-gradient-to-b from-[#e7c94f] to-[#b8912a] text-[#080808] hover:brightness-110'
              : 'bg-transparent border border-[#2e2a1f] text-[#d4af37] hover:bg-[rgba(212,175,55,.08)]'
          }`}
        >
          {props.cta}
        </Button>
      )}
    </div>
  )
}

export default function Launcher() {
  const [info, setInfo] = useState<PubInfo | null>(null)

  useEffect(() => {
    fetch('/api/lic/pubinfo', { cache: 'no-store' })
      .then((r) => r.json())
      .then(setInfo)
      .catch(() => {})
  }, [])

  const money = (v: number) => 'R$ ' + v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  const badge = info ? MP_BADGE[info.mpMode] : null

  return (
    <div className="min-h-screen flex flex-col bg-[#080808]">
      <div
        className="h-[2px] w-full"
        style={{ background: 'linear-gradient(90deg,transparent,rgba(212,175,55,.5),transparent)' }}
      />
      <main className="flex-1 w-full max-w-[620px] mx-auto px-4 pt-8 pb-10">
        {/* marca */}
        <header className="flex flex-col items-center text-center gap-2 mb-8">
          {DIAMOND}
          <h1
            className="text-[#d4af37] text-[22px] tracking-[.3em] mr-[-.3em] font-bold"
            style={{ fontFamily: 'var(--font-cinzel), Georgia, serif' }}
          >
            NEGRET&apos;S
          </h1>
          <p className="text-[#8f897a] text-[10px] tracking-[.34em]">SISTEMA COMERCIAL · LICENCIADORA</p>
          {badge && (
            <span className={`mt-2 inline-block text-[10px] tracking-[.14em] px-3 py-1 rounded-full border ${badge.cls}`}>
              {badge.t}
            </span>
          )}
        </header>

        {/* portais */}
        <div className="grid gap-4">
          <CardDoor
            primary
            icon="📱"
            title="ABRIR O SISTEMA"
            desc="Painel do lojista: ordens de serviço, bancada, caixa/PDV, estoque, clientes, financeiro e rastreio ao vivo. Funciona offline e como aplicativo instalado."
            cta="ABRIR SISTEMA"
            href="/app.html"
          />
          <CardDoor
            icon="🛡"
            title="PAINEL ADMINISTRATIVO"
            desc="Área do dono do sistema: lojas e trials, ativação manual (30/60/90 dias, 1 ano ou vitalício), pagamentos Pix, chaves avulsas, CSV e configurações do Mercado Pago."
            cta="ENTRAR NO PAINEL"
            onClick={() => {
              window.location.hash = '#/admin'
            }}
          />
          <CardDoor
            icon="🔎"
            title="RASTREIO DO CLIENTE"
            desc="Página pública onde o cliente acompanha o reparo do aparelho em tempo real (abre pelo link da OS com hash)."
            cta="ABRIR RASTREIO"
            href="/track.html"
          />
        </div>

        {/* como funciona */}
        <section className="mt-8 rounded-2xl border border-[#1e1e1e] bg-[#0e0e0e] p-5">
          <h3
            className="text-[#d4af37] text-[12px] tracking-[.22em] mb-4 flex items-center gap-3"
            style={{ fontFamily: 'var(--font-cinzel), Georgia, serif' }}
          >
            COMO FUNCIONA A COBRANÇA
            <span className="flex-1 h-px bg-gradient-to-r from-[rgba(212,175,55,.4)] to-transparent" />
          </h3>
          <ol className="space-y-3 text-[13.5px] text-[#cfc9b8]">
            <li className="flex gap-3">
              <span className="shrink-0 w-6 h-6 rounded-full border border-[#333] flex items-center justify-center text-[11px] text-[#8f897a]">1</span>
              Loja instala e usa <b className="text-[#ece7dc]">grátis por {info ? info.trialDays : 30} dias</b> — contados por aparelho + WhatsApp, no servidor.
            </li>
            <li className="flex gap-3">
              <span className="shrink-0 w-6 h-6 rounded-full border border-[#333] flex items-center justify-center text-[11px] text-[#8f897a]">2</span>
              Ao vencer, o app mostra a tela de ativação com <b className="text-[#ece7dc]">Pix QR Code {info ? money(info.price) : 'R$ 147,00'}/mês</b> (Mercado Pago).
            </li>
            <li className="flex gap-3">
              <span className="shrink-0 w-6 h-6 rounded-full border border-[#333] flex items-center justify-center text-[11px] text-[#8f897a]">3</span>
              Pagou? A licença <b className="text-[#ece7dc]">renova na hora</b> — automático pelo webhook do Mercado Pago.
            </li>
          </ol>
        </section>

        <footer className="mt-8 text-center text-[#5d594e] text-[10.5px] tracking-[.18em]">
          NEGRET&apos;S · ASSISTÊNCIA TÉCNICA &amp; VENDAS · CAMADA COMERCIAL v1.0
        </footer>
      </main>
    </div>
  )
}
