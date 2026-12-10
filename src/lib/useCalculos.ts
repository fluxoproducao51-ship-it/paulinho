import { useMemo } from 'react'
import { useEstado } from './store'
import { estoque, estoqueParado, plano, resumoMes } from './calc'
import { hoje, mesDe } from './format'

/** Tudo que as telas precisam, recalculado só quando os dados mudam. */
export function useCalculos() {
  const { dados } = useEstado()
  const dataHoje = hoje()
  return useMemo(() => {
    const mesAtual = mesDe(dataHoje)
    const resumoAtual = resumoMes(dados, mesAtual, dataHoje)
    const planoAtual = plano(dados, resumoAtual.gastosInsumos)
    const itensEstoque = estoque(dados, planoAtual)
    const porProduto = new Map(itensEstoque.map((i) => [i.produto.id, i]))
    return {
      dados,
      dataHoje,
      mesAtual,
      resumoAtual,
      planoAtual,
      estoque: itensEstoque,
      estoquePorProduto: porProduto,
      estoqueParado: estoqueParado(dados),
      produtoPorId: new Map(dados.produtos.map((p) => [p.id, p])),
    }
  }, [dados, dataHoje])
}
