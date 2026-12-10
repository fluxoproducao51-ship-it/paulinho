import { useSyncExternalStore } from 'react'

/** Pedido do cliente que está sendo atendido agora (ainda não salvo). Fica guardado no aparelho. */
export interface Carrinho {
  itens: Record<string, number> // produtoId -> quantidade
  cliente: string
}

const CHAVE = 'paulinho:carrinho'
let carrinho: Carrinho = ler()
const ouvintes = new Set<() => void>()

function ler(): Carrinho {
  try {
    const c = JSON.parse(localStorage.getItem(CHAVE) || 'null')
    if (c && typeof c.itens === 'object') return { itens: c.itens, cliente: c.cliente ?? '' }
  } catch {
    /* ignora */
  }
  return { itens: {}, cliente: '' }
}

function set(c: Carrinho) {
  carrinho = c
  try {
    localStorage.setItem(CHAVE, JSON.stringify(c))
  } catch {
    /* ok */
  }
  ouvintes.forEach((f) => f())
}

export function useCarrinho(): Carrinho {
  return useSyncExternalStore(
    (f) => {
      ouvintes.add(f)
      return () => ouvintes.delete(f)
    },
    () => carrinho,
  )
}

export function mudarItem(produtoId: string, delta: number) {
  const q = Math.max(0, (carrinho.itens[produtoId] ?? 0) + delta)
  const itens = { ...carrinho.itens }
  if (q === 0) delete itens[produtoId]
  else itens[produtoId] = q
  set({ ...carrinho, itens })
}

export function setCliente(cliente: string) {
  set({ ...carrinho, cliente })
}

export function limparCarrinho() {
  set({ itens: {}, cliente: '' })
}
