/**
 * Camada de dados: Supabase + cópia local + fila de envio (funciona offline).
 *
 * - `servidor` é a última cópia baixada do Supabase.
 * - `fila` são as alterações feitas aqui e ainda não confirmadas pelo servidor.
 * - O que a tela mostra é `servidor` com a `fila` aplicada por cima, então todo
 *   toque aparece na hora, mesmo sem internet. A fila é enviada em segundo plano.
 */
import { useSyncExternalStore } from 'react'
import { modoDemo, supabase } from './supabase'
import { COMPRAS_INICIAIS, dadosIniciais } from './seed'
import type { Compra, Config, Dados, Pedido, Produto, Venda } from './types'
import { CONFIG_PADRAO } from './types'
import { cents, uuid } from './format'
import { derivados } from './calc'

type Tabela = 'produtos' | 'compras' | 'vendas' | 'pedidos'
type Item = Produto | Compra | Venda | Pedido

export type Op =
  | { opId: string; tabela: Tabela; tipo: 'upsert'; item: Item }
  | { opId: string; tabela: Tabela; tipo: 'delete'; id: string }
  | { opId: string; tabela: 'configuracoes'; tipo: 'upsert'; item: Config }

export interface Desfazer {
  descricao: string
  antes: Venda | null
  depois: Venda | null
}

export interface Estado {
  dados: Dados
  carregado: boolean // já tem dados (do cache ou do servidor)
  sincronizado: boolean // já falou com o servidor nesta sessão
  pendentes: number
  online: boolean
  erro: string | null
  desfazer: Desfazer[]
  semPedidos: boolean // tabela de pedidos ainda não existe no banco (falta rodar pedidos.sql)
}

const CHAVE_CACHE = modoDemo ? 'paulinho:demo' : 'paulinho:v1'
const VAZIO: Dados = { config: { ...CONFIG_PADRAO }, produtos: [], compras: [], vendas: [], pedidos: [] }

/** Garante todas as listas (cache de versões antigas não tem `pedidos`). */
function normalizar(d: Partial<Dados>): Dados {
  return { config: d.config ?? { ...CONFIG_PADRAO }, produtos: d.produtos ?? [], compras: d.compras ?? [], vendas: d.vendas ?? [], pedidos: d.pedidos ?? [] }
}

// ---------------------------------------------------------------------
// Conversão banco <-> app
// ---------------------------------------------------------------------
/* eslint-disable @typescript-eslint/no-explicit-any */
const n = (x: any) => (x === null || x === undefined ? null : Number(x))

const deDb = {
  config: (r: any): Config => ({
    metaLucroMensal: Number(r.meta_lucro_mensal),
    diasTrabalhoMes: Number(r.dias_trabalho_mes),
    precoBaseEspetos: Number(r.preco_base_espetos),
    margemDesejada: Number(r.margem_desejada),
    diasEntreCompras: Number(r.dias_entre_compras),
  }),
  produtos: (r: any): Produto => ({
    id: r.id,
    nome: r.nome,
    tipo: r.tipo,
    precoPacote: Number(r.preco_pacote),
    unidadesPorPacote: Number(r.unidades_por_pacote),
    precoVenda: n(r.preco_venda),
    proporcaoVenda: n(r.proporcao_venda),
    ativo: r.ativo,
    ordem: Number(r.ordem),
  }),
  compras: (r: any): Compra => ({
    id: r.id,
    data: r.data,
    produtoId: r.produto_id,
    pacotes: Number(r.pacotes),
    valorPago: Number(r.valor_pago),
    createdAt: r.created_at,
  }),
  vendas: (r: any): Venda => ({
    id: r.id,
    data: r.data,
    produtoId: r.produto_id,
    quantidade: Number(r.quantidade),
    precoUnitario: Number(r.preco_unitario),
    custoUnitario: Number(r.custo_unitario),
    pedidoId: r.pedido_id ?? null,
    createdAt: r.created_at,
  }),
  pedidos: (r: any): Pedido => ({
    id: r.id,
    data: r.data,
    numero: Number(r.numero),
    cliente: r.cliente ?? null,
    createdAt: r.created_at,
  }),
}

