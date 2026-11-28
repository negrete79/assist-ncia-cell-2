'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { useToast } from '@/hooks/use-toast'
import { api, money, SectionTitle, copyToClipboard } from './shared'

/* ===================== CONFIGURAÇÕES do sistema comercial ===================== */

type Banner = { id: string; titulo: string; msg: string; img: string; link: string; on: boolean }

type Cfg = {
  price: number
  trialDays: number
  suporteZap: string
  mpMode: 'demo' | 'test' | 'prod'
  tokenSet: boolean
  tokenMasked: string | null
  webhookUrl: string
  promo: { on: boolean; titulo: string; msg: string }
  banners: Banner[]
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
  const [banners, setBanners] = useState<Banner[]>([])
  const [editId, setEditId] = useState('') // '' = form fechado · 'novo' = adicionando · id = editando
  const [fT, setFT] = useState('')
  const [fM, setFM] = useState('')
  const [fL, setFL] = useState('')
  const [fImg, setFImg] = useState('')
  const [fNotify, setFNotify] = useState(false)
  const [delId, setDelId] = useState('')
  const [imgBusy, setImgBusy] = useState(false)
  const imgInputRef = useRef<HTMLInputElement>(null)

  const load = useCallback(() => {
    api<Cfg>('/api/admin/settings')
      .then((j) => {
        setCfg(j)
        setPrice(j.price.toFixed(2).replace('.', ','))
        setTrialDays(String(j.trialDays))
        setSuporteZap(j.suporteZap || '')
        setBanners(Array.isArray(j.banners) ? j.banners : [])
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

  /* ------------------ banners de promoção: add · editar · excluir ------------------ */

  const saveBanners = async (next: Banner[]) => {
    setBusy('promo')
    try {
      await api('/api/admin/settings', {
        method: 'PATCH',
        body: JSON.stringify({ banners: next }),
      })
      setBanners(next)
      toast({
        title: 'Banners atualizados ✔',
        description: next.some((b) => b.on)
          ? next.filter((b) => b.on).length + ' cartaz(es) no ar no painel das lojas.'
          : 'Nenhum cartaz no ar agora.',
      })
    } catch (e) {
      toast({ title: 'Erro', description: e instanceof Error ? e.message : '', variant: 'destructive' })
    } finally {
      setBusy('')
    }
  }

  const openAdd = () => {
    setEditId('novo'); setFT(''); setFM(''); setFL(''); setFImg(''); setFNotify(false); setDelId('')
  }

  const openEdit = (b: Banner) => {
    setEditId(b.id); setFT(b.titulo); setFM(b.msg); setFL(b.link || ''); setFImg(b.img || ''); setFNotify(false); setDelId('')
  }

  const salvarBanner = async () => {
    if (!fT.trim() && !fImg) {
      toast({ title: 'Escreva um título ou escolha uma imagem', variant: 'destructive' })
      return
    }
    const b: Banner = {
      id: editId === 'novo' ? 'b' + Date.now().toString(36) : editId,
      titulo: fT.trim(),
      msg: fM.trim(),
      img: fImg,
      link: fL.trim(),
      on: true,
    }
    const next = editId === 'novo' ? [...banners, b] : banners.map((x) => (x.id === editId ? b : x))
    await saveBanners(next)
    setEditId('')
    if (fNotify) {
      await notificarBanner({
        titulo: b.titulo || '✦ PROMOÇÃO ✦',
        msg: b.msg,
        link: b.link,
      })
    }
  }

  const excluirBanner = async (b: Banner) => {
    if (delId !== b.id) {
      setDelId(b.id)
      setTimeout(() => setDelId((cur) => (cur === b.id ? '' : cur)), 4000)
      return
    }
    setDelId('')
    await saveBanners(banners.filter((x) => x.id !== b.id))
  }

  const togBanner = async (b: Banner) => {
    await saveBanners(banners.map((x) => (x.id === b.id ? { ...x, on: !x.on } : x)))
  }

  /* notificação push: o aviso chega no celular das lojas (v1.9.8.10) */
  const notificarBanner = async (n: { titulo: string; msg?: string; link?: string }) => {
    setBusy('push')
    try {
      const r = await api<{ sent: number; removed: number }>('/api/admin/push-broadcast', {
        method: 'POST',
        body: JSON.stringify({ titulo: n.titulo, msg: n.msg || '', link: n.link || '' }),
      })
      toast({
        title: 'Notificação enviada ✔',
        description: r.sent > 0
          ? `${r.sent} aparelho(s) de loja receberam o aviso${r.removed ? ` · ${r.removed} cadastro(s) vencido(s) limpo(s)` : ''}.`
          : 'Nenhum aparelho inscrito ainda — as lojas precisam tocar no 🔔 RECEBER AVISOS no painel do app.',
      })
    } catch (e) {
      toast({ title: 'Erro', description: e instanceof Error ? e.message : '', variant: 'destructive' })
    } finally {
      setBusy('')
    }
  }

  /* imagem PNG: redimensiona pra 800px de largura antes de salvar (carrega rápido nas lojas) */
  const pegarImg = (file: File) => {
    if (!/^image\/(png|jpeg)$/.test(file.type)) {
      toast({ title: 'Use uma imagem PNG (ou JPG)', variant: 'destructive' })
      return
    }
    setImgBusy(true)
    const fr = new FileReader()
    fr.onload = () => {
      const img = new Image()
      img.onload = () => {
        const maxW = 800
        const sc = Math.min(1, maxW / (img.width || maxW))
        const c = document.createElement('canvas')
        c.width = Math.max(1, Math.round((img.width || maxW) * sc))
        c.height = Math.max(1, Math.round((img.height || 200) * sc))
        const cx = c.getContext('2d')
        if (cx) cx.drawImage(img, 0, 0, c.width, c.height)
        setFImg(c.toDataURL('image/png'))
        setImgBusy(false)
        if (file.size > 1.2e6) {
          toast({ title: 'Imagem otimizada ✔', description: 'Redimensionada pra 800px de largura pra carregar rápido.' })
        }
      }
      img.onerror = () => {
        setImgBusy(false)
        toast({ title: 'Não consegui ler a imagem', variant: 'destructive' })
      }
      img.src = String(fr.result)
    }
    fr.onerror = () => {
      setImgBusy(false)
      toast({ title: 'Falha ao abrir o arquivo', variant: 'destructive' })
    }
    fr.readAsDataURL(file)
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

      {/* BANNER DE PROMOÇÃO */}
      <SectionTitle>BANNER DE PROMOÇÃO — TODAS AS LOJAS</SectionTitle>
      <div className="rounded-2xl border border-[#1e1e1e] bg-[#0e0e0e] p-4 space-y-3">
        <p className="text-[11.5px] text-[#8f897a] leading-relaxed">
          Cartazes no topo do PAINEL DO DIA do app de cada loja — visíveis pro cliente no balcão. Título e mensagem
          totalmente livres, imagem PNG opcional, link ao clicar opcional — adicione quantos quiser (até 12),
          ligue/desligue, edite ou exclua. Marque ENVIAR COMO NOTIFICAÇÃO pra o aviso chegar no celular das lojas.
        </p>

        {banners.length === 0 && !editId && (
          <p className="text-[12px] text-[#8f897a]">Nenhum banner ainda — toque em ADICIONAR BANNER pra criar o primeiro.</p>
        )}

        {banners.map((b) => (
          <div key={b.id} className="rounded-xl border border-[#242218] bg-[#0b0b0b] p-3 flex gap-3 items-center">
            {b.img ? (
              <img src={b.img} alt="" className="w-[86px] h-[54px] object-cover rounded-lg border border-[#242218] shrink-0" />
            ) : (
              <div className="w-[86px] h-[54px] rounded-lg border border-[#242218] bg-[#101010] flex items-center justify-center text-[9px] tracking-[.14em] text-[#b8912a] shrink-0">
                TEXTO
              </div>
            )}
            <div className="flex-1 min-w-0">
              <div className="text-[13px] text-[#ece7dc] font-semibold truncate">{b.titulo || '(sem título)'}</div>
              {b.msg && <div className="text-[11px] text-[#8f897a] truncate">{b.msg}</div>}
              <div className="flex gap-1.5 flex-wrap items-center mt-1">
                <span
                  className={
                    'inline-block text-[9px] tracking-[.14em] px-2 py-0.5 rounded-full border ' +
                    (b.on
                      ? 'text-[#8fd48f] border-[rgba(143,212,143,.5)] bg-[rgba(143,212,143,.08)]'
                      : 'text-[#8f897a] border-[#2e2a1f]')
                  }
                >
                  {b.on ? 'NO AR' : 'DESLIGADO'}
                </span>
                {b.img && (
                  <span className="inline-block text-[9px] tracking-[.14em] px-2 py-0.5 rounded-full border border-[rgba(127,184,232,.45)] text-[#7fb8e8]">
                    IMAGEM
                  </span>
                )}
                {b.link && (
                  <span className="inline-block text-[9px] tracking-[.14em] px-2 py-0.5 rounded-full border border-[rgba(212,175,55,.5)] text-[#d4af37]">
                    LINK ↗
                  </span>
                )}
              </div>
            </div>
            <div className="flex flex-col gap-1.5 shrink-0">
              <Button
                size="sm"
                variant="ghost"
                onClick={() => togBanner(b)}
                disabled={busy === 'promo'}
                className="h-7 rounded-lg border border-[#26241d] text-[#8fd48f] text-[10px] px-2"
              >
                {b.on ? 'DESLIGAR' : 'LIGAR'}
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => notificarBanner({ titulo: b.titulo || '✦ PROMOÇÃO ✦', msg: b.msg, link: b.link })}
                disabled={busy === 'push'}
                className="h-7 rounded-lg border border-[#26241d] text-[#7fb8e8] text-[10px] px-2"
              >
                {busy === 'push' ? 'ENVIANDO…' : '🔔 NOTIFICAR'}
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => openEdit(b)}
                disabled={busy === 'promo'}
                className="h-7 rounded-lg border border-[#26241d] text-[#d4af37] text-[10px] px-2"
              >
                EDITAR
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => excluirBanner(b)}
                disabled={busy === 'promo'}
                className={
                  'h-7 rounded-lg border text-[10px] px-2 ' +
                  (delId === b.id
                    ? 'border-[rgba(224,112,112,.7)] bg-[rgba(224,112,112,.12)] text-[#e07070] font-bold'
                    : 'border-[#26241d] text-[#e07070]/80')
                }
              >
                {delId === b.id ? 'CONFIRMAR?' : 'EXCLUIR'}
              </Button>
            </div>
          </div>
        ))}

        {editId === '' && (
          <Button
            onClick={openAdd}
            className="h-10 rounded-xl bg-gradient-to-b from-[#e7c94f] to-[#b8912a] text-[#080808] font-bold text-[12px]"
          >
            + ADICIONAR BANNER
          </Button>
        )}

        {editId !== '' && (
          <div className="rounded-xl border border-[rgba(212,175,55,.4)] bg-[#0b0b0b] p-3 space-y-3">
            <div className="text-[10px] tracking-[.18em] text-[#d4af37]">
              {editId === 'novo' ? '✦ NOVO BANNER' : '✦ EDITANDO BANNER'}
            </div>
            <div className="flex gap-2 flex-wrap">
              {[
                { l: 'BLACK FRIDAY', t: 'BLACK FRIDAY ✦ SÓ HOJE', m: 'Baixou os preços! Descontos em toda a loja — corre que é por tempo limitado.' },
                { l: 'BAIXOU OS PREÇOS', t: 'BAIXOU OS PREÇOS!', m: 'Preços novos na manutenção e nos acessórios — venha conferir!' },
                { l: 'SORTEIO', t: 'SORTEIO ESPECIAL ✦', m: 'Toda compra deste mês concorre a um brinde exclusivo. Pergunte como participar!' },
              ].map((p) => (
                <Button
                  key={p.l}
                  onClick={() => { setFT(p.t); setFM(p.m) }}
                  variant="ghost"
                  className="h-8 rounded-lg border border-[#26241d] text-[#d4af37] text-[10.5px]"
                >
                  {p.l}
                </Button>
              ))}
            </div>
            <div className="space-y-1.5">
              <Label className="text-[10px] tracking-[.18em] text-[#8f897a]">TÍTULO DO BANNER (DESTAQUE)</Label>
              <Input
                value={fT}
                onChange={(e) => setFT(e.target.value.slice(0, 60))}
                placeholder="BLACK FRIDAY ✦ SÓ HOJE"
                className="bg-[#0d0d0d] border-[#242218] rounded-xl h-10"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-[10px] tracking-[.18em] text-[#8f897a]">MENSAGEM (OPCIONAL)</Label>
              <Textarea
                value={fM}
                onChange={(e) => setFM(e.target.value.slice(0, 220))}
                placeholder="Baixou os preços! Descontos em toda a loja…"
                className="bg-[#0d0d0d] border-[#242218] rounded-xl min-h-[70px] text-[13px]"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-[10px] tracking-[.18em] text-[#8f897a]">LINK AO CLICAR (OPCIONAL)</Label>
              <Input
                value={fL}
                onChange={(e) => setFL(e.target.value.slice(0, 300))}
                placeholder="https://wa.me/5531982517147 ou https://instagram.com/…"
                className="bg-[#0d0d0d] border-[#242218] rounded-xl h-10 text-[12px]"
                inputMode="url"
              />
              <p className="text-[11px] text-[#8f897a]">
                Se preencher, o cartaz vira clicável no app da loja e abre este link (ótimo pra WhatsApp da loja,
                catálogo ou Instagram).
              </p>
            </div>
            <div className="space-y-1.5">
              <Label className="text-[10px] tracking-[.18em] text-[#8f897a]">IMAGEM DO BANNER (PNG — OPCIONAL)</Label>
              {fImg && (
                <img src={fImg} alt="Prévia do banner" className="w-full rounded-lg border border-[#242218]" />
              )}
              <div className="flex gap-2 flex-wrap items-center">
                <input
                  ref={imgInputRef}
                  type="file"
                  accept="image/png,image/jpeg"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files && e.target.files[0]
                    if (f) pegarImg(f)
                    e.currentTarget.value = ''
                  }}
                />
                <Button
                  onClick={() => imgInputRef.current?.click()}
                  disabled={imgBusy}
                  variant="ghost"
                  className="h-9 rounded-xl border border-[#26241d] text-[#d4af37] text-[11px]"
                >
                  {imgBusy ? 'PROCESSANDO…' : fImg ? 'TROCAR IMAGEM' : 'ESCOLHER IMAGEM PNG'}
                </Button>
                {fImg && (
                  <Button
                    onClick={() => setFImg('')}
                    variant="ghost"
                    className="h-9 rounded-xl border border-[rgba(224,112,112,.4)] text-[#e07070] text-[11px]"
                  >
                    REMOVER IMAGEM
                  </Button>
                )}
              </div>
              <p className="text-[11px] text-[#8f897a]">
                A imagem é redimensionada pra 800px de largura automaticamente. Sem imagem, o cartaz fica no estilo dourado com o texto.
              </p>
            </div>
            <div className="space-y-1.5">
              <Button
                onClick={() => setFNotify(!fNotify)}
                disabled={busy === 'promo'}
                className={
                  fNotify
                    ? 'h-9 rounded-xl bg-gradient-to-b from-[#8fd48f] to-[#4f9d55] text-[#08130a] font-bold text-[11px]'
                    : 'h-9 rounded-xl border border-[#2e2a1f] text-[#8f897a] text-[11px]'
                }
              >
                {fNotify ? '✓ ENVIAR COMO NOTIFICAÇÃO TAMBÉM' : 'ENVIAR COMO NOTIFICAÇÃO TAMBÉM'}
              </Button>
              <p className="text-[11px] text-[#8f897a]">
                Marcando, ao SALVAR o banner ele também chega como notificação no celular das lojas (inclusive com o
                app fechado). As lojas precisam ter tocado no 🔔 RECEBER AVISOS do painel do app pra se inscrever.
                iPhones: só recebem com o app instalado na tela de início (regra do próprio iOS). Não marcou? O banner
                só aparece dentro do PAINEL DO DIA, como sempre. Depois dá pra reenviar pelo botão 🔔 NOTIFICAR da
                lista.
              </p>
            </div>
            <div className="flex gap-2 flex-wrap">
              <Button
                onClick={salvarBanner}
                disabled={busy === 'promo'}
                className="h-10 rounded-xl bg-gradient-to-b from-[#e7c94f] to-[#b8912a] text-[#080808] font-bold text-[12px]"
              >
                {busy === 'promo' ? 'SALVANDO…' : 'SALVAR BANNER'}
              </Button>
              <Button
                onClick={() => setEditId('')}
                variant="ghost"
                className="h-10 rounded-xl border border-[#2e2a1f] text-[#8f897a] text-[12px]"
              >
                CANCELAR
              </Button>
            </div>
          </div>
        )}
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
