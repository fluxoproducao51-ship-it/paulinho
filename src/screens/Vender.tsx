import { useMemo, useState } from 'react'
import { Botao, NumeroInput, cx, toast } from '../components/ui'
import { useCalculos } from '../lib/useCalculos'
import { ajustarVenda, definirTotaisDoDia, desfazerUltimo, useEstado } from '../lib/store'
import { derivados, saldos, totaisVendas } from '../lib/calc'
import { brl, brlReais, diaSemana, fmtData, hoje } from '../lib/format'
import type { Produto } from '../lib/types'

function somarDias(data: string, n: number) {
  const [a, m, d] = data.split('-').map(Number)
  const t = new Date(Date.UTC(a, m - 1, d + n))
  return t.toISOString().slice(0, 10)
}

function vibrar() {
  try {
    navigator.vibrate?.(12)
  } catch {
    /* sem vibração */
  }
}

export default function Vender() {
  const { dados } = useCalculos()
  const { desfazer } = useEstado()
  const [data, setData] = useState(hoje())
  const [modo, setModo] = useState<'rapido' | 'fechamento'>('rapido')
  const [pulso, setPulso] = useState<{ id: string; n: number } | null>(null)

  const produtos = useMemo(
    () => dados.produtos.filter((p) => p.ativo && p.tipo !== 'Insumo').sort((a, b) => a.ordem - b.ordem),
    [dados.produtos],
  )
  const vendasDia = useMemo(() => dados.vendas.filter((v) => v.data === data), [dados.vendas, data])
  const qtdDia = useMemo(() => {
    const m = new Map<string, number>()
    for (const v of vendasDia) m.set(v.produtoId, (m.get(v.produtoId) ?? 0) + v.quantidade)
    return m
  }, [vendasDia])
  const saldo = useMemo(() => saldos(dados.compras, dados.vendas, dados.produtos), [dados])
  const totais = totaisVendas(vendasDia)
  const ehHoje = data === hoje()

  const tocar = (p: Produto, delta: number) => {
    if (delta < 0 && !(qtdDia.get(p.id) ?? 0)) return
    if (ajustarVenda(p, data, delta)) {
      vibrar()
      setPulso((x) => ({ id: p.id, n: (x?.n ?? 0) + 1 }))
    }
  }

  const ultimo = desfazer[desfazer.length - 1]

  return (
    <div className="pb-40">
      {/* Data */}
      <div className="mb-3 flex items-center gap-2">
        <button type="button" className="grid size-11 place-items-center rounded-full text-2xl active:bg-superficie-2" onClick={() => setData(somarDias(data, -1))} aria-label="Dia anterior">‹</button>
        <label className="relative flex-1 text-center">
          <div className="text-xl font-extrabold">{ehHoje ? 'Hoje' : fmtData(data)}</div>
          <div className="text-sm capitalize text-suave">{diaSemana(data)}{ehHoje ? ` · ${fmtData(data)}` : ''}</div>
          <input type="date" value={data} onChange={(e) => e.target.value && setData(e.target.value)} className="absolute inset-0 cursor-pointer opacity-0" aria-label="Escolher data" />
        </label>
        <button type="button" className="grid size-11 place-items-center rounded-full text-2xl active:bg-superficie-2" onClick={() => setData(somarDias(data, 1))} aria-label="Próximo dia">›</button>
      </div>

      <div className="mb-4 grid grid-cols-2 rounded-xl bg-superficie-2 p-1 text-sm font-semibold">
        {(['rapido', 'fechamento'] as const).map((m) => (
          <button key={m} type="button" onClick={() => setModo(m)} className={cx('min-h-10 rounded-lg', modo === m ? 'bg-superficie shadow-sm' : 'text-suave')}>
            {m === 'rapido' ? 'Tocar e vender' : 'Fechamento do dia'}
          </button>
        ))}
      </div>

      {modo === 'rapido' ? (
        <div className="space-y-5">
          <p className="-mt-2 px-1 text-sm text-suave">Cada toque no + já fica salvo, não precisa apertar salvar.</p>
          {(['Espeto', 'Bebida'] as const).map((tipo) => (
            <section key={tipo}>
              <h2 className="mb-2 px-1 text-sm font-semibold uppercase tracking-wide text-suave">{tipo === 'Espeto' ? 'Espetos' : 'Bebidas'}</h2>
              <ul className="space-y-2">
                {produtos
                  .filter((p) => p.tipo === tipo)
                  .map((p) => {
                    const q = qtdDia.get(p.id) ?? 0
                    const s = saldo.get(p.id)
                    const est = s ? Math.round((s.comprado - s.vendido) * 1000) / 1000 : 0
                    const preco = derivados(p, dados.config).precoEfetivo
                    return (
                      <li key={p.id} className={cx('flex items-center gap-2 rounded-2xl border bg-superficie p-2 pl-3', q > 0 ? 'border-brasa/40' : 'border-linha')}>
                        <div className="min-w-0 flex-1">
                          <div className="truncate font-semibold leading-tight">{p.nome}</div>
                          <div className="num text-sm text-suave">
                            {brlReais(preco)} · <span className={cx(est <= 0 && 'font-semibold text-vermelho')}>{est <= 0 ? 'sem estoque' : `est. ${est}`}</span>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => tocar(p, -1)}
                          disabled={q === 0}
                          className="grid size-14 shrink-0 place-items-center rounded-2xl bg-superficie-2 text-3xl font-bold text-texto active:scale-95 disabled:opacity-30"
                          aria-label={`Tirar um ${p.nome}`}
                        >
                          −
                        </button>
                        <div key={pulso?.id === p.id ? pulso.n : 0} className={cx('num w-10 text-center text-2xl font-extrabold', pulso?.id === p.id && 'pop', q === 0 && 'text-suave/60')}>
                          {q}
                        </div>
                        <button
                          type="button"
                          onClick={() => tocar(p, 1)}
                          className="grid size-14 shrink-0 place-items-center rounded-2xl bg-brasa text-3xl font-bold text-white shadow-sm active:scale-95 active:bg-brasa-forte"
                          aria-label={`Vender um ${p.nome}`}
                        >
                          +
                        </button>
                      </li>
                    )
                  })}
              </ul>
            </section>
          ))}
        </div>
      ) : (
        <Fechamento key={data} data={data} produtos={produtos} qtdDia={qtdDia} />
      )}

      {/* Rodapé do dia */}
      <div className="fixed inset-x-0 bottom-[calc(4.25rem+env(safe-area-inset-bottom))] z-30 px-3">
        <div className="mx-auto flex max-w-lg items-center gap-3 rounded-2xl bg-carvao px-4 py-2.5 text-white shadow-xl dark:border dark:border-linha dark:bg-superficie-2 dark:text-texto">
          <div className="flex-1">
            <div className="text-xs opacity-75">Faturamento ({totais.quantidade})</div>
            <div className="num text-lg font-bold leading-tight">{brl(totais.faturamento)}</div>
          </div>
          <div className="flex-1">
            <div className="text-xs opacity-75">Lucro do dia</div>
            <div className="num text-lg font-bold leading-tight text-laranja">{brl(totais.lucro)}</div>
          </div>
          <button
            type="button"
            disabled={!ultimo}
            onClick={() => {
              const d = desfazerUltimo()
              if (d) toast(`Desfeito: ${d}`)
            }}
            className="min-h-11 rounded-xl border border-white/25 px-3 text-sm font-semibold active:bg-white/10 disabled:opacity-30 dark:border-linha"
            title={ultimo ? `Desfazer: ${ultimo.descricao}` : 'Nada para desfazer'}
          >
            ↶ Desfazer
          </button>
        </div>
      </div>
    </div>
  )
}

