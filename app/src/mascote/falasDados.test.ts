import { describe, expect, it } from 'vitest'
import type { Evento } from '../calendario/calendario'
import { falasComDados, type Contexto } from './falasDados'

const evento = (inicio: string, titulo: string, data = '2026-11-09', tipo: Evento['tipo'] = 'pessoal'): Evento =>
  ({ tipo, data, inicio, dataFim: data, fim: '', titulo, detalhes: '' })

const base: Contexto = {
  hoje: '2026-11-09', agora: '09:00', eventos: [], porComprar: 0, gastoMes: null, previsao: null,
  alertas: 0, prazos: 0, copos: 8, metaCopos: 8,
}

describe('falas com dados reais', () => {
  it('no calendário diz o próximo evento de hoje, e ignora os que já passaram e os de outros dias', () => {
    const c = { ...base, eventos: [evento('08:30', 'Café'), evento('09:50', 'Ecografia'), evento('10:00', 'Amanhã', '2026-11-10')] }
    expect(falasComDados('calendario', c)[0]).toBe('Hoje tens 2 eventos. O próximo é às 09:50: Ecografia.')
    expect(falasComDados('calendario', { ...c, agora: '23:00' })[0]).toContain('já passaram')
    expect(falasComDados('calendario', base)[0]).toContain('Dia livre')
  })

  it('na casa conta o que falta comprar, com singular e plural', () => {
    expect(falasComDados('compras', { ...base, porComprar: 1 })[0]).toContain('Falta 1 coisa na lista')
    expect(falasComDados('compras', { ...base, porComprar: 4 })[0]).toContain('4 coisas')
    expect(falasComDados('compras', base)[0]).toContain('Nada por comprar')
  })

  it('nas finanças fala do gasto, da previsão e dos avisos, só quando há dados', () => {
    const f = falasComDados('financas', { ...base, gastoMes: 100794, previsao: 260828, alertas: 2 })
    expect(f[0]).toContain('1007,94')
    expect(f[0]).toContain('2608,28')
    expect(f[1]).toContain('2 avisos')
    expect(falasComDados('financas', base)).toEqual([])
    expect(falasComDados('financas', { ...base, porRever: 10 })[0]).toContain('10 movimentos por classificar')
    expect(falasComDados('financas', { ...base, porRever: 1 })[0]).toContain('1 movimento por classificar')
  })

  it('no dia lembra o próximo evento e a água em falta; noutras páginas sem dados não inventa', () => {
    const d = falasComDados('dia', { ...base, copos: 3, eventos: [evento('09:50', 'Ecografia')] })
    expect(d[0]).toBe('A seguir às 09:50: Ecografia. 📅')
    expect(d[1]).toContain('5 copos')
    expect(falasComDados('dia', { ...base, copos: 7 })[0]).toBe('Falta 1 copo de água para a meta de hoje. 💧')
    expect(falasComDados('temas', { ...base, porComprar: 3 })).toEqual([])
  })
})
