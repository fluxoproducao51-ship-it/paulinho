import { useState } from 'react'
import { Botao, Campo, Input } from '../components/ui'
import { Chama } from '../components/icones'
import { supabase } from '../lib/supabase'

export function Tela({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center px-4 py-10 pt-safe">
      <div className="mb-8 flex flex-col items-center text-center">
        <Chama className="mb-3 size-20 drop-shadow-md" />
        <h1 className="text-2xl font-extrabold tracking-tight">Espetinho do Paulinho</h1>
        <p className="text-suave">Vendas, estoque e meta do mês</p>
      </div>
      {children}
    </div>
  )
}

function traduzirErro(msg: string): string {
  const m = msg.toLowerCase()
  if (m.includes('invalid login credentials')) return 'E-mail ou senha errados.'
  if (m.includes('email not confirmed')) return 'Este e-mail ainda não foi confirmado. No Supabase, abra Authentication → Users e confirme o usuário.'
  if (m.includes('rate') || m.includes('too many')) return 'Muitas tentativas. Espere um minuto e tente de novo.'
  if (m.includes('fetch')) return 'Sem internet. Tente de novo quando conectar.'
  return msg
}

export default function Login() {
  const [email, setEmail] = useState('')
  const [senha, setSenha] = useState('')
  const [carregando, setCarregando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)

  const entrar = async () => {
    setCarregando(true)
    setErro(null)
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim().toLowerCase(), password: senha })
    if (error) setErro(traduzirErro(error.message))
    setCarregando(false)
  }

  const ok = email.includes('@') && senha.length > 0

  return (
    <Tela>
      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault()
          if (ok) void entrar()
        }}
      >
        <Campo rotulo="E-mail">
          <Input type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="voce@email.com" />
        </Campo>
        <Campo rotulo="Senha">
          <Input type="password" autoComplete="current-password" required value={senha} onChange={(e) => setSenha(e.target.value)} />
        </Campo>
        <Botao type="submit" className="w-full" disabled={carregando || !ok}>
          {carregando ? 'Entrando…' : 'Entrar'}
        </Botao>
      </form>
      {erro && <p className="mt-3 text-center text-sm font-medium text-vermelho">{erro}</p>}
    </Tela>
  )
}
