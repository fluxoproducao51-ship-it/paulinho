import { useState } from 'react'
import { Badge, Botao, Card, Folha, Topo, cx, toast } from '../components/ui'
import { useCalculos } from '../lib/useCalculos'
import { nomePacote, textoListaCompras, type ItemEstoque } from '../lib/calc'
import { brl, num } from '../lib/format'
import { irPara, setRascunhoCompra } from '../lib/nav'

async function copiar(texto: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(texto)
    return true
  } catch {
    const ta = document.createElement('textarea')
    ta.value = texto
    ta.style.position = 'fixed'
    ta.style.opacity = '0'
    document.body.appendChild(ta)
    ta.select()
    const ok = document.execCommand('copy')
    ta.remove()
    return ok
  }
}

export default function Estoque() {
  const { estoque, dataHoje, dados } = useCalculos()
  const [lista, setLista] = useState(false)
  const aComprar = estoque.filter((i) => i.comprarPacotes > 0)
  const total = aComprar.reduce((s, i) => s + i.valorCompra, 0)
  const texto = textoListaCompras(estoque, dataHoje)
  const contagem = (s: ItemEstoque['situacao']) => estoque.filter((i) => i.situacao === s).length

  return (
    <div className="space-y-4">
      <Topo titulo="Estoque" />

      <Card>
        <div className="flex items-end justify-between gap-3">
          <div>
            <div className="text-sm text-suave">Próxima reposição</div>
            <div className="num text-3xl font-extrabold">{brl(total)}</div>
            <div className="text-sm text-suave">
              {aComprar.length} {aComprar.length === 1 ? 'item' : 'itens'} · estoque para {dados.config.diasEntreCompras} dias
            </div>
          </div>
          <div className="flex flex-col items-end gap-1 text-xs">
            {contagem('Acabou') > 0 && <span className="font-semibold text-vermelho">{contagem('Acabou')} acabou</span>}
            {contagem('Repor hoje') > 0 && <span className="font-semibold text-laranja">{contagem('Repor hoje')} repor hoje</span>}
            {contagem('Repor logo') > 0 && <span className="font-semibold text-amarelo">{contagem('Repor logo')} repor logo</span>}
          </div>
        </div>
        <div className="mt-4 grid grid-cols-2 gap-2">
          <Botao variante="secundario" className="text-sm" onClick={() => setLista(true)} disabled={aComprar.length === 0}>
            Lista de compras
          </Botao>
          <Botao
            className="text-sm"
            disabled={aComprar.length === 0}
            onClick={() => {
              setRascunhoCompra(aComprar.map((i) => ({ produtoId: i.produto.id, pacotes: i.comprarPacotes, valorPago: i.valorCompra / 100 })))
              irPara('compras')
              toast('Lista carregada. Confira os valores pagos e salve.')
            }}
          >
            Registrar compra
          </Botao>
        </div>
      </Card>

      <ul className="space-y-2">
        {estoque.map((i) => (
          <li key={i.produto.id} className={cx('rounded-2xl border bg-superficie p-3', i.situacao === 'Acabou' ? 'border-vermelho/50' : 'border-linha')}>
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="truncate font-semibold">{i.produto.nome}</div>
                <div className="text-xs text-suave">
                  Vende ~{i.metaVendaDia}/dia · ideal {i.estoqueIdeal}
                </div>
              </div>
              <Badge situacao={i.situacao} />
            </div>
            <div className="mt-2 flex items-end justify-between gap-2">
              <div>
                <span className={cx('num text-2xl font-extrabold', i.emEstoque <= 0 && 'text-vermelho')}>{num(i.emEstoque)}</span>
                <span className="text-sm text-suave"> em estoque</span>
              </div>
              {i.comprarPacotes > 0 ? (
                <div className="text-right text-sm">
                  <div className="font-semibold">Comprar {nomePacote(i.produto, i.comprarPacotes)}</div>
                  <div className="num text-suave">{brl(i.valorCompra)}</div>
                </div>
              ) : (
                <span className="text-sm text-suave">não precisa comprar</span>
              )}
            </div>
          </li>
        ))}
      </ul>

      <Folha aberta={lista} onFechar={() => setLista(false)} titulo="Lista de compras">
        <pre className="num whitespace-pre-wrap rounded-2xl border border-linha bg-superficie p-4 font-sans text-[15px] leading-relaxed">{texto}</pre>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <Botao
            variante="secundario"
            onClick={async () => toast((await copiar(texto)) ? 'Lista copiada' : 'Não consegui copiar')}
          >
            Copiar
          </Botao>
          <Botao
            onClick={async () => {
              if (navigator.share) {
                try {
                  await navigator.share({ text: texto })
                  return
                } catch (e) {
                  if ((e as Error).name === 'AbortError') return // usuário fechou
                }
              }
              window.open(`https://wa.me/?text=${encodeURIComponent(texto)}`, '_blank')
            }}
          >
            Compartilhar
          </Botao>
        </div>
      </Folha>
    </div>
  )
}
