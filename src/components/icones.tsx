const base = { width: 26, height: 26, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const }

export const IconeInicio = () => (
  <svg {...base}><path d="M3 11l9-7 9 7" /><path d="M5 10v10h14V10" /><path d="M10 20v-6h4v6" /></svg>
)
export const IconeVender = () => (
  <svg {...base}><path d="M4 20L20 4" /><circle cx="9" cy="15" r="2.2" /><circle cx="13" cy="11" r="2.2" /><circle cx="17" cy="7" r="2.2" /></svg>
)
export const IconeEstoque = () => (
  <svg {...base}><path d="M3 7l9-4 9 4-9 4-9-4z" /><path d="M3 7v10l9 4 9-4V7" /><path d="M12 11v10" /></svg>
)
export const IconeCompras = () => (
  <svg {...base}><path d="M5 7h14l-1.5 12h-11z" /><path d="M9 7a3 3 0 0 1 6 0" /></svg>
)
export const IconeMais = () => (
  <svg {...base}><circle cx="5" cy="12" r="1.5" /><circle cx="12" cy="12" r="1.5" /><circle cx="19" cy="12" r="1.5" /></svg>
)
export const Chama = ({ className }: { className?: string }) => (
  <svg viewBox="0 0 512 512" className={className} aria-hidden="true">
    <rect width="512" height="512" rx="112" fill="#C62D1F" />
    <path d="M256 70c40 70 110 110 110 200a110 110 0 0 1-220 0c0-50 30-80 50-110 10 40 30 60 50 60-10-60 0-110 10-150z" fill="#F59E2B" />
    <path d="M256 250c22 30 50 50 50 90a50 50 0 0 1-100 0c0-20 10-35 20-50 6 16 14 24 22 24-4-24 2-44 8-64z" fill="#FFE2A8" />
  </svg>
)
