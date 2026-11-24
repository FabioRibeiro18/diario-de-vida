import { describe, expect, it } from 'vitest'
import { ORCAMENTO_VAZIO, estadoObjetivos, fixarGuardado, manterDaApp, normalizarOrcamento, type MesOrcamento, type Objetivo } from './orcamento'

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

  it('o guardado escrito à mão não fica negativo ao mudar depois a data de início', () => {
    const meses: MesOrcamento[] = ['2026-09', '2026-10'].map((mes) => ({ mes, entradas: 300000, despesas: 100000, diferenca: 200000, poupanca: 200000, origem: 'folha' }))
    const orc = (o: Objetivo) => ({ ...ORCAMENTO_VAZIO, objetivos: [o] })
    const [antes] = estadoObjetivos(orc(objetivo({ meses: { '2026-09': 100000, '2026-10': 100000 } })), meses)
    expect(antes.guardado).toBe(200000)
    const zerado = { ...objetivo(), ...fixarGuardado(antes, 0) }
    expect(estadoObjetivos(orc(zerado), meses)[0].guardado).toBe(0)
    expect(estadoObjetivos(orc({ ...zerado, inicio: '2027-01-01' }), meses)[0].guardado).toBe(0)
    expect(estadoObjetivos(orc({ ...zerado, pct: 10 }), meses)[0].guardado).toBe(0)
    const com = { ...objetivo(), ...fixarGuardado(antes, 50000) }
    expect(estadoObjetivos(orc({ ...com, inicio: '2027-01-01' }), meses)[0].guardado).toBe(50000)
  })
})
