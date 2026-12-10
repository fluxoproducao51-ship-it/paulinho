import { fmtMes, somarMes } from '../lib/format'
import { setMes, useNav } from '../lib/nav'

export function SeletorMes() {
  const { mes } = useNav()
  const btn = 'grid size-11 place-items-center rounded-full text-2xl active:bg-superficie-2'
  return (
    <div className="mb-4 flex items-center justify-between rounded-2xl border border-linha bg-superficie px-1">
      <button type="button" className={btn} onClick={() => setMes(somarMes(mes, -1))} aria-label="Mês anterior">‹</button>
      <span className="font-semibold">{fmtMes(mes).replace(/^./, (c) => c.toUpperCase())}</span>
      <button type="button" className={btn} onClick={() => setMes(somarMes(mes, 1))} aria-label="Próximo mês">›</button>
    </div>
  )
}
