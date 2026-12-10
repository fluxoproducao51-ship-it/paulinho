import { useMemo, useState } from 'react'
import { Botao, Campo, Folha, Input, NumeroInput, Topo, classeInput, cx, toast } from '../components/ui'
import { useCalculos } from '../lib/useCalculos'
import { salvarProduto } from '../lib/store'
import { derivados } from '../lib/calc'
import { brlReais, percent, uuid } from '../lib/format'
import { voltar } from '../lib/nav'
import type { Config, Produto, Tipo } from '../lib/types'

export default function Produtos() {
  const { dados } = useCalculos()
  const [editando, setEditando] = useState<Produto | null>(null)
  const produtos = useMemo(() => [...dados.produtos].sort((a, b) => a.ordem - b.ordem), [dados.produtos])

  const novo = (): Produto => ({
    id: uuid(),
    nome: '',
    tipo: 'Espeto',
    precoPacote: 0,
    unidadesPorPacote: 1,
    precoVenda: null,
    proporcaoVenda: 10,
    ativo: true,
    ordem: Math.max(0, ...dados.produtos.map((p) => p.ordem)) + 1,
  })

  return (
    <div className="space-y-4">
      <Topo titulo="Produtos" voltar={() => voltar()} direita={<Botao onClick={() => setEditando(novo())}>+ Novo</Botao>} />

      {(['Espeto', 'Bebida', 'Insumo'] as const).map((tipo) => (
        <section key={tipo}>
          <h2 className="mb-2 px-1 text-sm font-semibold uppercase tracking-wide text-suave">{tipo === 'Espeto' ? 'Espetos' : tipo === 'Bebida' ? 'Bebidas' : 'Insumos'}</h2>
          <ul className="space-y-2">
            {produtos
              .filter((p) => p.tipo === tipo)
              .map((p) => {
                const d = derivados(p, dados.config)
                return (
                  <li key={p.id}>
                    <button
                      type="button"
                      onClick={() => setEditando(p)}
                      className={cx('w-full rounded-2xl border bg-superficie p-3 text-left active:bg-superficie-2', d.abaixoDoSugerido ? 'border-laranja/60' : 'border-linha', !p.ativo && 'opacity-60')}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="font-semibold">
                          {p.nome} {!p.ativo && <span className="ml-1 rounded bg-superficie-2 px-1.5 text-xs font-medium text-suave">inativo</span>}
                        </span>
                        {tipo !== 'Insumo' && <span className="num shrink-0 font-bold">{brlReais(d.precoEfetivo)}</span>}
                      </div>
                      {tipo === 'Insumo' ? (
                        <div className="num mt-1 text-sm text-suave">
                          Pacote {brlReais(p.precoPacote)} · {p.unidadesPorPacote} un.
                        </div>
                      ) : (
                        <>
                          <div className="num mt-1 grid grid-cols-3 gap-1 text-sm">
                            <span><span className="block text-xs text-suave">Custo un.</span>{brlReais(d.custoUnitario)}</span>
                            <span><span className="block text-xs text-suave">Lucro un.</span>{brlReais(d.lucroUnitario)}</span>
                            <span><span className="block text-xs text-suave">Margem</span>{percent(d.margem)}</span>
                          </div>
                          <div className="mt-1 text-xs text-suave">
                            Sugerido {brlReais(d.precoSugerido)} · proporção {p.proporcaoVenda ?? 0}
                            {p.tipo === 'Espeto' && p.precoVenda === null && ' · usa preço base'}
                          </div>
                          {d.abaixoDoSugerido && <div className="mt-1 text-xs font-semibold text-laranja">Preço abaixo do sugerido para {percent(dados.config.margemDesejada)} de margem</div>}
                        </>
                      )}
                    </button>
                  </li>
                )
              })}
          </ul>
        </section>
      ))}

      <Folha aberta={!!editando} onFechar={() => setEditando(null)} titulo={editando && dados.produtos.some((p) => p.id === editando.id) ? 'Editar produto' : 'Novo produto'}>
        {editando && <FormProduto key={editando.id} inicial={editando} config={dados.config} onFechar={() => setEditando(null)} />}
      </Folha>
    </div>
  )
}

