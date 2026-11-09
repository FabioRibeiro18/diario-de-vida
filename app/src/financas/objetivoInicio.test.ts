import { describe, expect, it } from 'vitest'
import { ORCAMENTO_VAZIO, manterDaApp, normalizarOrcamento, type Objetivo } from './orcamento'

const objetivo = (extra: Partial<Objetivo> = {}): Objetivo => ({ id: 'a', nome: 'Carro', alvo: 100000, pct: 50, inicial: 0, ...extra })

describe('data de início dos objetivos', () => {
  it('guarda uma data válida e ignora o resto', () => {
    const com = normalizarOrcamento({ ...ORCAMENTO_VAZIO, objetivos: [objetivo({ inicio: '2026-03-15' })] })
    expect(com?.objetivos[0].inicio).toBe('2026-03-15')
    const errada = normalizarOrcamento({ ...ORCAMENTO_VAZIO, objetivos: [{ ...objetivo(), inicio: 'março' }] })
    expect(errada?.objetivos[0].inicio).toBeUndefined()
  })

  it('não se perde ao importar de novo a folha de cálculo', () => {
    const antes = { ...ORCAMENTO_VAZIO, objetivos: [objetivo({ inicio: '2026-03-15' })] }
    const daFolha = { ...ORCAMENTO_VAZIO, objetivos: [objetivo({ id: 'b', nome: 'carro ' })] }
    expect(manterDaApp(antes, daFolha).objetivos[0].inicio).toBe('2026-03-15')
  })

  it('o prazo também não se perde ao importar de novo, e um objetivo novo fica sem datas', () => {
    const antes = { ...ORCAMENTO_VAZIO, objetivos: [objetivo({ prazo: '2027-06' })] }
    const daFolha = { ...ORCAMENTO_VAZIO, objetivos: [objetivo({ id: 'b' }), objetivo({ id: 'c', nome: 'Férias' })] }
    const r = manterDaApp(antes, daFolha).objetivos
    expect(r[0].prazo).toBe('2027-06')
    expect(r[1].prazo).toBeUndefined()
    expect(r[1].inicio).toBeUndefined()
  })
})
