import type { Compra, Dados, Produto, Tipo } from './types'
import { CONFIG_PADRAO } from './types'

/** Mesmos dados de supabase/schema.sql — usados nos testes. */
const P: [string, Tipo, number, number, number | null, number | null][] = [
  ['Espeto de carne', 'Espeto', 3.5, 1, null, 30],
  ['Kafta', 'Espeto', 3, 1, null, 10],
  ['Linguiça', 'Espeto', 3, 1, null, 10],
  ['Frango', 'Espeto', 3, 1, null, 10],
  ['Coração', 'Espeto', 3, 1, null, 20],
  ['Medalhão', 'Espeto', 35.99, 10, null, 10],
  ['Queijo coalho', 'Espeto', 22.99, 7, null, 7],
  ['Pão de alho', 'Espeto', 17.5, 5, null, 10],
  ['Coca-Cola 200ml', 'Bebida', 25.08, 12, 4, 24],
  ['Brahma lata 350ml', 'Bebida', 59.22, 18, 5, 18],
  ['Skol lata', 'Bebida', 38.28, 12, 5, 24],
  ['Guaraná Antarctica lata', 'Bebida', 33.49, 12, 5, 12],
  ['Água mineral', 'Bebida', 11.88, 12, 2.5, 12],
  ['Refri 2L (copo 440ml)', 'Bebida', 22.14, 24, 4, 24],
  ['Papel alumínio', 'Insumo', 8.69, 1, null, null],
  ['Papel toalha', 'Insumo', 2.99, 1, null, null],
  ['Copo 440ml (pct 50)', 'Insumo', 14.99, 50, null, null],
  ['Canudo (pct)', 'Insumo', 9.99, 1, null, null],
  ['Carvão', 'Insumo', 9, 1, null, null],
]

/** Compra inicial de 10/12/2026: [produto, pacotes, valor pago]. */
export const COMPRAS_INICIAIS: [string, number, number][] = [
  ['Papel alumínio', 2, 17.38],
  ['Coca-Cola 200ml', 2, 50.16],
  ['Brahma lata 350ml', 1, 59.22],
  ['Skol lata', 2, 76.56],
  ['Guaraná Antarctica lata', 1, 33.49],
  ['Papel toalha', 3, 8.97],
  ['Copo 440ml (pct 50)', 1, 14.99],
  ['Canudo (pct)', 1, 9.99],
  ['Água mineral', 1, 11.88],
  ['Refri 2L (copo 440ml)', 1, 22.14],
  ['Espeto de carne', 30, 105],
  ['Kafta', 10, 30],
  ['Linguiça', 10, 30],
  ['Frango', 10, 30],
  ['Coração', 20, 60],
  ['Medalhão', 1, 35.99],
  ['Queijo coalho', 1, 22.99],
  ['Pão de alho', 2, 35],
  ['Carvão', 5, 45],
]

export function dadosIniciais(): Dados {
  const produtos: Produto[] = P.map(([nome, tipo, precoPacote, unidadesPorPacote, precoVenda, proporcaoVenda], i) => ({
    id: `p${i + 1}`,
    nome,
    tipo,
    precoPacote,
    unidadesPorPacote,
    precoVenda,
    proporcaoVenda,
    ativo: true,
    ordem: i + 1,
  }))
  const id = (nome: string) => produtos.find((p) => p.nome === nome)!.id
  const compras: Compra[] = COMPRAS_INICIAIS.map(([nome, pacotes, valorPago], i) => ({
    id: `c${i + 1}`,
    data: '2026-12-10',
    produtoId: id(nome),
    pacotes,
    valorPago,
  }))
  return { config: { ...CONFIG_PADRAO }, produtos, compras, vendas: [], pedidos: [] }
}