function FormProduto({ inicial, config, onFechar }: { inicial: Produto; config: Config; onFechar: () => void }) {
  const [p, setP] = useState(inicial)
  const d = derivados(p, config)
  const vende = p.tipo !== 'Insumo'
  const ok = p.nome.trim() && p.precoPacote >= 0 && p.unidadesPorPacote >= 1 && Number.isInteger(p.unidadesPorPacote) && (p.tipo !== 'Bebida' || (p.precoVenda ?? 0) > 0)

  const mudarTipo = (tipo: Tipo) =>
    setP({ ...p, tipo, precoVenda: tipo === 'Insumo' ? null : p.precoVenda, proporcaoVenda: tipo === 'Insumo' ? null : (p.proporcaoVenda ?? 10) })

  return (
    <div className="space-y-3">
      <Campo rotulo="Nome">
        <Input value={p.nome} onChange={(e) => setP({ ...p, nome: e.target.value })} placeholder="Ex.: Espeto de cupim" />
      </Campo>
      <Campo rotulo="Tipo">
        <select className={classeInput} value={p.tipo} onChange={(e) => mudarTipo(e.target.value as Tipo)}>
          <option value="Espeto">Espeto</option>
          <option value="Bebida">Bebida</option>
          <option value="Insumo">Insumo (não é vendido)</option>
        </select>
      </Campo>
      <div className="grid grid-cols-2 gap-2">
        <Campo rotulo="Preço do pacote">
          <NumeroInput prefixo="R$" valor={p.precoPacote} onValor={(n) => setP({ ...p, precoPacote: n ?? -1 })} />
        </Campo>
        <Campo rotulo="Unidades por pacote">
          <NumeroInput inteiro valor={p.unidadesPorPacote} onValor={(n) => setP({ ...p, unidadesPorPacote: n ?? 0 })} />
        </Campo>
      </div>
      {vende && (
        <div className="grid grid-cols-2 gap-2">
          <Campo rotulo="Preço de venda" dica={p.tipo === 'Espeto' ? 'Vazio = preço base' : undefined}>
            <NumeroInput prefixo="R$" valor={p.precoVenda} placeholder={p.tipo === 'Espeto' ? config.precoBaseEspetos.toFixed(2).replace('.', ',') : ''} onValor={(n) => setP({ ...p, precoVenda: n })} />
          </Campo>
          <Campo rotulo="Proporção de venda" dica="Peso no plano diário">
            <NumeroInput inteiro valor={p.proporcaoVenda} onValor={(n) => setP({ ...p, proporcaoVenda: n === null ? null : Math.max(0, Math.round(n)) })} />
          </Campo>
        </div>
      )}

      <label className="flex min-h-11 items-center justify-between rounded-xl border border-linha bg-superficie px-3">
        <span>Ativo (aparece nas vendas e no estoque)</span>
        <input type="checkbox" className="size-5 accent-[var(--brasa)]" checked={p.ativo} onChange={(e) => setP({ ...p, ativo: e.target.checked })} />
      </label>

      {vende && (
        <div className="num grid grid-cols-2 gap-x-4 gap-y-1 rounded-2xl bg-superficie-2 p-3 text-sm">
          <span className="text-suave">Custo un.</span>
          <span className="text-right">{brlReais(d.custoUnitario)}</span>
          <span className="text-suave">Preço efetivo</span>
          <span className="text-right">{brlReais(d.precoEfetivo)}</span>
          <span className="text-suave">Lucro un.</span>
          <span className="text-right">{brlReais(d.lucroUnitario)}</span>
          <span className="text-suave">Margem</span>
          <span className="text-right">{percent(d.margem)}</span>
          <span className="text-suave">Preço sugerido</span>
          <span className={cx('text-right font-semibold', d.abaixoDoSugerido && 'text-laranja')}>{brlReais(d.precoSugerido)}</span>
        </div>
      )}

      <Botao
        className="w-full"
        disabled={!ok}
        onClick={() => {
          salvarProduto({ ...p, nome: p.nome.trim() })
          toast('Produto salvo')
          onFechar()
        }}
      >
        Salvar
      </Botao>
    </div>
  )
}
