import { useMemo } from 'react'
import { Badge, Botao, Card, Linha, cx } from '../components/ui'
import { SeletorMes } from '../components/SeletorMes'
import { useCalculos } from '../lib/useCalculos'
import { irPara, useNav } from '../lib/nav'
import { resumoMes, totaisVendas } from '../lib/calc'
import { brl, percent } from '../lib/format'

function Barra({ valor, cor = 'bg-brasa' }: { valor: number; cor?: string }) {
  const w = Math.max(0, Math.min(1, valor)) * 100
  return (
    <div className="h-3 w-full overflow-hidden rounded-full bg-superficie-2">
      <div className={cx('h-full rounded-full transition-all', cor)} style={{ width: `${w}%` }} />
    </div>
  )
}

function Numero({ rotulo, valor, negativo }: { rotulo: string; valor: string; negativo?: boolean }) {
  return (
    <div className="rounded-2xl border border-linha bg-superficie p-3">
      <div className="text-xs font-medium text-suave">{rotulo}</div>
      <div className={cx('num mt-1 text-lg font-bold', negativo && 'text-vermelho')}>{valor}</div>
    </div>
  )
}

export default function Inicio() {
  const c = useCalculos()
  const { mes } = useNav()
  const { dados, dataHoje, mesAtual, planoAtual } = c
  const ehMesAtual = mes === mesAtual
  const r = useMemo(() => (ehMesAtual ? c.resumoAtual : resumoMes(dados, mes, dataHoje)), [ehMesAtual, c.resumoAtual, dados, mes, dataHoje])

  const vendidoHoje = useMemo(() => {
    const tipo = new Map(dados.produtos.map((p) => [p.id, p.tipo]))
    const vs = dados.vendas.filter((v) => v.data === dataHoje)
    return {
      espetos: vs.filter((v) => tipo.get(v.produtoId) === 'Espeto').reduce((s, v) => s + v.quantidade, 0),
      bebidas: vs.filter((v) => tipo.get(v.produtoId) === 'Bebida').reduce((s, v) => s + v.quantidade, 0),
      totais: totaisVendas(vs),
    }
  }, [dados, dataHoje])

  const repor = c.estoque.filter((i) => i.situacao === 'Acabou' || i.situacao === 'Repor hoje')
  const meta = Math.round(dados.config.metaLucroMensal * 100)
  const bateu = r.lucroLiquido >= meta && meta > 0

  return (
    <div className="space-y-4">
      <SeletorMes />

      {/* Meta do mês */}
      <section className="rounded-3xl bg-gradient-to-br from-brasa to-laranja p-5 text-white shadow-md">
        <div className="text-sm font-medium opacity-90">Lucro do mês</div>
        <div className="num mt-1 text-4xl font-extrabold tracking-tight">{brl(r.lucroLiquido)}</div>
        <div className="mt-4 h-3 w-full overflow-hidden rounded-full bg-white/25">
          <div className="h-full rounded-full bg-white transition-all" style={{ width: `${Math.max(0, Math.min(1, r.percentualMeta)) * 100}%` }} />
        </div>
        <div className="mt-2 flex justify-between text-sm">
          <span className="font-semibold">{percent(Math.max(0, r.percentualMeta))} da meta</span>
          <span className="opacity-90">Meta {brl(meta)}</span>
        </div>
        <div className="mt-3 rounded-xl bg-black/15 px-3 py-2 text-sm font-medium">
          {bateu ? 'Meta batida! Tudo daqui pra frente é lucro extra.' : <>Faltam <b className="num">{brl(r.faltaParaMeta)}</b> para a meta</>}
        </div>
      </section>

      <div className="grid grid-cols-2 gap-3">
        {ehMesAtual && <Numero rotulo="Lucro hoje" valor={brl(r.lucroHoje)} negativo={r.lucroHoje < 0} />}
        <Numero rotulo="Lucro médio/dia" valor={brl(r.lucroMedioDia)} negativo={r.lucroMedioDia < 0} />
        <Numero rotulo="Precisa lucrar/dia" valor={brl(r.precisaLucrarPorDia)} />
        <Numero rotulo="Projeção do mês" valor={brl(r.projecaoMes)} negativo={r.projecaoMes < 0} />
        {!ehMesAtual && <Numero rotulo="Dias trabalhados" valor={`${r.diasTrabalhados} de ${dados.config.diasTrabalhoMes}`} />}
      </div>

      {ehMesAtual && (
        <Card titulo="Plano de hoje">
          <div className="grid grid-cols-2 gap-4">
            {(
              [
                ['Espetos', vendidoHoje.espetos, planoAtual.espetosPorDia],
                ['Bebidas', vendidoHoje.bebidas, planoAtual.bebidasPorDia],
              ] as const
            ).map(([nome, feito, alvo]) => (
              <div key={nome}>
                <div className="text-sm text-suave">{nome}</div>
                <div className="num text-2xl font-extrabold">
                  {feito}
                  <span className="text-base font-semibold text-suave"> / {alvo}</span>
                </div>
                <div className="mt-1">
                  <Barra valor={alvo ? feito / alvo : 0} cor={feito >= alvo ? 'bg-verde' : 'bg-laranja'} />
                </div>
              </div>
            ))}
          </div>
          <div className="mt-4 border-t border-linha pt-2 text-sm">
            <Linha rotulo="Lucro necessário por dia" valor={brl(planoAtual.lucroNecessarioDia)} />
            <Linha rotulo="Lucro se cumprir o plano" valor={brl(planoAtual.lucroDoPlanoDia)} />
            <Linha rotulo="Vendido hoje" valor={`${brl(vendidoHoje.totais.faturamento)} · lucro ${brl(vendidoHoje.totais.lucro)}`} />
          </div>
          <Botao className="mt-3 w-full" onClick={() => irPara('vender')}>
            Lançar vendas
          </Botao>
        </Card>
      )}

      <Card titulo="Repor" acao={<button type="button" className="min-h-11 px-2 text-sm font-semibold text-brasa" onClick={() => irPara('estoque')}>Ver estoque ›</button>}>
        {repor.length === 0 ? (
          <p className="text-suave">Nada acabando. Estoque em dia.</p>
        ) : (
          <ul className="divide-y divide-linha">
            {repor.map((i) => (
              <li key={i.produto.id} className="flex items-center justify-between gap-2 py-2">
                <span className="min-w-0 truncate">{i.produto.nome}</span>
                <span className="flex shrink-0 items-center gap-2">
                  <span className="num text-sm text-suave">{i.emEstoque} un.</span>
                  <Badge situacao={i.situacao} />
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card titulo="Resultado do mês">
        <Linha rotulo="Faturamento" valor={brl(r.faturamento)} />
        <Linha rotulo="Custo dos produtos vendidos" valor={`− ${brl(r.custoProdutosVendidos)}`} />
        <Linha rotulo="Gastos com insumos" valor={`− ${brl(r.gastosInsumos)}`} />
        <div className="my-1 border-t border-linha" />
        <Linha rotulo="Lucro líquido" valor={brl(r.lucroLiquido)} destaque />
        <Linha rotulo="Dias trabalhados" valor={`${r.diasTrabalhados} de ${dados.config.diasTrabalhoMes}`} />
      </Card>

      <Card titulo="Caixa">
        <Linha rotulo="Total gasto em compras" valor={brl(r.totalGastoCompras)} />
        <Linha rotulo="Vendas menos compras" valor={brl(r.vendasMenosCompras)} />
        <Linha rotulo="Estoque parado (preço de custo)" valor={brl(c.estoqueParado)} />
      </Card>
    </div>
  )
}
