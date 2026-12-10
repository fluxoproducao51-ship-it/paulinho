import { useEffect, useMemo, useState } from 'react'
import { Botao, Campo, Card, Folha, Input, NumeroInput, Topo, Vazio, classeInput, confirmar, cx, toast } from '../components/ui'
import { SeletorMes } from '../components/SeletorMes'
import { useCalculos } from '../lib/useCalculos'
import { excluirCompra, salvarCompras } from '../lib/store'
import { setRascunhoCompra, useNav } from '../lib/nav'
import { brl, brlReais, cents, diaSemana, fmtData, hoje, mesDe, num, uuid } from '../lib/format'
import type { Compra, Produto } from '../lib/types'

interface LinhaForm {
  chave: string
  produtoId: string
  pacotes: number | null
  valorPago: number | null
  valorEditado: boolean
  atualizarPreco: boolean
}

const novaLinha = (): LinhaForm => ({ chave: uuid(), produtoId: '', pacotes: 1, valorPago: null, valorEditado: false, atualizarPreco: false })

export function SelectProduto({ produtos, valor, onValor }: { produtos: Produto[]; valor: string; onValor: (id: string) => void }) {
  return (
    <select className={classeInput} value={valor} onChange={(e) => onValor(e.target.value)}>
      <option value="">Escolha o produto…</option>
      {(['Espeto', 'Bebida', 'Insumo'] as const).map((t) => (
        <optgroup key={t} label={t === 'Espeto' ? 'Espetos' : t === 'Bebida' ? 'Bebidas' : 'Insumos'}>
          {produtos
            .filter((p) => p.tipo === t)
            .map((p) => (
              <option key={p.id} value={p.id}>
                {p.nome}
                {!p.ativo ? ' (inativo)' : ''}
              </option>
            ))}
        </optgroup>
      ))}
    </select>
  )
}

