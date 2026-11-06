import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { lerPerfil, validarPerfil } from '../conta/conta'
import { tendencia } from '../estatisticas/estatisticas'
import { lerHumor, patchHumor } from './humor'
import { aplicarFavorita, guardarFavorita, itensDe, lerFavoritas } from './refeicoes'
import { RefeicoesCard } from './RefeicoesCard'

afterEach(cleanup)

describe('humor', () => {
  it('lê o formato da app antiga e ignora valores inválidos', () => {
    expect(lerHumor({ moodCheckin: { mood: 4, trigger: '', note: 'x' } })).toBe(4)
    expect(lerHumor({ moodCheckin: { mood: 9 } })).toBeNull()
    expect(lerHumor({})).toBeNull()
  })

  it('mantém a nota antiga e retira ao repetir o mesmo humor', () => {
    const agora = new Date('2026-11-06T10:00:00Z')
    const d = { moodCheckin: { mood: 2, note: 'cansado' } }
    expect(patchHumor(d, 4, agora).moodCheckin).toMatchObject({ mood: 4, note: 'cansado' })
    expect(patchHumor(d, 2, agora)).toEqual({ moodCheckin: null })
  })
})

describe('tendência', () => {
  const pontos = (v: (number | null)[]) => v.map((valor, i) => ({ data: String(i), valor }))

  it('compara a última semana com a anterior', () => {
    const r = tendencia(pontos([81, 81, null, 81, 81, 81, 81, 80, 80, 80, null, 80, 80, 80]))
    expect(r).toEqual({ media: 80, diferenca: -1 })
  })

  it('sem semana anterior não inventa diferença', () => {
    expect(tendencia(pontos([null, null, null, null, null, null, null, 80, null, null, null, null, null, 80]))).toEqual({ media: 80, diferenca: null })
    expect(tendencia(pontos([null, null]))).toBeNull()
  })
})

describe('meta de calorias', () => {
  it('lê e valida', () => {
    expect(lerPerfil({ perfil: { metaKcal: 2000 } }).metaKcal).toBe(2000)
    expect(lerPerfil(null).metaKcal).toBeNull()
    expect(validarPerfil({ altura: '', peso: '', objetivo: '', metaKcal: '100' })).toContain('meta de calorias')
    expect(validarPerfil({ altura: '', peso: '', objetivo: '' })).toBeNull()
  })
})

describe('favoritas', () => {
  const refeicoes = { breakfast: [{ name: 'Aveia', cal: 300 }, { name: 'Banana', cal: 100 }] }

  it('guarda a combinação uma só vez, mesmo por outra ordem', () => {
    const f = guardarFavorita([], refeicoes, 'breakfast', 'a')
    expect(f[0]).toMatchObject({ nome: 'Aveia + Banana', momento: 'breakfast' })
    const outraOrdem = { breakfast: [{ name: 'banana', cal: 100 }, { name: 'aveia', cal: 300 }] }
    expect(guardarFavorita(f, outraOrdem, 'breakfast', 'b')).toBe(f)
  })

  it('aplicar acrescenta os alimentos todos, com a hora', () => {
    const [f] = guardarFavorita([], refeicoes, 'breakfast', 'a')
    const r = aplicarFavorita({}, f, '08:00')
    expect(itensDe(r, 'breakfast')).toHaveLength(2)
    expect(itensDe(r, 'breakfast')[0]).toMatchObject({ name: 'Aveia', cal: 300, hora: '08:00' })
  })

  it('ignora favoritas estragadas', () => {
    expect(lerFavoritas([{ id: 'a' }, null, { id: 'b', nome: 'x', momento: 'lunch', itens: [] }])).toHaveLength(1)
    expect(lerFavoritas('x')).toEqual([])
  })

  it('no cartão, guarda e regista com um clique', async () => {
    const onGuardar = vi.fn()
    const onFavoritas = vi.fn()
    const [f] = guardarFavorita([], refeicoes, 'breakfast', 'a')
    render(<RefeicoesCard dia={{}} diaAnterior={{}} historico={[]} onGuardar={onGuardar} favoritas={[f]} onFavoritas={onFavoritas} />)
    await userEvent.click(screen.getByRole('button', { name: /^★ Aveia \+ Banana/ }))
    expect(itensDe(onGuardar.mock.calls[0][0], 'breakfast')).toHaveLength(2)
    await userEvent.click(screen.getByRole('button', { name: 'Retirar Aveia + Banana das favoritas' }))
    expect(onFavoritas).toHaveBeenCalledWith([])
  })
})
