const TZ = 'America/Sao_Paulo'

const moeda = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })
const numero = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 })
const pct = new Intl.NumberFormat('pt-BR', { style: 'percent', maximumFractionDigits: 0 })

/** Valor em reais -> centavos inteiros (arredondamento correto). */
export function cents(reais: number): number {
  return Math.round((reais + Number.EPSILON) * 100)
}

/** Formata centavos inteiros como "R$ 1.234,56" (espaço normal). */
export function brl(centavos: number): string {
  return moeda.format(centavos / 100).replace(/ /g, ' ')
}

/** Formata um valor em reais (usar só para preços unitários). */
export function brlReais(reais: number): string {
  return brl(cents(reais))
}

export function num(n: number): string {
  return numero.format(n)
}

export function percent(fracao: number): string {
  return pct.format(fracao)
}

/** Data de hoje em São Paulo, AAAA-MM-DD. */
export function hoje(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())
}

export function mesDe(data: string): string {
  return data.slice(0, 7)
}

/** "2026-12-10" -> "10/12/2026" */
export function fmtData(data: string): string {
  const [a, m, d] = data.split('-')
  return `${d}/${m}/${a}`
}

/** "2026-12-10" -> "10/12" */
export function fmtDataCurta(data: string): string {
  const [, m, d] = data.split('-')
  return `${d}/${m}`
}

const DIAS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado']
export function diaSemana(data: string): string {
  const [a, m, d] = data.split('-').map(Number)
  return DIAS[new Date(Date.UTC(a, m - 1, d)).getUTCDay()]
}

const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']
export function fmtMes(mes: string): string {
  const [a, m] = mes.split('-').map(Number)
  return `${MESES[m - 1]} de ${a}`
}

export function somarMes(mes: string, delta: number): string {
  const [a, m] = mes.split('-').map(Number)
  const t = a * 12 + (m - 1) + delta
  return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, '0')}`
}

/** Aceita "12,50", "12.50", "1.234,56", "R$ 3,00". Retorna NaN se inválido. */
export function parseNumero(texto: string): number {
  let s = texto.replace(/[R$\s]/g, '')
  if (s === '') return NaN
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.')
  return Number(s)
}

/** Número em reais -> texto para campo de edição ("12,5" -> "12,50"). */
export function paraCampo(n: number | null | undefined, casas = 2): string {
  if (n === null || n === undefined || Number.isNaN(n)) return ''
  return n.toFixed(casas).replace('.', ',')
}

export function uuid(): string {
  return crypto.randomUUID()
}
