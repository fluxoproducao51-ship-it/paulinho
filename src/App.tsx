import { useEffect, useState, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { modoDemo, supabase, supabaseConfigurado } from './lib/supabase'
import { iniciar, limparErro, limparLocal, useEstado } from './lib/store'
import { irPara, useNav, type Aba } from './lib/nav'
import { Botao, Toasts, cx } from './components/ui'
import { Chama, IconeCompras, IconeEstoque, IconeInicio, IconeMais, IconeVender } from './components/icones'
import Login, { Tela } from './screens/Login'
import Inicio from './screens/Inicio'
import Vender from './screens/Vender'
import Estoque from './screens/Estoque'
import Compras from './screens/Compras'
import Produtos from './screens/Produtos'
import Mais, { Backup, Configuracoes, HistoricoVendas, Zerar, aplicarTema } from './screens/Mais'

const CHAVE_LIBERADO = 'paulinho:liberado'

export default function App() {
  const [sessao, setSessao] = useState<Session | null | undefined>(undefined)
  const [liberado, setLiberado] = useState<'verificando' | 'sim' | 'nao'>('verificando')

  useEffect(() => {
    // acompanha o tema do sistema quando estiver em "automático"
    const mq = matchMedia('(prefers-color-scheme: dark)')
    const f = () => {
      try {
        if ((localStorage.getItem('paulinho:tema') || 'auto') === 'auto') aplicarTema('auto')
      } catch {
        /* ok */
      }
    }
    mq.addEventListener('change', f)
    return () => mq.removeEventListener('change', f)
  }, [])

  useEffect(() => {
    if (!supabaseConfigurado) return
    supabase.auth.getSession().then(({ data }) => setSessao(data.session))
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSessao(s))
    return () => data.subscription.unsubscribe()
  }, [])

  const email = sessao?.user.email ?? ''

  useEffect(() => {
    if (!email) return
    let vivo = true
    const checar = async () => {
      const { data, error } = await supabase.from('usuarios_permitidos').select('email').maybeSingle()
      if (!vivo) return
      if (error) {
        // sem internet: confia no último resultado deste aparelho
        let antes: string | null = null
        try {
          antes = localStorage.getItem(CHAVE_LIBERADO)
        } catch {
          /* ok */
        }
        if (antes === email) setLiberado('sim')
        else setTimeout(checar, 5000)
        return
      }
      if (data) {
        try {
          localStorage.setItem(CHAVE_LIBERADO, email)
        } catch {
          /* ok */
        }
        setLiberado('sim')
      } else setLiberado('nao')
    }
    setLiberado('verificando')
    void checar()
    return () => {
      vivo = false
    }
  }, [email])

  useEffect(() => {
    if (liberado === 'sim') iniciar()
  }, [liberado])

  const sairDaConta = async () => {
    limparLocal()
    try {
      localStorage.removeItem(CHAVE_LIBERADO)
    } catch {
      /* ok */
    }
    await supabase.auth.signOut()
    setLiberado('verificando')
  }

  if (modoDemo) return <LayoutDemo />
  if (!supabaseConfigurado)
    return (
      <Tela>
        <div className="rounded-2xl border border-linha bg-superficie p-4 text-sm">
          Falta configurar o Supabase. Defina <code>VITE_SUPABASE_ANON_KEY</code> (e <code>VITE_SUPABASE_URL</code>) nas variáveis de ambiente e publique de novo.
        </div>
      </Tela>
    )
  if (sessao === undefined) return <Carregando />
  if (!sessao) return <Login />
  if (liberado === 'verificando') return <Carregando />
  if (liberado === 'nao')
    return (
      <Tela>
        <div className="space-y-3 rounded-2xl border border-linha bg-superficie p-4 text-sm">
          <p>
            O e-mail <b>{email}</b> ainda não tem acesso.
          </p>
          <p className="text-suave">
            Peça para liberar no Supabase: tabela <code>usuarios_permitidos</code>, adicionar esse e-mail.
          </p>
          <Botao variante="secundario" className="w-full" onClick={sairDaConta}>
            Entrar com outro e-mail
          </Botao>
        </div>
      </Tela>
    )

  return <Layout email={email} onSair={sairDaConta} />
}

function LayoutDemo() {
  useEffect(() => iniciar(), [])
  return <Layout email="modo demonstração" onSair={() => {}} />
}

function Carregando() {
  return (
    <div className="grid min-h-dvh place-items-center">
      <Chama className="size-16 animate-pulse" />
    </div>
  )
}

