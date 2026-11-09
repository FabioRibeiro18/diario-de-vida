import { describe, expect, it } from 'vitest'
import { desenhar } from './desenho'
import { PADRAO, normalizar, proximaDica, reagir, sequencia, DICAS, type Estado } from './mascote'
import { somarDias } from '../dados/resumoDia'
import type { DayData } from '../dados/dayStore'

const base: Estado = { humor: null, sono: null, copos: 0, metaCopos: 8, sequencia: 0, hora: 9 }

describe('mascote', () => {
  it('fica preocupado quando o humor está em baixo, antes de tudo o resto', () => {
    expect(reagir({ ...base, humor: 1, sono: 4, hora: 15 }).expressao).toBe('sad')
    expect(reagir({ ...base, humor: 2 }).expressao).toBe('sad')
  })

  it('reage ao sono curto, ao dia excelente e à falta de água', () => {
    expect(reagir({ ...base, sono: 5 }).expressao).toBe('sleepy')
    expect(reagir({ ...base, humor: 5 }).expressao).toBe('excited')
    expect(reagir({ ...base, hora: 14, copos: 2 }).expressao).toBe('thirsty')
    expect(reagir({ ...base, hora: 14, copos: 8, sequencia: 9 }).expressao).toBe('proud')
    expect(reagir({ ...base, humor: 4 }).expressao).toBe('happy')
    expect(reagir(base).expressao).toBe('neutral')
  })

  it('ignora valores inválidos guardados e mantém os válidos', () => {
    const cfg = normalizar({ name: '  Bolinha  ', ears: 'asas', hat: 'crown', colors: { body: '#ff0000', eyes: 'vermelho' }, glow: false })
    expect(cfg.name).toBe('Bolinha')
    expect(cfg.ears).toBe(PADRAO.ears)
    expect(cfg.hat).toBe('crown')
    expect(cfg.colors.body).toBe('#ff0000')
    expect(cfg.colors.eyes).toBe(PADRAO.colors.eyes)
    expect(cfg.glow).toBe(false)
    expect(normalizar('lixo')).toEqual(PADRAO)
  })

  it('conta dias seguidos com até 2 dias de pausa', () => {
    const dias: Record<string, DayData> = {
      '2026-11-09': { waterCount: 3 },
      '2026-11-08': { weight: '80' },
      '2026-11-05': { moodCheckin: { mood: 3 } },
      '2026-11-01': { waterCount: 1 },
    }
    expect(sequencia((d) => dias[d] ?? {}, '2026-11-09', somarDias)).toBe(3)
  })

  it('nunca repete a mesma dica seguida', () => {
    for (let i = 0; i < DICAS.length; i++) expect(proximaDica(i, () => 0.999)).not.toBe(i)
  })

  it('desenha com a coroa a esconder a antena', () => {
    const com = desenhar({ ...PADRAO, hat: 'crown' }, 'neutral')
    expect(com).toContain('#fbbf24')
    expect(com).not.toContain('cx="60" cy="12"')
    expect(desenhar(PADRAO, 'neutral')).toContain('cx="60" cy="12"')
  })
})
