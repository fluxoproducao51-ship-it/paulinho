import { useState } from 'react'
import { Botao, Campo, Input, cx } from '../components/ui'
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
  if (m.includes('email not confirmed')) return 'Este e-mail ainda não foi confirmado. Desative "Confirm email" no Supabase (Authentication → Sign In / Providers → Email).'
  if (m.includes('already registered') || m.includes('already been registered')) return 'Esse e-mail já tem conta. Use "Entrar".'
  if (m.includes('database error saving new user') || m.includes('nao_liberado')) return 'Esse e-mail não está liberado. Peça para adicioná-lo em usuarios_permitidos.'
  if (m.includes('password') && (m.includes('6') || m.includes('short') || m.includes('least'))) return 'A senha precisa ter pelo menos 6 caracteres.'
  if (m.includes('rate') || m.includes('too many')) return 'Muitas tentativas. Espere um minuto e tente de novo.'
  if (m.includes('fetch')) return 'Sem internet. Tente de novo quando conectar.'
  return msg
}

export default function Login() {
  const [modo, setModo] = useState<'entrar' | 'criar'>('entrar')
  const [email, setEmail] = useState('')
  const [senha, setSenha] = useState('')
  const [carregando, setCarregando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)

  const enviar = async () => {
    setCarregando(true)
    setErro(null)
    setAviso(null)
    const credenciais = { email: email.trim().toLowerCase(), password: senha }
    if (modo === 'entrar') {
      const { error } = await supabase.auth.signInWithPassword(credenciais)
      if (error) setErro(traduzirErro(error.message))
    } else {
      const { data, error } = await supabase.auth.signUp(credenciais)
      if (error) setErro(traduzirErro(error.message))
      else if (!data.session) {
        // o Supabase ainda está pedindo confirmação por e-mail
        setAviso('Conta criada, mas o Supabase está exigindo confirmação por e-mail. Desative "Confirm email" em Authentication → Sign In / Providers → Email e tente entrar.')
        setModo('entrar')
      }
    }
    setCarregando(false)
  }

  const ok = email.includes('@') && senha.length >= 6

  return (
    <Tela>
      <div className="mb-4 grid grid-cols-2 rounded-xl bg-superficie-2 p-1 text-sm font-semibold">
        {(['entrar', 'criar'] as const).map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => {
              setModo(m)
              setErro(null)
            }}
            className={cx('min-h-10 rounded-lg', modo === m ? 'bg-superficie shadow-sm' : 'text-suave')}
          >
            {m === 'entrar' ? 'Entrar' : 'Primeiro acesso'}
          </button>
        ))}
      </div>

      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault()
          if (ok) void enviar()
        }}
      >
        <Campo rotulo="E-mail">
          <Input type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="voce@email.com" />
        </Campo>
        <Campo rotulo={modo === 'entrar' ? 'Senha' : 'Crie uma senha'} dica={modo === 'criar' ? 'Pelo menos 6 caracteres' : undefined}>
          <Input
            type="password"
            autoComplete={modo === 'entrar' ? 'current-password' : 'new-password'}
            required
            minLength={6}
            value={senha}
            onChange={(e) => setSenha(e.target.value)}
          />
        </Campo>
        <Botao type="submit" className="w-full" disabled={carregando || !ok}>
          {carregando ? 'Aguarde…' : modo === 'entrar' ? 'Entrar' : 'Criar conta e entrar'}
        </Botao>
        {modo === 'criar' && <p className="text-center text-sm text-suave">Só funciona para e-mails liberados pelo dono.</p>}
      </form>
      {erro && <p className="mt-3 text-center text-sm font-medium text-vermelho">{erro}</p>}
      {aviso && <p className="mt-3 rounded-xl border border-linha bg-superficie p-3 text-sm">{aviso}</p>}
    </Tela>
  )
}
