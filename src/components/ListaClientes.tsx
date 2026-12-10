import { useMemo, useState } from 'react'
import { Botao, Card, Folha, Input, Linha, Vazio, confirmar, toast } from './ui'
import { useCalculos } from '../lib/useCalculos'
import { excluirPedido, salvarPedido } from '../lib/store'
import { fatVenda, lucroVenda, totaisVendas } from '../lib/calc'
import { brl, brlReais } from '../lib/format'
import type { Pedido, Venda } from '../lib/types'

const fmtHora = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit' })
export function hora(iso?: string) {
  return iso ? fmtHora.format(new Date(iso)) : ''
}

export function nomePedido(p: Pedido) {
  return `Cliente ${p.numero}${p.cliente ? ` · ${p.cliente}` : ''}`
}

/** Clientes atendidos num dia, com total de cada um. Toque abre o detalhe. */
export default function ListaClientes({ data, resumo = true }: { data: string; resumo?: boolean }) {
  const { dados, produtoPorId } = useCalculos()
  const [aberto, setAberto] = useState<Pedido | null>(null)

  const { pedidos, vendasPorPedido, avulsas, totalDia } = useMemo(() => {
    const vendasDia = dados.vendas.filter((v) => v.data === data)
    const m = new Map<string, Venda[]>()
    for (const v of vendasDia) {
      if (!v.pedidoId) continue
      if (!m.has(v.pedidoId)) m.set(v.pedidoId, [])
      m.get(v.pedidoId)!.push(v)
    }
    return {
      pedidos: dados.pedidos.filter((p) => p.data === data).sort((a, b) => b.numero - a.numero),
      vendasPorPedido: m,
      avulsas: vendasDia.filter((v) => !v.pedidoId),
      totalDia: totaisVendas(vendasDia),
    }
  }, [dados, data])

  const resumoItens = (vs: Venda[]) =>
    vs
      .map((v) => `${v.quantidade}× ${produtoPorId.get(v.produtoId)?.nome ?? '—'}`)
      .join(', ')

  const tAvulsas = totaisVendas(avulsas)
  const ticket = pedidos.length ? Math.round(pedidos.reduce((s, p) => s + totaisVendas(vendasPorPedido.get(p.id) ?? []).faturamento, 0) / pedidos.length) : 0

  return (
    <div className="space-y-3">
      {resumo && (
        <Card>
          <div className="grid grid-cols-3 gap-2 text-center">
            <div>
              <div className="text-xs text-suave">Clientes</div>
              <div className="num text-xl font-extrabold">{pedidos.length}</div>
            </div>
            <div>
              <div className="text-xs text-suave">Ticket médio</div>
              <div className="num text-xl font-extrabold">{brl(ticket)}</div>
            </div>
            <div>
              <div className="text-xs text-suave">Lucro do dia</div>
              <div className="num text-xl font-extrabold text-verde">{brl(totalDia.lucro)}</div>
            </div>
          </div>
          <div className="mt-2 text-center text-sm text-suave">
            Faturamento do dia <b className="num text-texto">{brl(totalDia.faturamento)}</b> · {totalDia.quantidade} itens
          </div>
        </Card>
      )}

      {pedidos.length === 0 && avulsas.length === 0 && <Vazio>Nenhuma venda neste dia.</Vazio>}

      <ul className="space-y-2">
        {pedidos.map((p) => {
          const vs = vendasPorPedido.get(p.id) ?? []
          const t = totaisVendas(vs)
          return (
            <li key={p.id}>
              <button type="button" onClick={() => setAberto(p)} className="w-full rounded-2xl border border-linha bg-superficie p-3 text-left active:bg-superficie-2">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="font-bold">{nomePedido(p)}</span>
                  <span className="num shrink-0 font-bold">{brl(t.faturamento)}</span>
                </div>
                <div className="mt-0.5 flex items-baseline justify-between gap-2 text-sm text-suave">
                  <span className="min-w-0 truncate">{resumoItens(vs) || 'sem itens'}</span>
                  <span className="num shrink-0">{hora(p.createdAt)}</span>
                </div>
              </button>
            </li>
          )
        })}
      </ul>

      {avulsas.length > 0 && (
        <div className="rounded-2xl border border-dashed border-linha p-3 text-sm">
          <div className="flex justify-between gap-2 font-semibold">
            <span>Lançado no fechamento (sem cliente)</span>
            <span className="num">{brl(tAvulsas.faturamento)}</span>
          </div>
          <div className="mt-0.5 text-suave">{resumoItens(avulsas)}</div>
        </div>
      )}

      <Folha aberta={!!aberto} onFechar={() => setAberto(null)} titulo={aberto ? nomePedido(aberto) : ''}>
        {aberto && <DetalhePedido key={aberto.id} pedido={aberto} vendas={vendasPorPedido.get(aberto.id) ?? []} onFechar={() => setAberto(null)} />}
      </Folha>
    </div>
  )
}

function DetalhePedido({ pedido, vendas, onFechar }: { pedido: Pedido; vendas: Venda[]; onFechar: () => void }) {
  const { produtoPorId } = useCalculos()
  const [cliente, setCliente] = useState(pedido.cliente ?? '')
  const t = totaisVendas(vendas)
  return (
    <div className="space-y-3">
      <p className="text-sm text-suave">Atendido às {hora(pedido.createdAt)}</p>
      <ul className="divide-y divide-linha rounded-2xl border border-linha bg-superficie px-3">
        {vendas.map((v) => (
          <li key={v.id} className="flex items-baseline justify-between gap-2 py-2">
            <span className="min-w-0">
              <span className="block truncate">{produtoPorId.get(v.produtoId)?.nome ?? '—'}</span>
              <span className="num text-xs text-suave">
                {v.quantidade} × {brlReais(v.precoUnitario)} · lucro {brl(lucroVenda(v))}
              </span>
            </span>
            <span className="num shrink-0">{brl(fatVenda(v))}</span>
          </li>
        ))}
      </ul>
      <div className="px-1">
        <Linha rotulo="Total" valor={brl(t.faturamento)} destaque />
        <Linha rotulo="Lucro" valor={brl(t.lucro)} />
      </div>
      <div className="flex gap-2">
        <Input value={cliente} onChange={(e) => setCliente(e.target.value)} placeholder="Nome ou mesa (opcional)" />
        <Botao
          variante="secundario"
          disabled={(pedido.cliente ?? '') === cliente.trim()}
          onClick={() => {
            salvarPedido({ ...pedido, cliente: cliente.trim() || null })
            toast('Nome salvo')
          }}
        >
          Salvar
        </Botao>
      </div>
      <Botao
        variante="perigo"
        className="w-full"
        onClick={() => {
          if (!confirmar(`Excluir a venda do ${nomePedido(pedido)}? Os itens voltam para o estoque.`)) return
          excluirPedido(pedido.id)
          toast('Venda excluída')
          onFechar()
        }}
      >
        Excluir venda deste cliente
      </Botao>
    </div>
  )
}
