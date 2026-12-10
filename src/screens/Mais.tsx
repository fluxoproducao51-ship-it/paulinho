import { useMemo, useRef, useState } from 'react'
import { Botao, Campo, Card, Folha, NumeroInput, Topo, Vazio, confirmar, cx, toast } from '../components/ui'
import { SeletorMes } from '../components/SeletorMes'
import ListaClientes from '../components/ListaClientes'
import { useCalculos } from '../lib/useCalculos'
import { excluirVenda, exportarJson, importarJson, salvarConfig, salvarVenda, useEstado, zerarLancamentos } from '../lib/store'
import { fatVenda, lucroVenda, totaisVendas } from '../lib/calc'
import { brl, brlReais, cents, diaSemana, fmtData, hoje, mesDe, percent } from '../lib/format'
import { irPara, useNav, voltar } from '../lib/nav'
import type { Config, Venda } from '../lib/types'
import { supabase } from '../lib/supabase'
import { COMPRAS_INICIAIS } from '../lib/seed'

// ---------------------------------------------------------------------
// Tema
// ---------------------------------------------------------------------
type Tema = 'auto' | 'claro' | 'escuro'
function lerTema(): Tema {
  try {
    return (localStorage.getItem('paulinho:tema') as Tema) || 'auto'
  } catch {
    return 'auto'
  }
}
export function aplicarTema(t: Tema) {
  try {
    localStorage.setItem('paulinho:tema', t)
  } catch {
    /* ok */
  }
  const escuro = t === 'escuro' || (t === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches)
  document.documentElement.classList.toggle('dark', escuro)
}

// ---------------------------------------------------------------------
// Menu
// ---------------------------------------------------------------------
export default function Mais({ email, onSair }: { email: string; onSair: () => void }) {
  const { pendentes, online, sincronizado } = useEstado()
  const [tema, setTema] = useState<Tema>(lerTema)
  const item = 'flex min-h-14 w-full items-center justify-between px-4 text-left active:bg-superficie-2'
  const itens: [string, string, string][] = [
    ['produtos', 'Produtos', 'Preços, pacotes, margem e preço sugerido'],
    ['config', 'Configurações', 'Meta, dias de trabalho, preço base'],
    ['historico', 'Histórico de vendas', 'Vendas por dia, editar ou excluir'],
    ['backup', 'Backup', 'Exportar e importar JSON, CSV'],
    ['zerar', 'Zerar lançamentos', 'Apagar vendas e compras de teste'],
  ]
  return (
    <div className="space-y-4">
      <Topo titulo="Mais" />
      <div className="divide-y divide-linha overflow-hidden rounded-2xl border border-linha bg-superficie">
        {itens.map(([rota, titulo, sub]) => (
          <button key={rota} type="button" className={item} onClick={() => irPara(`mais/${rota}`)}>
            <span>
              <span className="block font-semibold">{titulo}</span>
              <span className="text-sm text-suave">{sub}</span>
            </span>
            <span className="text-2xl text-suave">›</span>
          </button>
        ))}
      </div>

      <Card titulo="Tema">
        <div className="grid grid-cols-3 rounded-xl bg-superficie-2 p-1 text-sm font-semibold">
          {(['auto', 'claro', 'escuro'] as const).map((t) => (
            <button
              key={t}
              type="button"
              className={cx('min-h-10 rounded-lg capitalize', tema === t ? 'bg-superficie shadow-sm' : 'text-suave')}
              onClick={() => {
                setTema(t)
                aplicarTema(t)
              }}
            >
              {t === 'auto' ? 'Automático' : t}
            </button>
          ))}
        </div>
      </Card>

      <Card titulo="Conta">
        <p className="text-sm">
          Entrou como <b>{email}</b>
        </p>
        <p className="mt-1 text-sm text-suave">
          {!online ? 'Sem internet — os lançamentos ficam guardados e sobem quando voltar.' : pendentes > 0 ? `Enviando ${pendentes} lançamento(s)…` : sincronizado ? 'Tudo salvo na nuvem.' : 'Conectando…'}
        </p>
        <Botao
          variante="secundario"
          className="mt-3 w-full"
          onClick={() => {
            if (pendentes > 0 && !confirmar(`Ainda há ${pendentes} lançamento(s) não enviados. Se sair agora eles serão perdidos. Sair mesmo assim?`)) return
            onSair()
          }}
        >
          Sair
        </Botao>
      </Card>
    </div>
  )
}