export default function Compras() {
  const { dados, produtoPorId } = useCalculos()
  const { rascunhoCompra, mes } = useNav()
  const produtos = useMemo(() => [...dados.produtos].sort((a, b) => a.ordem - b.ordem), [dados.produtos])
  const ativos = produtos.filter((p) => p.ativo)

  const [data, setData] = useState(hoje())
  const [linhas, setLinhas] = useState<LinhaForm[]>([novaLinha()])
  const [editando, setEditando] = useState<Compra | null>(null)

  // veio da tela de Estoque com a lista pronta
  useEffect(() => {
    if (!rascunhoCompra) return
    setLinhas(rascunhoCompra.map((r) => ({ chave: uuid(), produtoId: r.produtoId, pacotes: r.pacotes, valorPago: r.valorPago, valorEditado: false, atualizarPreco: false })))
    setData(hoje())
    setRascunhoCompra(null)
  }, [rascunhoCompra])

  const sugerido = (l: LinhaForm) => {
    const p = produtoPorId.get(l.produtoId)
    return p && l.pacotes ? cents(l.pacotes * p.precoPacote) / 100 : null
  }
  const valorDe = (l: LinhaForm) => (l.valorEditado ? l.valorPago : sugerido(l))
  const mudar = (chave: string, p: Partial<LinhaForm>) => setLinhas((ls) => ls.map((l) => (l.chave === chave ? { ...l, ...p } : l)))

  const validas = linhas.filter((l) => l.produtoId && l.pacotes && l.pacotes > 0 && valorDe(l) !== null && valorDe(l)! >= 0)
  const total = validas.reduce((s, l) => s + cents(valorDe(l)!), 0)
  const podeSalvar = validas.length > 0 && validas.length === linhas.filter((l) => l.produtoId).length

  const salvar = () => {
    const agora = Date.now()
    const compras: Compra[] = validas.map((l, i) => ({
      id: uuid(),
      data,
      produtoId: l.produtoId,
      pacotes: l.pacotes!,
      valorPago: valorDe(l)!,
      createdAt: new Date(agora + i).toISOString(),
    }))
    const atualizados: Produto[] = validas
      .filter((l) => l.atualizarPreco)
      .map((l) => ({ ...produtoPorId.get(l.produtoId)!, precoPacote: cents(valorDe(l)! / l.pacotes!) / 100 }))
    salvarCompras(compras, atualizados)
    setLinhas([novaLinha()])
    toast(`Compra salva: ${brl(total)}`)
  }

  // histórico do mês, por dia
  const porDia = useMemo(() => {
    const m = new Map<string, Compra[]>()
    for (const c of dados.compras.filter((c) => mesDe(c.data) === mes)) {
      if (!m.has(c.data)) m.set(c.data, [])
      m.get(c.data)!.push(c)
    }
    return [...m.entries()].sort((a, b) => b[0].localeCompare(a[0]))
  }, [dados.compras, mes])

  return (
    <div className="space-y-4">
      <Topo titulo="Compras" />

      <Card titulo="Nova compra">
        <div className="space-y-3">
          <Campo rotulo="Data">
            <Input type="date" value={data} onChange={(e) => e.target.value && setData(e.target.value)} />
          </Campo>

          {linhas.map((l, idx) => {
            const p = produtoPorId.get(l.produtoId)
            const v = valorDe(l)
            const precoNovo = p && l.pacotes && v !== null ? cents(v / l.pacotes) : null
            const precoMudou = p && precoNovo !== null && precoNovo !== cents(p.precoPacote)
            return (
              <div key={l.chave} className="space-y-2 rounded-2xl border border-linha bg-fundo p-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase text-suave">Item {idx + 1}</span>
                  {linhas.length > 1 && (
                    <button type="button" className="min-h-9 px-2 text-sm font-semibold text-vermelho" onClick={() => setLinhas((ls) => ls.filter((x) => x.chave !== l.chave))}>
                      Remover
                    </button>
                  )}
                </div>
                <SelectProduto produtos={ativos} valor={l.produtoId} onValor={(id) => mudar(l.chave, { produtoId: id, atualizarPreco: false })} />
                <div className="grid grid-cols-2 gap-2">
                  <Campo rotulo="Pacotes" dica={p ? `= ${num((l.pacotes ?? 0) * p.unidadesPorPacote)} un.` : undefined}>
                    <NumeroInput valor={l.pacotes} casas={0} onValor={(n) => mudar(l.chave, { pacotes: n })} />
                  </Campo>
                  <Campo rotulo="Valor pago" dica={p ? `pacote: ${brlReais(p.precoPacote)}` : undefined}>
                    <NumeroInput prefixo="R$" valor={v} onValor={(n) => mudar(l.chave, { valorPago: n, valorEditado: true })} />
                  </Campo>
                </div>
                {precoMudou && (
                  <label className="flex min-h-11 items-center gap-3 rounded-xl bg-amarelo/10 px-3 text-sm">
                    <input type="checkbox" className="size-5 accent-[var(--brasa)]" checked={l.atualizarPreco} onChange={(e) => mudar(l.chave, { atualizarPreco: e.target.checked })} />
                    <span>
                      Preço mudou? Atualizar pacote de {brlReais(p!.precoPacote)} para <b>{brl(precoNovo!)}</b>
                    </span>
                  </label>
                )}
              </div>
            )
          })}

          <Botao variante="fantasma" className="w-full" onClick={() => setLinhas((ls) => [...ls, novaLinha()])}>
            + Adicionar item
          </Botao>

          <div className="flex items-center justify-between border-t border-linha pt-3">
            <span className="text-suave">Total</span>
            <span className="num text-xl font-extrabold">{brl(total)}</span>
          </div>
          <Botao className="w-full" disabled={!podeSalvar} onClick={salvar}>
            Salvar compra
          </Botao>
        </div>
      </Card>

      <div>
        <h2 className="mb-2 px-1 text-sm font-semibold uppercase tracking-wide text-suave">Histórico</h2>
        <SeletorMes />
        {porDia.length === 0 && <Vazio>Nenhuma compra neste mês.</Vazio>}
        <div className="space-y-3">
          {porDia.map(([dia, cs]) => (
            <Card key={dia}>
              <div className="mb-2 flex items-baseline justify-between">
                <div>
                  <span className="font-bold">{fmtData(dia)}</span> <span className="text-sm capitalize text-suave">{diaSemana(dia)}</span>
                </div>
                <span className="num font-bold">{brl(cs.reduce((s, c) => s + cents(c.valorPago), 0))}</span>
              </div>
              <ul className="divide-y divide-linha">
                {cs.map((c) => {
                  const p = produtoPorId.get(c.produtoId)
                  return (
                    <li key={c.id}>
                      <button type="button" className="flex min-h-11 w-full items-center justify-between gap-2 py-1.5 text-left active:bg-superficie-2" onClick={() => setEditando(c)}>
                        <span className="min-w-0">
                          <span className="block truncate">{p?.nome ?? '—'}</span>
                          <span className="text-xs text-suave">
                            {num(c.pacotes)} pct · {num(c.pacotes * (p?.unidadesPorPacote ?? 1))} un.
                          </span>
                        </span>
                        <span className={cx('num shrink-0', p?.tipo === 'Insumo' && 'text-suave')}>{brlReais(c.valorPago)}</span>
                      </button>
                    </li>
                  )
                })}
              </ul>
            </Card>
          ))}
        </div>
      </div>

      <Folha aberta={!!editando} onFechar={() => setEditando(null)} titulo="Editar compra">
        {editando && <EditarCompra key={editando.id} compra={editando} produtos={produtos} onFechar={() => setEditando(null)} />}
      </Folha>
    </div>
  )
}

function EditarCompra({ compra, produtos, onFechar }: { compra: Compra; produtos: Produto[]; onFechar: () => void }) {
  const [c, setC] = useState(compra)
  const ok = c.produtoId && c.pacotes > 0 && c.valorPago >= 0
  return (
    <div className="space-y-3">
      <Campo rotulo="Data">
        <Input type="date" value={c.data} onChange={(e) => e.target.value && setC({ ...c, data: e.target.value })} />
      </Campo>
      <Campo rotulo="Produto">
        <SelectProduto produtos={produtos} valor={c.produtoId} onValor={(id) => setC({ ...c, produtoId: id })} />
      </Campo>
      <div className="grid grid-cols-2 gap-2">
        <Campo rotulo="Pacotes">
          <NumeroInput valor={c.pacotes} casas={0} onValor={(n) => setC({ ...c, pacotes: n ?? 0 })} />
        </Campo>
        <Campo rotulo="Valor pago">
          <NumeroInput prefixo="R$" valor={c.valorPago} onValor={(n) => setC({ ...c, valorPago: n ?? -1 })} />
        </Campo>
      </div>
      <Botao
        className="w-full"
        disabled={!ok}
        onClick={() => {
          salvarCompras([c])
          toast('Compra atualizada')
          onFechar()
        }}
      >
        Salvar
      </Botao>
      <Botao
        variante="perigo"
        className="w-full"
        onClick={() => {
          if (!confirmar('Excluir esta compra? O estoque vai diminuir.')) return
          excluirCompra(compra.id)
          toast('Compra excluída')
          onFechar()
        }}
      >
        Excluir compra
      </Botao>
    </div>
  )
}
