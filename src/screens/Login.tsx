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

export default function Login() {
  const [email, setEmail] = useState('')
  const [codigo, setCodigo] = useState('')
  const [enviado, setEnviado] = useState(false)
  const [carregando, setCarregando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)

  const enviar = async () => {
    setCarregando(true)
    setErro(null)
    const { error } = await supabase.auth.signInWithOtp({
      email: email.trim(),
      options: { emailRedirectTo: window.location.origin + window.location.pathname },
    })
    setCarregando(false)
    if (error) setErro(error.message.includes('rate') ? 'Muitas tentativas. Espere um minuto e tente de novo.' : error.message)
    else setEnviado(true)
  }

  const verificar = async () => {
    setCarregando(true)
    setErro(null)
    const { error } = await supabase.auth.verifyOtp({ email: email.trim(), token: codigo.trim(), type: 'email' })
    setCarregando(false)
    if (error) setErro('Código inválido ou vencido. Peça um novo.')
  }

  return (
    <Tela>
      {!enviado ? (
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault()
            void enviar()
          }}
        >
          <Campo rotulo="Seu e-mail">
            <Input type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="voce@email.com" />
          </Campo>
          <Botao type="submit" className="w-full" disabled={carregando || !email.includes('@')}>
            {carregando ? 'Enviando…' : 'Receber link de acesso'}
          </Botao>
          <p className="text-center text-sm text-suave">Sem senha: você recebe um link no e-mail para entrar.</p>
        </form>
      ) : (
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault()
            void verificar()
          }}
        >
          <p className="rounded-2xl border border-linha bg-superficie p-4 text-sm">
            Enviamos um link para <b>{email}</b>. Abra o e-mail neste aparelho e toque no link.
          </p>
          <Campo rotulo="Ou digite o código do e-mail">
            <Input inputMode="numeric" autoComplete="one-time-code" value={codigo} onChange={(e) => setCodigo(e.target.value.replace(/\D/g, ''))} placeholder="123456" maxLength={10} />
          </Campo>
          <Botao type="submit" className="w-full" disabled={carregando || codigo.length < 6}>
            Entrar com código
          </Botao>
          <Botao variante="fantasma" className="w-full" onClick={() => setEnviado(false)}>
            Usar outro e-mail
          </Botao>
        </form>
      )}
      {erro && <p className="mt-3 text-center text-sm font-medium text-vermelho">{erro}</p>}
    </Tela>
  )
}