function Fechamento({ data, produtos, qtdDia }: { data: string; produtos: Produto[]; qtdDia: Map<string, number> }) {
  const [valores, setValores] = useState<Map<string, number | null>>(() => new Map(produtos.map((p) => [p.id, qtdDia.get(p.id) ?? 0])))
  const mudou = produtos.some((p) => (valores.get(p.id) ?? 0) !== (qtdDia.get(p.id) ?? 0))

  return (
    <div className="space-y-4">
      <p className="text-sm text-suave">Digite o total vendido de cada item no dia {fmtData(data)} e toque em <b>Salvar fechamento</b> no fim da lista. O que já foi lançado aparece preenchido.</p>
      {(['Espeto', 'Bebida'] as const).map((tipo) => (
        <section key={tipo} className="rounded-2xl border border-linha bg-superficie p-3">
          <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-suave">{tipo === 'Espeto' ? 'Espetos' : 'Bebidas'}</h2>
          <div className="divide-y divide-linha">
            {produtos
              .filter((p) => p.tipo === tipo)
              .map((p) => (
                <label key={p.id} className="flex items-center justify-between gap-3 py-1.5">
                  <span className="min-w-0 flex-1 truncate">{p.nome}</span>
                  <div className="w-24">
                    <NumeroInput
                      inteiro
                      valor={valores.get(p.id) ?? null}
                      onValor={(n) => setValores((m) => new Map(m).set(p.id, n === null ? null : Math.max(0, Math.floor(n))))}
                      className="text-center"
                      onFocus={(e) => e.currentTarget.select()}
                      aria-label={`Quantidade de ${p.nome}`}
                    />
                  </div>
                </label>
              ))}
          </div>
        </section>
      ))}
      <Botao
        className="w-full"
        onClick={() => {
          if (!mudou) {
            toast('Nada mudou: o dia já está com essas quantidades')
            return
          }
          const m = new Map<string, number>()
          for (const p of produtos) m.set(p.id, valores.get(p.id) ?? 0)
          definirTotaisDoDia(data, m)
          toast('Fechamento salvo')
        }}
      >
        Salvar fechamento
      </Botao>
    </div>
  )
}