const paraDb = {
  configuracoes: (c: Config) => ({
    id: 1,
    meta_lucro_mensal: c.metaLucroMensal,
    dias_trabalho_mes: c.diasTrabalhoMes,
    preco_base_espetos: c.precoBaseEspetos,
    margem_desejada: c.margemDesejada,
    dias_entre_compras: c.diasEntreCompras,
    updated_at: new Date().toISOString(),
  }),
  produtos: (p: Produto) => ({
    id: p.id,
    nome: p.nome,
    tipo: p.tipo,
    preco_pacote: p.precoPacote,
    unidades_por_pacote: p.unidadesPorPacote,
    preco_venda: p.precoVenda,
    proporcao_venda: p.proporcaoVenda,
    ativo: p.ativo,
    ordem: p.ordem,
  }),
  compras: (c: Compra) => ({
    id: c.id,
    data: c.data,
    produto_id: c.produtoId,
    pacotes: c.pacotes,
    valor_pago: c.valorPago,
    ...(c.createdAt ? { created_at: c.createdAt } : {}),
  }),
  vendas: (v: Venda) => ({
    id: v.id,
    data: v.data,
    produto_id: v.produtoId,
    quantidade: v.quantidade,
    preco_unitario: v.precoUnitario,
    custo_unitario: v.custoUnitario,
    ...(v.pedidoId ? { pedido_id: v.pedidoId } : {}),
    ...(v.createdAt ? { created_at: v.createdAt } : {}),
  }),
  pedidos: (p: Pedido) => ({
    id: p.id,
    data: p.data,
    numero: p.numero,
    cliente: p.cliente,
    ...(p.createdAt ? { created_at: p.createdAt } : {}),
  }),
}
/* eslint-enable @typescript-eslint/no-explicit-any */

// ---------------------------------------------------------------------
// Estado
// ---------------------------------------------------------------------
let servidor: Dados = VAZIO
let fila: Op[] = []
let estado: Estado = {
  dados: VAZIO,
  carregado: false,
  sincronizado: false,
  pendentes: 0,
  online: typeof navigator === 'undefined' ? true : navigator.onLine,
  erro: null,
  desfazer: [],
  semPedidos: false,
}
const ouvintes = new Set<() => void>()

function emitir(parcial: Partial<Estado> = {}) {
  estado = { ...estado, ...parcial, dados: aplicarFila(servidor, fila), pendentes: fila.length }
  ouvintes.forEach((f) => f())
}

function salvarCache() {
  try {
    localStorage.setItem(CHAVE_CACHE, JSON.stringify({ servidor, fila }))
  } catch {
    /* sem espaço ou bloqueado: segue sem cache */
  }
}

function lerCache() {
  try {
    const raw = localStorage.getItem(CHAVE_CACHE)
    if (!raw) return
    const c = JSON.parse(raw)
    if (c?.servidor) servidor = normalizar(c.servidor)
    if (Array.isArray(c?.fila)) fila = c.fila
    emitir({ carregado: servidor.produtos.length > 0 })
  } catch {
    /* cache corrompido: ignora */
  }
}

function aplicar(d: Dados, op: Op): Dados {
  if (op.tabela === 'configuracoes') return { ...d, config: op.item as Config }
  const lista = d[op.tabela] as Item[]
  if (op.tipo === 'delete') return { ...d, [op.tabela]: lista.filter((x) => x.id !== op.id) }
  const item = op.item as Item
  const i = lista.findIndex((x) => x.id === item.id)
  const nova = i >= 0 ? lista.map((x, k) => (k === i ? item : x)) : [...lista, item]
  return { ...d, [op.tabela]: nova }
}

function aplicarFila(d: Dados, ops: Op[]): Dados {
  return ops.reduce(aplicar, d)
}

