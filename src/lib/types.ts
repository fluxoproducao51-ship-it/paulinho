export type Tipo = 'Espeto' | 'Bebida' | 'Insumo'

export interface Config {
  metaLucroMensal: number
  diasTrabalhoMes: number
  precoBaseEspetos: number
  margemDesejada: number
  diasEntreCompras: number
}

export interface Produto {
  id: string
  nome: string
  tipo: Tipo
  precoPacote: number
  unidadesPorPacote: number
  precoVenda: number | null
  proporcaoVenda: number | null
  ativo: boolean
  ordem: number
}

export interface Compra {
  id: string
  data: string // AAAA-MM-DD
  produtoId: string
  pacotes: number
  valorPago: number
  createdAt?: string
}

export interface Pedido {
  id: string
  data: string // AAAA-MM-DD
  numero: number // cliente nº do dia
  cliente: string | null // nome ou mesa (opcional)
  createdAt?: string
}

export interface Venda {
  id: string
  data: string // AAAA-MM-DD
  produtoId: string
  pedidoId?: string | null // venda feita por cliente (null = fechamento do dia)
  quantidade: number
  precoUnitario: number
  custoUnitario: number
  createdAt?: string
}

export interface Dados {
  config: Config
  produtos: Produto[]
  compras: Compra[]
  vendas: Venda[]
  pedidos: Pedido[]
}

export const CONFIG_PADRAO: Config = {
  metaLucroMensal: 2500,
  diasTrabalhoMes: 20,
  precoBaseEspetos: 6,
  margemDesejada: 0.5,
  diasEntreCompras: 3,
}
