import { useSyncExternalStore } from 'react'
import { hoje, mesDe } from './format'

/** Navegação por hash (#/vender, #/mais/produtos) + estado compartilhado entre telas. */
export type Aba = 'inicio' | 'vender' | 'estoque' | 'compras' | 'mais'

export interface ItemRascunho {
  produtoId: string
  pacotes: number
  valorPago: number
}

interface Nav {
  caminho: string[]
  mes: string
  rascunhoCompra: ItemRascunho[] | null
}

function lerHash(): string[] {
  const h = location.hash.replace(/^#\/?/, '')
  const partes = h.split('/').filter(Boolean)
  return partes.length ? partes : ['inicio']
}

let nav: Nav = { caminho: lerHash(), mes: mesDe(hoje()), rascunhoCompra: null }
const ouvintes = new Set<() => void>()
const emitir = (p: Partial<Nav>) => {
  nav = { ...nav, ...p }
  ouvintes.forEach((f) => f())
}

window.addEventListener('hashchange', () => {
  emitir({ caminho: lerHash() })
  window.scrollTo(0, 0)
})

export function useNav(): Nav {
  return useSyncExternalStore(
    (f) => {
      ouvintes.add(f)
      return () => ouvintes.delete(f)
    },
    () => nav,
  )
}

export function irPara(caminho: string) {
  location.hash = '/' + caminho.replace(/^\/+/, '')
}

export function voltar(padrao = 'mais') {
  if (history.length > 1) history.back()
  else irPara(padrao)
}

export function setMes(mes: string) {
  emitir({ mes })
}

export function setRascunhoCompra(r: ItemRascunho[] | null) {
  emitir({ rascunhoCompra: r })
}