const chaveOp = (op: Op) => `${op.tabela}:${op.tipo === 'delete' ? op.id : op.tabela === 'configuracoes' ? 1 : (op.item as Item).id}`

/** Junta alterações seguidas do mesmo registro (ex.: vários toques no +). */
function enfileirar(ops: Op[]) {
  for (const op of ops) {
    if (op.tipo === 'upsert') {
      const k = chaveOp(op)
      let j = fila.length - 1
      while (j >= 0 && chaveOp(fila[j]) !== k) j--
      // só junta se esse registro não está no lote que está sendo enviado agora
      if (j >= emVoo && fila[j].tipo === 'upsert') {
        fila[j] = { ...fila[j], item: op.item } as Op
        continue
      }
    }
    fila.push(op)
  }
  salvarCache()
  emitir()
  agendarEnvio(0)
}

// ---------------------------------------------------------------------
// Envio da fila
// ---------------------------------------------------------------------
let enviando = false
let emVoo = 0 // quantas operações do começo da fila estão sendo enviadas agora
let timerEnvio: ReturnType<typeof setTimeout> | null = null
let geracao = 0 // aumenta a cada envio confirmado (evita sobrescrever com download antigo)

function agendarEnvio(ms: number) {
  if (timerEnvio) clearTimeout(timerEnvio)
  timerEnvio = setTimeout(() => void enviarFila(), ms)
}

function erroDeRede(e: { code?: string; message?: string } | null): boolean {
  if (!e) return false
  if (e.code === 'PGRST301' || e.code === 'PGRST303') return true // token expirado: tenta de novo
  if (e.code && /^(\d{5}|PGRST\d+|[0-9A-Z]{5})$/.test(e.code)) return false
  return true
}

async function enviarFila() {
  if (enviando || fila.length === 0) return
  if (modoDemo) {
    servidor = aplicarFila(servidor, fila)
    fila = []
    salvarCache()
    emitir()
    return
  }
  enviando = true
  try {
    while (fila.length > 0) {
      // agrupa operações seguidas da mesma tabela e tipo num só pedido
      const primeira = fila[0]
      let k = 1
      while (k < fila.length && fila[k].tabela === primeira.tabela && fila[k].tipo === primeira.tipo && k < 500) k++
      const lote = fila.slice(0, k)
      emVoo = lote.length

      let erro: { code?: string; message?: string } | null = null
      if (primeira.tabela === 'configuracoes') {
        const last = lote[lote.length - 1] as Extract<Op, { tabela: 'configuracoes' }>
        ;({ error: erro } = await supabase.from('configuracoes').upsert(paraDb.configuracoes(last.item)))
      } else if (primeira.tipo === 'delete') {
        const ids = lote.map((o) => (o as Extract<Op, { tipo: 'delete' }>).id)
        ;({ error: erro } = await supabase.from(primeira.tabela).delete().in('id', ids))
      } else {
        const conv = paraDb[primeira.tabela] as (x: Item) => object
        const linhas = lote.map((o) => conv((o as Extract<Op, { tipo: 'upsert' }>).item as Item))
        ;({ error: erro } = await supabase.from(primeira.tabela).upsert(linhas))
      }

      emVoo = 0
      if (erro && erroDeRede(erro)) {
        emitir({ online: false })
        agendarEnvio(8000)
        return
      }
      // confirmado (ou recusado de vez): tira da fila
      fila = fila.slice(lote.length)
      if (erro) {
        console.error('Falha ao salvar', erro)
        emitir({ erro: `Não foi possível salvar: ${erro.message ?? 'erro desconhecido'}` })
        salvarCache()
        void baixar()
      } else {
        servidor = lote.reduce(aplicar, servidor)
        geracao++
        salvarCache()
        emitir({ online: true })
      }
    }
  } catch (e) {
    console.error(e)
    emitir({ online: false })
    agendarEnvio(8000)
  } finally {
    emVoo = 0
    enviando = false
  }
}

