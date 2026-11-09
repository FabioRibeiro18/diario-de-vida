import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import type { DayStore, KeyValue } from '../dados/dayStore'
import type { DadosPainel } from '../dados/PainelHoje'
import { MascoteCompanheiro } from './MascoteCard'
import { DICAS, guardarConfig, normalizar } from './mascote'

const HOJE = '2026-11-09'

function memoria(): KeyValue {
  const d: Record<string, string> = {}
  return { getItem: (k) => d[k] ?? null, setItem: (k, v) => { d[k] = v } }
}

const store = {
  subscribe: () => () => {}, version: () => 0, getDay: () => ({ waterCount: 8 }),
} as unknown as DayStore

const painel: DadosPainel = { eventos: [], gastoMes: 100794, previsao: null, alertas: 0, prazos: 0, porRever: 3 }

function mostrar(pagina: string, storage = memoria(), carregar?: () => Promise<DadosPainel>) {
  const props = { storage, store, hoje: HOJE, onPersonalizar: () => {}, carregar, porComprar: 2 }
  const r = render(<MascoteCompanheiro {...props} pagina={pagina} />)
  return { ...r, storage, mudarPara: (p: string) => r.rerender(<MascoteCompanheiro {...props} pagina={p} />) }
}

describe('gato do canto', () => {
  it('fala com os dados reais da página onde estás', async () => {
    mostrar('financas', memoria(), async () => painel)
    expect(await screen.findByText(/Este mês já saíram 1007,94/)).toBeInTheDocument()
  })

  it('ao mudar de página diz logo uma fala dessa página', () => {
    const { mudarPara } = mostrar('temas')
    expect(screen.getByRole('status')).toHaveTextContent(/tema|Escrever|aprend/i)
    mudarPara('compras')
    expect(screen.getByRole('status')).toHaveTextContent('Faltam 2 coisas na lista de compras')
  })

  it('clicar no gato dá uma dica', async () => {
    mostrar('temas')
    await userEvent.click(screen.getByRole('button', { name: /Falar com Byte/ }))
    const texto = screen.getByRole('status').textContent ?? ''
    expect(texto.startsWith('💡')).toBe(true)
    expect(DICAS.some((d) => texto.includes(d))).toBe(true)
  })

  it('«Esconder por hoje» tira o gato do ecrã', async () => {
    mostrar('temas')
    await userEvent.click(screen.getByRole('button', { name: 'Esconder por hoje' }))
    expect(screen.queryByRole('button', { name: /Falar com/ })).not.toBeInTheDocument()
  })

  it('desligado nas opções, não aparece', () => {
    const storage = memoria()
    guardarConfig(storage, normalizar({ companion: 'off' }))
    mostrar('dia', storage)
    expect(screen.queryByRole('button', { name: /Falar com/ })).not.toBeInTheDocument()
  })

  it('com o balão desligado, o gato aparece mas não fala', () => {
    const storage = memoria()
    guardarConfig(storage, normalizar({ bubble: false, name: 'Faísca' }))
    mostrar('dia', storage)
    expect(screen.getByRole('button', { name: 'Falar com Faísca' })).toBeInTheDocument()
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
  })
})
