import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it } from 'vitest'
import { AparenciaCard } from './AparenciaCard'
import { guardarUltimaPagina, lerTamanho, lerUltimaPagina } from './aparencia'

function memoria() {
  const m = new Map<string, string>()
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) }
}

afterEach(cleanup)

describe('aparência', () => {
  it('um valor desconhecido volta ao tamanho normal', () => {
    const s = memoria()
    s.setItem('dv2:tamanho-texto', 'gigante')
    expect(lerTamanho(s)).toBe('normal')
  })

  it('guarda o tamanho e aplica-o à página', async () => {
    const s = memoria()
    render(<AparenciaCard storage={s} />)
    await userEvent.click(screen.getByRole('button', { name: 'Maior' }))
    expect(lerTamanho(s)).toBe('maior')
    expect(document.documentElement.style.getPropertyValue('zoom')).toBe('1.25')
  })

  it('só volta a uma secção que exista', () => {
    const s = memoria()
    const validas = ['dia', 'compras'] as const
    expect(lerUltimaPagina(s, validas, 'dia')).toBe('dia')
    guardarUltimaPagina(s, 'compras')
    expect(lerUltimaPagina(s, validas, 'dia')).toBe('compras')
    guardarUltimaPagina(s, 'diario')
    expect(lerUltimaPagina(s, validas, 'dia')).toBe('dia')
  })
})