// ---------------------------------------------------------------------
// Download
// ---------------------------------------------------------------------
async function baixarTudo(tabela: string, ordem: string) {
  const linhas: unknown[] = []
  for (let de = 0; ; de += 1000) {
    const { data, error } = await supabase.from(tabela).select('*').order(ordem).range(de, de + 999)
    if (error) throw error
    linhas.push(...(data ?? []))
    if (!data || data.length < 1000) break
  }
  return linhas
}

let baixando: Promise<void> | null = null

export function baixar(): Promise<void> {
  if (baixando) return baixando
  if (modoDemo) {
    if (servidor.produtos.length === 0) servidor = dadosIniciais()
    salvarCache()
    emitir({ carregado: true, sincronizado: true, online: true })
    return Promise.resolve()
  }
  baixando = (async () => {
    try {
      for (let tentativa = 0; tentativa < 3; tentativa++) {
        const g = geracao
        const [cfg, produtos, compras, vendas] = await Promise.all([
          supabase.from('configuracoes').select('*').eq('id', 1).maybeSingle(),
          baixarTudo('produtos', 'ordem'),
          baixarTudo('compras', 'created_at'),
          baixarTudo('vendas', 'created_at'),
        ])
        let pedidos: unknown[] = []
        let semPedidos = false
        try {
          pedidos = await baixarTudo('pedidos', 'created_at')
        } catch (e) {
          if ((e as { code?: string }).code === 'PGRST205') semPedidos = true
          else throw e
        }
        if (cfg.error) throw cfg.error
        if (g !== geracao) continue // algo foi salvo no meio do download: baixa de novo
        servidor = {
          config: cfg.data ? deDb.config(cfg.data) : { ...CONFIG_PADRAO },
          produtos: produtos.map(deDb.produtos),
          compras: compras.map(deDb.compras),
          vendas: vendas.map(deDb.vendas),
          pedidos: pedidos.map(deDb.pedidos),
        }
        salvarCache()
        emitir({ carregado: true, sincronizado: true, online: true, semPedidos })
        break
      }
    } catch (e) {
      const err = e as { code?: string; message?: string }
      if (erroDeRede(err)) emitir({ online: false })
      else emitir({ erro: `Erro ao carregar: ${err.message}` })
    } finally {
      baixando = null
    }
  })()
  return baixando
}

// ---------------------------------------------------------------------
// Início / encerramento
// ---------------------------------------------------------------------
let iniciado = false
let canal: ReturnType<typeof supabase.channel> | null = null
let timerRealtime: ReturnType<typeof setTimeout> | null = null

export function iniciar() {
  if (iniciado) return
  iniciado = true
  lerCache()
  void baixar().then(() => agendarEnvio(0))

  window.addEventListener('online', () => {
    emitir({ online: true })
    agendarEnvio(0)
    void baixar()
  })
  window.addEventListener('offline', () => emitir({ online: false }))
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      agendarEnvio(0)
      void baixar()
    }
  })

  if (modoDemo) return
  // outro aparelho mudou algo: baixa de novo (com um pequeno atraso para juntar eventos)
  canal = supabase.channel('mudancas')
  for (const t of ['configuracoes', 'produtos', 'compras', 'pedidos', 'vendas']) {
    canal.on('postgres_changes', { event: '*', schema: 'public', table: t }, () => {
      if (timerRealtime) clearTimeout(timerRealtime)
      timerRealtime = setTimeout(() => {
        if (fila.length === 0) void baixar()
      }, 1200)
    })
  }
  canal.subscribe()
}

export function limparLocal() {
  try {
    localStorage.removeItem(CHAVE_CACHE)
  } catch {
    /* nada */
  }
  servidor = VAZIO
  fila = []
  if (canal) void supabase.removeChannel(canal)
  canal = null
  iniciado = false
  emitir({ carregado: false, sincronizado: false, desfazer: [] })
}

export function limparErro() {
  emitir({ erro: null })
}

export function useEstado(): Estado {
  return useSyncExternalStore(
    (f) => {
      ouvintes.add(f)
      return () => ouvintes.delete(f)
    },
    () => estado,
  )
}