// ---------------------------------------------------------------------
// Configurações
// ---------------------------------------------------------------------
export function Configuracoes() {
  const { dados } = useCalculos()
  const [c, setC] = useState<Config>(dados.config)
  const [margemPct, setMargemPct] = useState<number | null>(Math.round(dados.config.margemDesejada * 1000) / 10)
  const ok = c.metaLucroMensal > 0 && c.diasTrabalhoMes >= 1 && c.precoBaseEspetos > 0 && c.diasEntreCompras >= 1 && margemPct !== null && margemPct >= 0 && margemPct < 100

  return (
    <div className="space-y-4">
      <Topo titulo="Configurações" voltar={() => voltar()} />
      <Card>
        <div className="space-y-3">
          <Campo rotulo="Meta de lucro no mês">
            <NumeroInput prefixo="R$" valor={c.metaLucroMensal} onValor={(n) => setC({ ...c, metaLucroMensal: n ?? 0 })} />
          </Campo>
          <Campo rotulo="Dias de trabalho no mês">
            <NumeroInput inteiro valor={c.diasTrabalhoMes} onValor={(n) => setC({ ...c, diasTrabalhoMes: Math.round(n ?? 0) })} />
          </Campo>
          <Campo rotulo="Preço base dos espetos" dica="Vale para todo espeto sem preço próprio. Vendas já lançadas não mudam.">
            <NumeroInput prefixo="R$" valor={c.precoBaseEspetos} onValor={(n) => setC({ ...c, precoBaseEspetos: n ?? 0 })} />
          </Campo>
          <Campo rotulo="Margem desejada (%)" dica="Usada só para calcular o preço sugerido">
            <NumeroInput valor={margemPct} casas={0} onValor={setMargemPct} />
          </Campo>
          <Campo rotulo="Dias entre uma compra e outra" dica="Quantos dias o estoque deve durar depois de repor">
            <NumeroInput inteiro valor={c.diasEntreCompras} onValor={(n) => setC({ ...c, diasEntreCompras: Math.round(n ?? 0) })} />
          </Campo>
          <Botao
            className="w-full"
            disabled={!ok}
            onClick={() => {
              salvarConfig({ ...c, margemDesejada: (margemPct ?? 0) / 100 })
              toast('Configurações salvas')
            }}
          >
            Salvar
          </Botao>
        </div>
      </Card>
    </div>
  )
}

