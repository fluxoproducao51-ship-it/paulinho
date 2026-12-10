import type { Compra, Config, Dados, Produto, Venda } from './types'
import { brl, cents, fmtDataCurta, mesDe } from './format'

const EPS = 1e-9
/** Arredonda para cima tolerando erro de ponto flutuante (ex.: 3,0000000001 -> 3). */
export function ceil(x: number): number {
  return Math.ceil(x - EPS)
}

export const vendavel = (p: Produto) => p.tipo !== 'Insumo'

// ---------------------------------------------------------------------
// Produto: campos calculados
// ---------------------------------------------------------------------
export interface Derivados {
  custoUnitario: number
  precoEfetivo: number
  lucroUnitario: number
  margem: number
  precoSugerido: number
  abaixoDoSugerido: boolean
}

export function custoUnitario(p: Produto): number {
  return p.unidadesPorPacote > 0 ? p.precoPacote / p.unidadesPorPacote : 0
}

export function precoEfetivo(p: Produto, c: Config): number {
  if (p.tipo === 'Insumo') return 0
  if (p.tipo === 'Espeto') return p.precoVenda ?? c.precoBaseEspetos
  return p.precoVenda ?? 0
}

export function derivados(p: Produto, c: Config): Derivados {
  const custo = custoUnitario(p)
  const preco = precoEfetivo(p, c)
  const lucro = preco - custo
  const sugerido = c.margemDesejada < 1 ? ceil((custo / (1 - c.margemDesejada)) * 2) / 2 : 0
  return {
    custoUnitario: custo,
    precoEfetivo: preco,
    lucroUnitario: lucro,
    margem: preco > 0 ? lucro / preco : 0,
    precoSugerido: sugerido,
    abaixoDoSugerido: vendavel(p) && cents(preco) < cents(sugerido),
  }
}

// ---------------------------------------------------------------------
// Linhas de venda / compra (em centavos)
// ---------------------------------------------------------------------
export function fatVenda(v: Venda): number {
  return v.quantidade * cents(v.precoUnitario)
}
export function custoVenda(v: Venda): number {
  // custo unitário tem até 4 casas: calcula em décimos de milésimo e arredonda no final
  return Math.round((v.quantidade * Math.round(v.custoUnitario * 10000)) / 100)
}
export function lucroVenda(v: Venda): number {
  return fatVenda(v) - custoVenda(v)
}

export interface Totais {
  faturamento: number
  custo: number
  lucro: number
  quantidade: number
}

export function totaisVendas(vendas: Venda[]): Totais {
  let faturamento = 0
  let custo = 0
  let quantidade = 0
  for (const v of vendas) {
    faturamento += fatVenda(v)
    custo += custoVenda(v)
    quantidade += v.quantidade
  }
  return { faturamento, custo, lucro: faturamento - custo, quantidade }
}

// ---------------------------------------------------------------------
// 5.1 Resultado do mês  +  5.2 Caixa
// ---------------------------------------------------------------------
export interface Resumo {
  faturamento: number
  custoProdutosVendidos: number
  gastosInsumos: number
  lucroLiquido: number
  percentualMeta: number
  faltaParaMeta: number
  diasTrabalhados: number
  lucroMedioDia: number
  precisaLucrarPorDia: number
  projecaoMes: number
  lucroHoje: number
  totalGastoCompras: number
  vendasMenosCompras: number
}

export function resumoMes(d: Dados, mes: string, dataHoje: string): Resumo {
  const tipoDe = new Map(d.produtos.map((p) => [p.id, p.tipo]))
  const vendasMes = d.vendas.filter((v) => mesDe(v.data) === mes)
  const comprasMes = d.compras.filter((c) => mesDe(c.data) === mes)

  const t = totaisVendas(vendasMes)
  const gastosInsumos = comprasMes
    .filter((c) => tipoDe.get(c.produtoId) === 'Insumo')
    .reduce((s, c) => s + cents(c.valorPago), 0)
  const totalGastoCompras = comprasMes.reduce((s, c) => s + cents(c.valorPago), 0)

  const meta = cents(d.config.metaLucroMensal)
  const lucroLiquido = t.faturamento - t.custo - gastosInsumos
  const faltaParaMeta = Math.max(0, meta - lucroLiquido)
  const diasTrabalhados = new Set(vendasMes.map((v) => v.data)).size
  const lucroMedioDia = diasTrabalhados > 0 ? Math.round(lucroLiquido / diasTrabalhados) : 0
  const diasRestantes = d.config.diasTrabalhoMes - diasTrabalhados
  const precisaLucrarPorDia = diasRestantes > 0 ? Math.round(faltaParaMeta / diasRestantes) : faltaParaMeta

  return {
    faturamento: t.faturamento,
    custoProdutosVendidos: t.custo,
    gastosInsumos,
    lucroLiquido,
    percentualMeta: meta > 0 ? lucroLiquido / meta : 0,
    faltaParaMeta,
    diasTrabalhados,
    lucroMedioDia,
    precisaLucrarPorDia,
    projecaoMes: lucroMedioDia * d.config.diasTrabalhoMes,
    lucroHoje: totaisVendas(vendasMes.filter((v) => v.data === dataHoje)).lucro,
    totalGastoCompras,
    vendasMenosCompras: t.faturamento - totalGastoCompras,
  }
}

// ---------------------------------------------------------------------
// 5.3 Plano para bater a meta
// ---------------------------------------------------------------------
export interface Plano {
  lucroNecessarioDia: number // centavos
  lucroDoMix: number // reais (sem arredondar)
  fator: number
  metaVendaDia: Map<string, number>
  espetosPorDia: number
  bebidasPorDia: number
  lucroDoPlanoDia: number // centavos
}