export function getEstado(): Estado {
  return estado
}

// ---------------------------------------------------------------------
// Ações
// ---------------------------------------------------------------------
type SemId<T> = T extends Op ? Omit<T, 'opId'> : never
const op = (o: SemId<Op>): Op => ({ ...o, opId: uuid() }) as Op

export function salvarConfig(c: Config) {
  enfileirar([op({ tabela: 'configuracoes', tipo: 'upsert', item: c })])
}

export function salvarProduto(p: Produto) {
  enfileirar([op({ tabela: 'produtos', tipo: 'upsert', item: p })])
}

export function salvarCompras(compras: Compra[], produtosAtualizados: Produto[] = []) {
  enfileirar([
    ...produtosAtualizados.map((p) => op({ tabela: 'produtos', tipo: 'upsert', item: p })),
    ...compras.map((c) => op({ tabela: 'compras', tipo: 'upsert', item: c })),
  ])
}

export function excluirCompra(id: string) {
  enfileirar([op({ tabela: 'compras', tipo: 'delete', id })])
}

export function salvarVenda(v: Venda) {
  enfileirar([op({ tabela: 'vendas', tipo: 'upsert', item: v })])
}

export function excluirVenda(id: string) {
  enfileirar([op({ tabela: 'vendas', tipo: 'delete', id })])
}

/** Aplica uma mudança de venda (antes -> depois) e devolve o registro para desfazer. */
function trocarVenda(antes: Venda | null, depois: Venda | null) {
  if (depois) salvarVenda(depois)
  else if (antes) excluirVenda(antes.id)
}

/**
 * Soma (delta > 0) ou tira (delta < 0) unidades da venda de um produto num dia.
 * Acumula na linha do dia que tem o mesmo preço/custo atual; se o preço mudou, abre outra linha.
 */
export function ajustarVenda(produto: Produto, data: string, delta: number, desc?: string): boolean {
  const d = estado.dados
  const der = derivados(produto, d.config)
  const preco = Math.round(der.precoEfetivo * 100) / 100
  const custo = Math.round(der.custoUnitario * 10000) / 10000
  const doDia = d.vendas
    .filter((v) => v.data === data && v.produtoId === produto.id)
    .sort((a, b) => (a.createdAt ?? '').localeCompare(b.createdAt ?? ''))

  let antes: Venda | null = null
  let depois: Venda | null = null
  const avulsas = doDia.filter((v) => !v.pedidoId)
  if (delta > 0) {
    antes = [...avulsas].reverse().find((v) => cents(v.precoUnitario) === cents(preco) && Math.round(v.custoUnitario * 10000) === Math.round(custo * 10000)) ?? null
    depois = antes
      ? { ...antes, quantidade: antes.quantidade + delta }
      : { id: uuid(), data, produtoId: produto.id, quantidade: delta, precoUnitario: preco, custoUnitario: custo, createdAt: new Date().toISOString() }
  } else if (delta < 0) {
    antes = avulsas[avulsas.length - 1] ?? doDia[doDia.length - 1] ?? null
    if (!antes) return false
    const q = antes.quantidade + delta
    depois = q > 0 ? { ...antes, quantidade: q } : null
  } else return false

  trocarVenda(antes, depois)
  const descricao = desc ?? `${delta > 0 ? '+' : '−'}${Math.abs(delta)} ${produto.nome}`
  emitir({ desfazer: [...estado.desfazer, { descricao, antes, depois }].slice(-50) })
  return true
}

export function desfazerUltimo(): string | null {
  const ultimo = estado.desfazer[estado.desfazer.length - 1]
  if (!ultimo) return null
  const { antes, depois } = ultimo
  if (antes) salvarVenda(antes)
  else if (depois) excluirVenda(depois.id)
  emitir({ desfazer: estado.desfazer.slice(0, -1) })
  return ultimo.descricao
}