// ---------------------------------------------------------------------
// Histórico de vendas
// ---------------------------------------------------------------------
export function HistoricoVendas() {
  const { dados, produtoPorId } = useCalculos()
  const { mes } = useNav()
  const [aberto, setAberto] = useState<string | null>(null)
  const [editando, setEditando] = useState<Venda | null>(null)

  const dias = useMemo(() => {
    const m = new Map<string, Venda[]>()
    for (const v of dados.vendas.filter((v) => mesDe(v.data) === mes)) {
      if (!m.has(v.data)) m.set(v.data, [])
      m.get(v.data)!.push(v)
    }
    return [...m.entries()].sort((a, b) => b[0].localeCompare(a[0]))
  }, [dados.vendas, mes])
  const totalMes = totaisVendas(dias.flatMap(([, vs]) => vs))

  return (
    <div className="space-y-4">
      <Topo titulo="Histórico de vendas" voltar={() => voltar()} />
      <SeletorMes />
      <Card>
        <div className="grid grid-cols-3 gap-2 text-center">
          <div><div className="text-xs text-suave">Itens</div><div className="num font-bold">{totalMes.quantidade}</div></div>
          <div><div className="text-xs text-suave">Faturamento</div><div className="num font-bold">{brl(totalMes.faturamento)}</div></div>
          <div><div className="text-xs text-suave">Lucro bruto</div><div className="num font-bold">{brl(totalMes.lucro)}</div></div>
        </div>
      </Card>
      {dias.length === 0 && <Vazio>Nenhuma venda neste mês.</Vazio>}
      <div className="space-y-2">
        {dias.map(([dia, vs]) => {
          const t = totaisVendas(vs)
          const ab = aberto === dia
          return (
            <div key={dia} className="overflow-hidden rounded-2xl border border-linha bg-superficie">
              <button type="button" className="flex min-h-14 w-full items-center justify-between gap-2 px-4 py-2 text-left active:bg-superficie-2" onClick={() => setAberto(ab ? null : dia)}>
                <span>
                  <span className="font-bold">{fmtData(dia)}</span> <span className="text-sm capitalize text-suave">{diaSemana(dia)}</span>
                  <span className="block text-xs text-suave">
                    {t.quantidade} itens
                    {(() => {
                      const n = dados.pedidos.filter((p) => p.data === dia).length
                      return n ? ` · ${n} ${n === 1 ? 'cliente' : 'clientes'}` : ''
                    })()}
                  </span>
                </span>
                <span className="num text-right">
                  <span className="block font-bold">{brl(t.faturamento)}</span>
                  <span className="text-xs text-verde">lucro {brl(t.lucro)}</span>
                </span>
              </button>
              {ab && (
                <div className="space-y-3 border-t border-linha p-3">
                <ListaClientes data={dia} resumo={false} />
                <details className="rounded-2xl border border-linha px-3">
                <summary className="flex min-h-11 cursor-pointer items-center text-sm font-semibold text-suave">Itens do dia (editar ou excluir um item)</summary>
                <ul className="divide-y divide-linha border-t border-linha">
                  {[...vs]
                    .sort((a, b) => (produtoPorId.get(a.produtoId)?.ordem ?? 0) - (produtoPorId.get(b.produtoId)?.ordem ?? 0))
                    .map((v) => (
                      <li key={v.id}>
                        <button type="button" className="flex min-h-11 w-full items-center justify-between gap-2 py-1.5 text-left active:bg-superficie-2" onClick={() => setEditando(v)}>
                          <span className="min-w-0">
                            <span className="block truncate">{produtoPorId.get(v.produtoId)?.nome ?? '—'}</span>
                            <span className="num text-xs text-suave">
                              {v.quantidade} × {brlReais(v.precoUnitario)}
                            </span>
                          </span>
                          <span className="num shrink-0 text-right text-sm">
                            <span className="block">{brl(fatVenda(v))}</span>
                            <span className="text-xs text-suave">lucro {brl(lucroVenda(v))}</span>
                          </span>
                        </button>
                      </li>
                    ))}
                </ul>
                </details>
                </div>
              )}
            </div>
          )
        })}
      </div>

      <Folha aberta={!!editando} onFechar={() => setEditando(null)} titulo="Editar venda">
        {editando && <EditarVenda key={editando.id} venda={editando} nome={produtoPorId.get(editando.produtoId)?.nome ?? ''} onFechar={() => setEditando(null)} />}
      </Folha>
    </div>
  )
}

function EditarVenda({ venda, nome, onFechar }: { venda: Venda; nome: string; onFechar: () => void }) {
  const [v, setV] = useState(venda)
  const ok = Number.isInteger(v.quantidade) && v.quantidade > 0 && v.precoUnitario >= 0
  return (
    <div className="space-y-3">
      <p className="font-semibold">{nome}</p>
      <div className="grid grid-cols-2 gap-2">
        <Campo rotulo="Quantidade">
          <NumeroInput inteiro valor={v.quantidade} onValor={(n) => setV({ ...v, quantidade: n ?? 0 })} />
        </Campo>
        <Campo rotulo="Preço unitário">
          <NumeroInput prefixo="R$" valor={v.precoUnitario} onValor={(n) => setV({ ...v, precoUnitario: n ?? -1 })} />
        </Campo>
      </div>
      <Campo rotulo="Data">
        <input type="date" className="w-full min-h-11 rounded-xl border border-linha bg-superficie px-3" value={v.data} onChange={(e) => e.target.value && setV({ ...v, data: e.target.value })} />
      </Campo>
      <p className="num text-sm text-suave">
        Custo gravado: {brlReais(v.custoUnitario)} por unidade · margem {percent(v.precoUnitario > 0 ? (v.precoUnitario - v.custoUnitario) / v.precoUnitario : 0)}
      </p>
      <Botao
        className="w-full"
        disabled={!ok}
        onClick={() => {
          salvarVenda({ ...v, precoUnitario: cents(v.precoUnitario) / 100 })
          toast('Venda atualizada')
          onFechar()
        }}
      >
        Salvar
      </Botao>
      <Botao
        variante="perigo"
        className="w-full"
        onClick={() => {
          if (!confirmar('Excluir esta venda? O item volta para o estoque.')) return
          excluirVenda(venda.id)
          toast('Venda excluída')
          onFechar()
        }}
      >
        Excluir venda
      </Botao>
    </div>
  )
}