function StatusSync() {
  const { online, pendentes, sincronizado } = useEstado()
  const [cor, texto] = !online ? ['bg-suave', 'offline'] : pendentes > 0 ? ['bg-laranja animate-pulse', `enviando ${pendentes}`] : sincronizado ? ['bg-verde', 'salvo'] : ['bg-amarelo animate-pulse', 'conectando']
  return (
    <span className="flex items-center gap-1.5 rounded-full border border-linha bg-superficie px-2.5 py-1 text-xs font-medium text-suave">
      <span className={cx('size-2 rounded-full', cor)} />
      {texto}
    </span>
  )
}

const ABAS: { id: Aba; nome: string; icone: ReactNode }[] = [
  { id: 'inicio', nome: 'Início', icone: <IconeInicio /> },
  { id: 'vender', nome: 'Vender', icone: <IconeVender /> },
  { id: 'estoque', nome: 'Estoque', icone: <IconeEstoque /> },
  { id: 'compras', nome: 'Compras', icone: <IconeCompras /> },
  { id: 'mais', nome: 'Mais', icone: <IconeMais /> },
]

function Layout({ email, onSair }: { email: string; onSair: () => void }) {
  const { caminho } = useNav()
  const { carregado, sincronizado, erro, dados, pendentes } = useEstado()
  const aba = (ABAS.some((a) => a.id === caminho[0]) ? caminho[0] : 'inicio') as Aba

  let tela: ReactNode
  if (!carregado) tela = <div className="grid h-64 place-items-center text-suave">Carregando dados…</div>
  else if (sincronizado && dados.produtos.length === 0 && pendentes === 0)
    tela = (
      <div className="rounded-2xl border border-linha bg-superficie p-4 text-sm">
        O banco está vazio. Rode o arquivo <code>supabase/schema.sql</code> no SQL Editor do Supabase para criar os produtos e a primeira compra.
      </div>
    )
  else if (aba === 'mais' && caminho[1] === 'produtos') tela = <Produtos />
  else if (aba === 'mais' && caminho[1] === 'config') tela = <Configuracoes />
  else if (aba === 'mais' && caminho[1] === 'historico') tela = <HistoricoVendas />
  else if (aba === 'mais' && caminho[1] === 'backup') tela = <Backup />
  else if (aba === 'mais' && caminho[1] === 'zerar') tela = <Zerar />
  else if (aba === 'mais') tela = <Mais email={email} onSair={onSair} />
  else if (aba === 'vender') tela = <Vender />
  else if (aba === 'estoque') tela = <Estoque />
  else if (aba === 'compras') tela = <Compras />
  else tela = <Inicio />

  return (
    <div className="min-h-dvh">
      <header className="sticky top-0 z-20 border-b border-linha/70 bg-fundo/90 pt-safe backdrop-blur">
        <div className="mx-auto flex h-12 max-w-lg items-center justify-between px-4">
          <button type="button" className="flex items-center gap-2 font-extrabold tracking-tight" onClick={() => irPara('inicio')}>
            <Chama className="size-7" />
            Espetinho do Paulinho
          </button>
          <StatusSync />
        </div>
      </header>

      {erro && (
        <div className="mx-auto mt-3 flex max-w-lg items-start gap-2 px-4">
          <div className="flex-1 rounded-xl border border-vermelho/40 bg-vermelho/10 px-3 py-2 text-sm text-vermelho">{erro}</div>
          <button type="button" className="min-h-10 px-2 text-sm font-semibold text-suave" onClick={limparErro}>
            OK
          </button>
        </div>
      )}

      <main className="mx-auto max-w-lg px-4 pb-28 pt-4">{tela}</main>

      <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-linha bg-superficie/95 pb-safe backdrop-blur">
        <div className="mx-auto grid h-[4.25rem] max-w-lg grid-cols-5">
          {ABAS.map((a) => {
            const ativa = a.id === aba
            return (
              <button
                key={a.id}
                type="button"
                onClick={() => irPara(a.id)}
                className={cx('flex flex-col items-center justify-center gap-0.5 text-xs font-semibold transition', ativa ? 'text-brasa' : 'text-suave')}
                aria-current={ativa ? 'page' : undefined}
              >
                <span className={cx('grid h-8 w-14 place-items-center rounded-full', ativa && 'bg-brasa/10')}>{a.icone}</span>
                {a.nome}
              </button>
            )
          })}
        </div>
      </nav>
      <Toasts />
    </div>
  )
}