/** Fechamento do dia: define o total de cada produto no dia. */
export function definirTotaisDoDia(data: string, totais: Map<string, number>) {
  const d = estado.dados
  for (const [produtoId, alvo] of totais) {
    const atual = d.vendas.filter((v) => v.data === data && v.produtoId === produtoId).reduce((s, v) => s + v.quantidade, 0)
    const p = d.produtos.find((x) => x.id === produtoId)
    if (!p || alvo === atual) continue
    let falta = alvo - atual
    if (falta > 0) {
      ajustarVenda(p, data, falta, `Fechamento: ${p.nome}`)
      continue
    }
    // tirar unidades: das linhas mais recentes para as mais antigas
    while (falta < 0) {
      const linhas = estado.dados.vendas
        .filter((v) => v.data === data && v.produtoId === produtoId)
        .sort((a, b) => (a.createdAt ?? '').localeCompare(b.createdAt ?? ''))
      const ult = linhas[linhas.length - 1]
      if (!ult) break
      const tirar = Math.min(ult.quantidade, -falta)
      ajustarVenda(p, data, -tirar, `Fechamento: ${p.nome}`)
      falta += tirar
    }
  }
}

// ---------------------------------------------------------------------
// Backup
// ---------------------------------------------------------------------
export function exportarJson(): string {
  return JSON.stringify({ app: 'espetinho-do-paulinho', versao: 1, exportadoEm: new Date().toISOString(), dados: estado.dados }, null, 2)
}

/** Substitui TUDO no servidor pelos dados do backup. Precisa estar online. */
export async function importarJson(texto: string): Promise<void> {
  const j = JSON.parse(texto)
  const bruto = j?.dados ?? j
  const d: Dados = bruto ? normalizar(bruto) : bruto
  if (!d || !Array.isArray(d.produtos) || !Array.isArray(d.compras) || !Array.isArray(d.vendas) || !d.config) {
    throw new Error('Arquivo não parece um backup deste app.')
  }
  if (fila.length > 0) throw new Error('Ainda há lançamentos sendo enviados. Espere sincronizar e tente de novo.')
  if (modoDemo) {
    servidor = d
    salvarCache()
    emitir({ desfazer: [] })
    return
  }

  const nil = '00000000-0000-0000-0000-000000000000'
  const rodar = async (p: PromiseLike<{ error: unknown }>) => {
    const { error } = await p
    if (error) throw new Error((error as { message?: string }).message ?? 'erro ao importar')
  }
  await rodar(supabase.from('vendas').delete().neq('id', nil))
  if (!estado.semPedidos) await rodar(supabase.from('pedidos').delete().neq('id', nil))
  await rodar(supabase.from('compras').delete().neq('id', nil))
  await rodar(supabase.from('produtos').delete().neq('id', nil))
  await rodar(supabase.from('configuracoes').upsert(paraDb.configuracoes(d.config)))
  const emLotes = async (tabela: Tabela, linhas: object[]) => {
    for (let i = 0; i < linhas.length; i += 500) await rodar(supabase.from(tabela).insert(linhas.slice(i, i + 500)))
  }
  await emLotes('produtos', d.produtos.map(paraDb.produtos))
  await emLotes('compras', d.compras.map(paraDb.compras))
  if (!estado.semPedidos) await emLotes('pedidos', d.pedidos.map(paraDb.pedidos))
  await emLotes('vendas', d.vendas.map((v) => paraDb.vendas(estado.semPedidos ? { ...v, pedidoId: null } : v)))
  geracao++
  emitir({ desfazer: [] })
  await baixar()
}

// ---------------------------------------------------------------------
// Zerar lançamentos (para testes)
// ---------------------------------------------------------------------
/**
 * Apaga as vendas e/ou volta as compras para a compra inicial de 10/12/2026.
 * Produtos e configurações não mudam. Precisa estar online.
 */
