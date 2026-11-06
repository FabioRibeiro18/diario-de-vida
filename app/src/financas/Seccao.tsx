import { useState, type ReactNode } from 'react'

// Secção que se pode fechar. Lembra-se do estado neste computador.
export function Seccao({ id, titulo, children }: { id: string; titulo: string; children: ReactNode }) {
  const chave = `dv2:seccao:${id}`
  const [aberta, setAberta] = useState(() => {
    try { return window.localStorage.getItem(chave) !== '0' } catch { return true }
  })
  return (
    <details
      className="seccao"
      open={aberta}
      onToggle={(e) => {
        const nova = e.currentTarget.open
        if (nova === aberta) return
        setAberta(nova)
        try { window.localStorage.setItem(chave, nova ? '1' : '0') } catch { /* fica só nesta sessão */ }
      }}
    >
      <summary><h4>{titulo}</h4></summary>
      <div className="seccao-corpo">{children}</div>
    </details>
  )
}
