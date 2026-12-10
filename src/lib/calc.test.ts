import { describe, expect, it } from 'vitest'
import { dadosIniciais } from './seed'
import { derivados, estoque, plano, resumoMes, textoListaCompras, totaisVendas } from './calc'
import type { Dados, Venda } from './types'

const HOJE = '2026-12-10'
const MES = '2026-12'

function calcular(d: Dados) {
  const r = resumoMes(d, MES, HOJE)
  const pl = plano(d, r.gastosInsumos)
  return { r, pl, est: estoque(d, pl) }
}

function vender(d: Dados, nome: string, quantidade: number): Venda {
  const p = d.produtos.find((x) => x.nome === nome)!
  const der = derivados(p, d.config)
  return { id: 'v1', data: HOJE, produtoId: p.id, quantidade, precoUnitario: der.precoEfetivo, custoUnitario: Number(der.custoUnitario.toFixed(4)) }
}

describe('critérios de aceite', () => {
  it('1. estoque inicial, tudo OK', () => {
    const { est } = calcular(dadosIniciais())
    const esperado: Record<string, number> = {
      'Espeto de carne': 30, Kafta: 10, Linguiça: 10, Frango: 10, Coração: 20, Medalhão: 10, 'Queijo coalho': 7,
      'Pão de alho': 10, 'Coca-Cola 200ml': 24, 'Brahma lata 350ml': 18, 'Skol lata': 24, 'Guaraná Antarctica lata': 12,
      'Água mineral': 12, 'Refri 2L (copo 440ml)': 24,
    }
    expect(est).toHaveLength(14)
    for (const i of est) {
      expect(i.emEstoque, i.produto.nome).toBe(esperado[i.produto.nome])
      expect(i.situacao, i.produto.nome).toBe('OK')
    }
  })

  it('2. totais de compras e lucro inicial', () => {
    const { r } = calcular(dadosIniciais())
    expect(r.totalGastoCompras).toBe(69876) // R$ 653,76 da especificação + R$ 45,00 de carvão
    expect(r.gastosInsumos).toBe(9633)
    expect(r.lucroLiquido).toBe(-9633)
  })

  it('3. plano diário', () => {
    const { pl } = calcular(dadosIniciais())
    expect(pl.lucroNecessarioDia).toBe(12982)
    expect(pl.espetosPorDia).toBe(30)
    expect(pl.bebidasPorDia).toBe(29)
    expect(pl.lucroDoPlanoDia).toBe(14263)
  })

  it('4. vender 10 espetos de carne', () => {
    const d = dadosIniciais()
    const v = vender(d, 'Espeto de carne', 10)
    d.vendas.push(v)
    const t = totaisVendas([v])
    expect(t.faturamento).toBe(6000)
    expect(t.custo).toBe(3500)
    expect(t.lucro).toBe(2500)
    const { est } = calcular(d)
    expect(est.find((i) => i.produto.nome === 'Espeto de carne')!.emEstoque).toBe(20)
  })

  it('5. preço base R$ 7 muda espetos, não as vendas registradas', () => {
    const d = dadosIniciais()
    d.vendas.push(vender(d, 'Espeto de carne', 10))
    d.config.precoBaseEspetos = 7
    const carne = d.produtos.find((p) => p.nome === 'Espeto de carne')!
    expect(derivados(carne, d.config).precoEfetivo).toBe(7)
    expect(derivados(d.produtos.find((p) => p.nome === 'Kafta')!, d.config).precoEfetivo).toBe(7)
    expect(totaisVendas(d.vendas).faturamento).toBe(6000)
  })

  it('6. meta R$ 3.000 recalcula plano e estoque ideal', () => {
    const d = dadosIniciais()
    const antes = calcular(d)
    d.config.metaLucroMensal = 3000
    const depois = calcular(d)
    expect(depois.pl.lucroNecessarioDia).toBe(15482)
    expect(depois.pl.espetosPorDia + depois.pl.bebidasPorDia).toBeGreaterThan(antes.pl.espetosPorDia + antes.pl.bebidasPorDia)
    const ideal = (x: typeof antes) => x.est.reduce((s, i) => s + i.estoqueIdeal, 0)
    expect(ideal(depois)).toBeGreaterThan(ideal(antes))
  })

  it('preço sugerido em múltiplos de 0,50', () => {
    const d = dadosIniciais()
    const med = derivados(d.produtos.find((p) => p.nome === 'Medalhão')!, d.config)
    expect(med.precoSugerido).toBe(7.5) // 3,599 / 0,5 = 7,198 -> 7,50
    const carne = derivados(d.produtos[0], d.config)
    expect(carne.precoSugerido).toBe(7)
    expect(carne.abaixoDoSugerido).toBe(true)
  })
})

describe('lista de compras', () => {
  it('7. gera texto para WhatsApp', () => {
    const d = dadosIniciais()
    d.vendas.push(vender(d, 'Espeto de carne', 12))
    const skol = d.produtos.find((p) => p.nome === 'Skol lata')!
    d.vendas.push({ ...vender(d, 'Skol lata', 10), id: 'v2', produtoId: skol.id })
    const { est } = calcular(d)
    expect(textoListaCompras(est, '2026-12-12')).toBe(
      ['Lista de compras – 12/12', '• Espeto de carne: 6 un. (R$ 21,00)', '• Skol lata: 1 fardo (R$ 38,28)', 'Total: R$ 59,28'].join('\n'),
    )
  })
})