export async function zerarLancamentos(opcoes: { vendas: boolean; compras: boolean }): Promise<void> {
  if (fila.length > 0) throw new Error('Ainda há lançamentos sendo enviados. Espere sincronizar e tente de novo.')
  const porNome = new Map(servidor.produtos.map((p) => [p.nome, p.id]))
  const base = Date.now()
  const comprasIniciais: Compra[] = COMPRAS_INICIAIS.filter(([nome]) => porNome.has(nome)).map(([nome, pacotes, valorPago], i) => ({
    id: uuid(),
    data: '2026-12-10',
    produtoId: porNome.get(nome)!,
    pacotes,
    valorPago,
    createdAt: new Date(base + i).toISOString(),
  }))

  if (modoDemo) {
    servidor = {
      ...servidor,
      vendas: opcoes.vendas ? [] : servidor.vendas,
      pedidos: opcoes.vendas ? [] : servidor.pedidos,
      compras: opcoes.compras ? comprasIniciais : servidor.compras,
    }
    salvarCache()
    emitir({ desfazer: [] })
    return
  }

  const nil = '00000000-0000-0000-0000-000000000000'
  const rodar = async (p: PromiseLike<{ error: { message?: string } | null }>) => {
    const { error } = await p
    if (error) throw new Error(error.message ?? 'erro ao zerar')
  }
  if (opcoes.vendas) {
    await rodar(supabase.from('vendas').delete().neq('id', nil))
    if (!estado.semPedidos) await rodar(supabase.from('pedidos').delete().neq('id', nil))
  }
  if (opcoes.compras) {
    await rodar(supabase.from('compras').delete().neq('id', nil))
    await rodar(supabase.from('compras').insert(comprasIniciais.map(paraDb.compras)))
  }
  geracao++
  emitir({ desfazer: [] })
  await baixar()
}

// ---------------------------------------------------------------------
// Venda por cliente (pedido)
// ---------------------------------------------------------------------
export interface ItemCarrinho {
  produto: Produto
  quantidade: number
}

/** Próximo número de cliente do dia. */
export function proximoNumero(data: string): number {
  return estado.dados.pedidos.filter((p) => p.data === data).reduce((m, p) => Math.max(m, p.numero), 0) + 1
}

/** Grava o pedido do cliente com o preço e o custo de agora. Devolve o pedido criado. */
export function finalizarPedido(data: string, itens: ItemCarrinho[], cliente: string | null): Pedido | null {
  const validos = itens.filter((i) => i.quantidade > 0)
  if (validos.length === 0) return null
  if (estado.semPedidos) throw new Error('Falta rodar o arquivo supabase/pedidos.sql no Supabase.')
  const agora = Date.now()
  const pedido: Pedido = {
    id: uuid(),
    data,
    numero: proximoNumero(data),
    cliente: cliente?.trim() || null,
    createdAt: new Date(agora).toISOString(),
  }
  const config = estado.dados.config
  const vendas: Venda[] = validos.map((i, k) => {
    const der = derivados(i.produto, config)
    return {
      id: uuid(),
      data,
      produtoId: i.produto.id,
      pedidoId: pedido.id,
      quantidade: i.quantidade,
      precoUnitario: Math.round(der.precoEfetivo * 100) / 100,
      custoUnitario: Math.round(der.custoUnitario * 10000) / 10000,
      createdAt: new Date(agora + k + 1).toISOString(),
    }
  })
  enfileirar([op({ tabela: 'pedidos', tipo: 'upsert', item: pedido }), ...vendas.map((v) => op({ tabela: 'vendas', tipo: 'upsert', item: v }))])
  return pedido
}

/** Apaga o pedido e as vendas dele (o estoque volta). */
export function excluirPedido(id: string) {
  const vendas = estado.dados.vendas.filter((v) => v.pedidoId === id)
  enfileirar([...vendas.map((v) => op({ tabela: 'vendas', tipo: 'delete', id: v.id })), op({ tabela: 'pedidos', tipo: 'delete', id })])
}

export function salvarPedido(p: Pedido) {
  enfileirar([op({ tabela: 'pedidos', tipo: 'upsert', item: p })])
}