export function plano(d: Dados, gastosInsumosCents: number): Plano {
  const c = d.config
  const itens = d.produtos.filter((p) => p.ativo && vendavel(p))
  const necessario = (c.metaLucroMensal + gastosInsumosCents / 100) / c.diasTrabalhoMes
  const lucroDoMix = itens.reduce((s, p) => s + (p.proporcaoVenda ?? 0) * derivados(p, c).lucroUnitario, 0)
  const fator = lucroDoMix > 0 ? necessario / lucroDoMix : 0

  const metaVendaDia = new Map<string, number>()
  let espetosPorDia = 0
  let bebidasPorDia = 0
  let lucroPlano = 0
  for (const p of itens) {
    const meta = Math.max(0, ceil((p.proporcaoVenda ?? 0) * fator))
    metaVendaDia.set(p.id, meta)
    if (p.tipo === 'Espeto') espetosPorDia += meta
    else bebidasPorDia += meta
    lucroPlano += meta * derivados(p, c).lucroUnitario
  }
  return {
    lucroNecessarioDia: cents(necessario),
    lucroDoMix,
    fator,
    metaVendaDia,
    espetosPorDia,
    bebidasPorDia,
    lucroDoPlanoDia: cents(lucroPlano),
  }
}

// ---------------------------------------------------------------------
// 5.4 Estoque e reposição
// ---------------------------------------------------------------------
export type Situacao = 'Acabou' | 'Repor hoje' | 'Repor logo' | 'OK'
export const ORDEM_SITUACAO: Record<Situacao, number> = { Acabou: 0, 'Repor hoje': 1, 'Repor logo': 2, OK: 3 }

export interface ItemEstoque {
  produto: Produto
  totalComprado: number
  totalVendido: number
  emEstoque: number
  metaVendaDia: number
  estoqueIdeal: number
  comprarPacotes: number
  valorCompra: number // centavos
  situacao: Situacao
}

/** Unidades em estoque por produto (acumulado desde o início). */
export function saldos(compras: Compra[], vendas: Venda[], produtos: Produto[]): Map<string, { comprado: number; vendido: number }> {
  const upp = new Map(produtos.map((p) => [p.id, p.unidadesPorPacote]))
  const m = new Map<string, { comprado: number; vendido: number }>()
  const get = (id: string) => {
    let s = m.get(id)
    if (!s) m.set(id, (s = { comprado: 0, vendido: 0 }))
    return s
  }
  for (const c of compras) get(c.produtoId).comprado += c.pacotes * (upp.get(c.produtoId) ?? 1)
  for (const v of vendas) get(v.produtoId).vendido += v.quantidade
  return m
}

export function estoque(d: Dados, pl: Plano): ItemEstoque[] {
  const s = saldos(d.compras, d.vendas, d.produtos)
  const itens = d.produtos
    .filter((p) => p.ativo && vendavel(p))
    .map((p): ItemEstoque => {
      const { comprado, vendido } = s.get(p.id) ?? { comprado: 0, vendido: 0 }
      const emEstoque = Math.round((comprado - vendido) * 1000) / 1000
      const metaVendaDia = pl.metaVendaDia.get(p.id) ?? 0
      const estoqueIdeal = metaVendaDia * d.config.diasEntreCompras
      const comprarPacotes = emEstoque >= estoqueIdeal ? 0 : ceil((estoqueIdeal - emEstoque) / p.unidadesPorPacote)
      const situacao: Situacao =
        emEstoque <= 0 ? 'Acabou' : emEstoque < metaVendaDia ? 'Repor hoje' : emEstoque < estoqueIdeal ? 'Repor logo' : 'OK'
      return {
        produto: p,
        totalComprado: comprado,
        totalVendido: vendido,
        emEstoque,
        metaVendaDia,
        estoqueIdeal,
        comprarPacotes,
        valorCompra: comprarPacotes * cents(p.precoPacote),
        situacao,
      }
    })
  return itens.sort((a, b) => ORDEM_SITUACAO[a.situacao] - ORDEM_SITUACAO[b.situacao] || a.produto.ordem - b.produto.ordem)
}

export function estoqueParado(d: Dados): number {
  const s = saldos(d.compras, d.vendas, d.produtos)
  let total = 0
  for (const p of d.produtos) {
    if (!vendavel(p)) continue
    const x = s.get(p.id)
    if (!x) continue
    const em = x.comprado - x.vendido
    if (em > 0) total += em * custoUnitario(p)
  }
  return cents(total)
}

// ---------------------------------------------------------------------
// Lista de compras (texto para WhatsApp)
// ---------------------------------------------------------------------
export function nomePacote(p: Produto, qtd: number): string {
  if (p.unidadesPorPacote === 1) return `${qtd} un.`
  if (p.tipo === 'Bebida') return `${qtd} ${qtd === 1 ? 'fardo' : 'fardos'}`
  return `${qtd} ${qtd === 1 ? 'pacote' : 'pacotes'}`
}

export function textoListaCompras(itens: ItemEstoque[], data: string): string {
  const linhas = itens.filter((i) => i.comprarPacotes > 0)
  const total = linhas.reduce((s, i) => s + i.valorCompra, 0)
  return [
    `Lista de compras – ${fmtDataCurta(data)}`,
    ...linhas.map((i) => `• ${i.produto.nome}: ${nomePacote(i.produto, i.comprarPacotes)} (${brl(i.valorCompra)})`),
    `Total: ${brl(total)}`,
  ].join('\n')
}
