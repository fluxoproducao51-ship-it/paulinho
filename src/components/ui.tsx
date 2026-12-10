import { useEffect, useState, useSyncExternalStore, type ReactNode, type ButtonHTMLAttributes, type InputHTMLAttributes } from 'react'
import type { Situacao } from '../lib/calc'
import { paraCampo, parseNumero } from '../lib/format'

export function cx(...c: (string | false | null | undefined)[]) {
  return c.filter(Boolean).join(' ')
}

// ---------------------------------------------------------------------
export function Card({ children, className, titulo, acao }: { children: ReactNode; className?: string; titulo?: ReactNode; acao?: ReactNode }) {
  return (
    <section className={cx('rounded-2xl border border-linha bg-superficie p-4 shadow-sm', className)}>
      {(titulo || acao) && (
        <div className="mb-3 flex items-center justify-between gap-2">
          {titulo && <h2 className="text-sm font-semibold uppercase tracking-wide text-suave">{titulo}</h2>}
          {acao}
        </div>
      )}
      {children}
    </section>
  )
}

// ---------------------------------------------------------------------
type Variante = 'primario' | 'secundario' | 'perigo' | 'fantasma'
export function Botao({ variante = 'primario', className, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { variante?: Variante }) {
  const v: Record<Variante, string> = {
    primario: 'bg-brasa text-white active:bg-brasa-forte disabled:opacity-50',
    secundario: 'bg-superficie-2 text-texto border border-linha active:brightness-95 disabled:opacity-50',
    perigo: 'bg-transparent text-vermelho border border-vermelho/40 active:bg-vermelho/10',
    fantasma: 'bg-transparent text-brasa active:bg-brasa/10',
  }
  return (
    <button
      type="button"
      {...p}
      className={cx('inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 font-semibold transition select-none', v[variante], className)}
    />
  )
}

// ---------------------------------------------------------------------
const CORES: Record<Situacao, string> = {
  Acabou: 'bg-vermelho text-white',
  'Repor hoje': 'bg-laranja text-white',
  'Repor logo': 'bg-amarelo/20 text-amarelo border border-amarelo/50',
  OK: 'bg-verde/15 text-verde border border-verde/40',
}
export function Badge({ situacao }: { situacao: Situacao }) {
  return <span className={cx('inline-block whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-bold', CORES[situacao])}>{situacao}</span>
}

// ---------------------------------------------------------------------
export function Campo({ rotulo, dica, children }: { rotulo: string; dica?: ReactNode; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-sm font-medium text-suave">{rotulo}</span>
      {children}
      {dica && <span className="mt-1 block text-xs text-suave">{dica}</span>}
    </label>
  )
}

export const classeInput =
  'w-full min-h-11 rounded-xl border border-linha bg-superficie px-3 py-2 text-base text-texto outline-none focus:border-brasa focus:ring-2 focus:ring-brasa/20'

export function Input(p: InputHTMLAttributes<HTMLInputElement>) {
  return <input {...p} className={cx(classeInput, p.className)} />
}

/**
 * Campo numérico que aceita vírgula. Mantém o texto digitado e avisa o valor numérico
 * (ou null quando vazio/ inválido).
 */
export function NumeroInput({
  valor,
  onValor,
  casas = 2,
  prefixo,
  inteiro,
  ...p
}: Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'> & {
  valor: number | null
  onValor: (n: number | null) => void
  casas?: number
  prefixo?: string
  inteiro?: boolean
}) {
  const fmt = (v: number | null) => (v === null ? '' : inteiro ? String(v) : paraCampo(v, casas))
  const [texto, setTexto] = useState(() => fmt(valor))
  // valor mudou de fora (ex.: sugestão automática): reescreve o texto
  useEffect(() => {
    const a = parseNumero(texto)
    const atual = Number.isNaN(a) ? null : a
    const igual = atual === null ? valor === null : valor !== null && Math.abs(atual - valor) < 1e-9
    if (!igual) setTexto(fmt(valor))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [valor])
  return (
    <div className="relative">
      {prefixo && <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-suave">{prefixo}</span>}
      <input
        inputMode={inteiro ? 'numeric' : 'decimal'}
        {...p}
        value={texto}
        onChange={(e) => {
          setTexto(e.target.value)
          const n = parseNumero(e.target.value)
          onValor(Number.isNaN(n) ? null : n)
        }}
        className={cx(classeInput, 'num', prefixo && 'pl-10', p.className)}
      />
    </div>
  )
}

// ---------------------------------------------------------------------
export function Folha({ aberta, onFechar, titulo, children }: { aberta: boolean; onFechar: () => void; titulo: string; children: ReactNode }) {
  useEffect(() => {
    if (!aberta) return
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && onFechar()
    document.addEventListener('keydown', esc)
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', esc)
      document.body.style.overflow = ''
    }
  }, [aberta, onFechar])
  if (!aberta) return null
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center" role="dialog" aria-modal="true" aria-label={titulo}>
      <div className="absolute inset-0 bg-black/50" onClick={onFechar} />
      <div className="relative max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-fundo p-4 pb-safe shadow-2xl sm:rounded-3xl">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-lg font-bold">{titulo}</h2>
          <button type="button" onClick={onFechar} className="grid size-11 place-items-center rounded-full text-2xl text-suave active:bg-superficie-2" aria-label="Fechar">
            ×
          </button>
        </div>
        {children}
        <div className="h-4" />
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------
// Toast
// ---------------------------------------------------------------------
interface ToastMsg {
  id: number
  texto: string
  acao?: { rotulo: string; fn: () => void }
}
let toasts: ToastMsg[] = []
const ouvintesToast = new Set<() => void>()
let seq = 0
export function toast(texto: string, acao?: ToastMsg['acao'], ms = 3000) {
  const t = { id: ++seq, texto, acao }
  toasts = [...toasts.slice(-2), t]
  ouvintesToast.forEach((f) => f())
  setTimeout(() => {
    toasts = toasts.filter((x) => x.id !== t.id)
    ouvintesToast.forEach((f) => f())
  }, ms)
}
export function Toasts() {
  const lista = useSyncExternalStore(
    (f) => {
      ouvintesToast.add(f)
      return () => ouvintesToast.delete(f)
    },
    () => toasts,
  )
  return (
    <div className="pointer-events-none fixed inset-x-0 top-[calc(3.5rem+env(safe-area-inset-top))] z-[60] flex flex-col items-center gap-2 px-4">
      {lista.map((t) => (
        <div key={t.id} className="pointer-events-auto flex max-w-md items-center gap-3 rounded-xl bg-carvao px-4 py-3 text-sm text-white shadow-lg dark:bg-superficie-2 dark:text-texto">
          <span>{t.texto}</span>
          {t.acao && (
            <button
              type="button"
              className="min-h-9 rounded-lg px-2 font-bold text-laranja"
              onClick={() => {
                t.acao!.fn()
                toasts = toasts.filter((x) => x.id !== t.id)
                ouvintesToast.forEach((f) => f())
              }}
            >
              {t.acao.rotulo}
            </button>
          )}
        </div>
      ))}
    </div>
  )
}

// ---------------------------------------------------------------------
export function Topo({ titulo, voltar, direita }: { titulo: ReactNode; voltar?: () => void; direita?: ReactNode }) {
  return (
    <div className="mb-4 flex min-h-11 items-center gap-2">
      {voltar && (
        <button type="button" onClick={voltar} className="-ml-2 grid size-11 place-items-center rounded-full text-2xl active:bg-superficie-2" aria-label="Voltar">
          ‹
        </button>
      )}
      <h1 className="flex-1 text-2xl font-extrabold tracking-tight">{titulo}</h1>
      {direita}
    </div>
  )
}

export function Linha({ rotulo, valor, destaque }: { rotulo: ReactNode; valor: ReactNode; destaque?: boolean }) {
  return (
    <div className={cx('flex items-baseline justify-between gap-3 py-1.5', destaque && 'font-bold')}>
      <span className="text-suave">{rotulo}</span>
      <span className="num text-right">{valor}</span>
    </div>
  )
}

export function Vazio({ children }: { children: ReactNode }) {
  return <p className="py-8 text-center text-suave">{children}</p>
}

export function confirmar(msg: string): boolean {
  return window.confirm(msg)
}