// ---------------------------------------------------------------------
// Backup
// ---------------------------------------------------------------------
function baixarArquivo(nome: string, conteudo: string, tipo: string) {
  const url = URL.createObjectURL(new Blob([conteudo], { type: tipo }))
  const a = document.createElement('a')
  a.href = url
  a.download = nome
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

const csvNum = (n: number, casas = 2) => n.toFixed(casas).replace('.', ',')
const csvTxt = (s: string) => `"${s.replace(/"/g, '""')}"`
function csv(cabecalho: string[], linhas: (string | number)[][]) {
  return '﻿' + [cabecalho.join(';'), ...linhas.map((l) => l.join(';'))].join('\r\n')
}

export function Backup() {
  const { dados, produtoPorId } = useCalculos()
  const { pendentes } = useEstado()
  const arquivo = useRef<HTMLInputElement>(null)
  const [importando, setImportando] = useState(false)
  const [confirmarImport, setConfirmarImport] = useState<string | null>(null)
  const sufixo = hoje()

  const csvVendas = () =>
    csv(
      ['Data', 'Produto', 'Tipo', 'Quantidade', 'Preço unitário', 'Custo unitário', 'Faturamento', 'Custo', 'Lucro'],
      [...dados.vendas]
        .sort((a, b) => a.data.localeCompare(b.data))
        .map((v) => {
          const p = produtoPorId.get(v.produtoId)
          const fat = fatVenda(v)
          const luc = lucroVenda(v)
          return [fmtData(v.data), csvTxt(p?.nome ?? ''), p?.tipo ?? '', v.quantidade, csvNum(v.precoUnitario), csvNum(v.custoUnitario, 4), csvNum(fat / 100), csvNum((fat - luc) / 100), csvNum(luc / 100)]
        }),
    )
  const csvCompras = () =>
    csv(
      ['Data', 'Produto', 'Tipo', 'Pacotes', 'Unidades', 'Valor pago'],
      [...dados.compras]
        .sort((a, b) => a.data.localeCompare(b.data))
        .map((c) => {
          const p = produtoPorId.get(c.produtoId)
          return [fmtData(c.data), csvTxt(p?.nome ?? ''), p?.tipo ?? '', csvNum(c.pacotes, 3), csvNum(c.pacotes * (p?.unidadesPorPacote ?? 1), 0), csvNum(c.valorPago)]
        }),
    )

  return (
    <div className="space-y-4">
      <Topo titulo="Backup" voltar={() => voltar()} />
      <Card titulo="Exportar">
        <p className="mb-3 text-sm text-suave">
          {dados.produtos.length} produtos · {dados.compras.length} compras · {dados.vendas.length} lançamentos de venda
        </p>
        <div className="grid gap-2">
          <Botao onClick={() => baixarArquivo(`espetinho-backup-${sufixo}.json`, exportarJson(), 'application/json')}>Baixar backup completo (JSON)</Botao>
          <div className="grid grid-cols-2 gap-2">
            <Botao variante="secundario" onClick={() => baixarArquivo(`vendas-${sufixo}.csv`, csvVendas(), 'text/csv;charset=utf-8')}>
              Vendas (CSV)
            </Botao>
            <Botao variante="secundario" onClick={() => baixarArquivo(`compras-${sufixo}.csv`, csvCompras(), 'text/csv;charset=utf-8')}>
              Compras (CSV)
            </Botao>
          </div>
        </div>
      </Card>

      <Card titulo="Importar">
        <p className="mb-3 text-sm text-suave">Restaura um backup JSON. Isso apaga tudo que está na nuvem hoje e coloca o conteúdo do arquivo no lugar.</p>
        <input
          ref={arquivo}
          type="file"
          accept="application/json,.json"
          className="hidden"
          onChange={async (e) => {
            const f = e.target.files?.[0]
            e.target.value = ''
            if (f) setConfirmarImport(await f.text())
          }}
        />
        <Botao variante="perigo" className="w-full" disabled={importando || pendentes > 0} onClick={() => arquivo.current?.click()}>
          {importando ? 'Importando…' : 'Escolher arquivo de backup'}
        </Botao>
        {pendentes > 0 && <p className="mt-2 text-xs text-suave">Espere os lançamentos pendentes subirem antes de importar.</p>}
      </Card>

      <Folha aberta={confirmarImport !== null} onFechar={() => setConfirmarImport(null)} titulo="Substituir todos os dados?">
        <p className="mb-4">Todas as vendas, compras, produtos e configurações atuais serão apagados e trocados pelos do arquivo. Não dá para desfazer. Se quiser, baixe um backup antes.</p>
        <div className="grid gap-2">
          <Botao
            variante="perigo"
            onClick={async () => {
              const texto = confirmarImport!
              setConfirmarImport(null)
              setImportando(true)
              try {
                await importarJson(texto)
                toast('Backup restaurado')
              } catch (err) {
                toast(`Erro: ${(err as Error).message}`, undefined, 6000)
              } finally {
                setImportando(false)
              }
            }}
          >
            Sim, substituir tudo
          </Botao>
          <Botao variante="secundario" onClick={() => setConfirmarImport(null)}>
            Cancelar
          </Botao>
        </div>
      </Folha>
    </div>
  )
}

// ---------------------------------------------------------------------
// Zerar lançamentos
// ---------------------------------------------------------------------
export function Zerar() {
  const { dados } = useCalculos()
  const { pendentes, online } = useEstado()
  const [vendas, setVendas] = useState(true)
  const [compras, setCompras] = useState(true)
  const [texto, setTexto] = useState('')
  const [rodando, setRodando] = useState(false)
  const pode = (vendas || compras) && texto.trim().toUpperCase() === 'ZERAR' && !rodando && pendentes === 0 && online

  const opcao = (marcado: boolean, set: (b: boolean) => void, titulo: string, sub: string) => (
    <label className="flex min-h-14 items-start gap-3 py-2">
      <input type="checkbox" className="mt-1 size-5 shrink-0 accent-[var(--brasa)]" checked={marcado} onChange={(e) => set(e.target.checked)} />
      <span>
        <span className="block font-semibold">{titulo}</span>
        <span className="text-sm text-suave">{sub}</span>
      </span>
    </label>
  )

  return (
    <div className="space-y-4">
      <Topo titulo="Zerar lançamentos" voltar={() => voltar()} />
      <Card>
        <p className="mb-2 text-sm text-suave">Use depois de fazer testes. Produtos, preços e configurações continuam iguais.</p>
        <div className="divide-y divide-linha">
          {opcao(vendas, setVendas, 'Apagar todas as vendas', `${dados.vendas.length} lançamento(s) de venda`)}
          {opcao(compras, setCompras, 'Voltar compras para a compra inicial', `Apaga as ${dados.compras.length} compra(s) e recoloca só a de 10/12/2026 (${brl(COMPRAS_INICIAIS.reduce((t, [, , v]) => t + cents(v), 0))}). O estoque volta ao inicial.`)}
        </div>
        <div className="mt-3">
          <Campo rotulo='Para confirmar, digite ZERAR'>
            <input className="w-full min-h-11 rounded-xl border border-linha bg-superficie px-3 uppercase" value={texto} onChange={(e) => setTexto(e.target.value)} autoCapitalize="characters" />
          </Campo>
        </div>
        <Botao
          variante="perigo"
          className="mt-3 w-full"
          disabled={!pode}
          onClick={async () => {
            setRodando(true)
            try {
              await zerarLancamentos({ vendas, compras })
              setTexto('')
              toast('Lançamentos zerados')
            } catch (err) {
              toast(`Erro: ${(err as Error).message}`, undefined, 6000)
            } finally {
              setRodando(false)
            }
          }}
        >
          {rodando ? 'Zerando…' : 'Zerar agora'}
        </Botao>
        {!online && <p className="mt-2 text-xs text-suave">Precisa de internet.</p>}
        {pendentes > 0 && <p className="mt-2 text-xs text-suave">Espere os lançamentos pendentes subirem.</p>}
        <p className="mt-3 text-xs text-suave">Não dá para desfazer. Se quiser guardar os dados, baixe um backup antes em Mais → Backup.</p>
      </Card>
    </div>
  )
}

export async function sair() {
  await supabase.auth.signOut()
}
