import { describe, expect, it } from 'vitest'
import { desenhar } from './desenho'
import { PADRAO, PECAS, DICAS, falasDaPagina, listaDeDicas, normalizar, proximaDica, reagir, sequencia, type Estado } from './mascote'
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
    for (let i = 0; i < DICAS.length; i++) expect(proximaDica(i, DICAS.length, () => 0.999)).not.toBe(i)
    expect(proximaDica(0, 1)).toBe(0)
  })

  it('fala com a personalidade escolhida e trata-te pelo nome', () => {
    const sede = { ...base, hora: 14, copos: 1 }
    const fofo = reagir(sede, 'fofo').texto
    const resmungao = reagir(sede, 'resmungao').texto
    expect(fofo).not.toBe(resmungao)
    expect(reagir(sede, 'resmungao').expressao).toBe('thirsty')
    expect(reagir(base, 'fofo', 'Chefe').texto).toContain('Chefe')
    expect(reagir(base, 'inexistente').texto).toBe(reagir(base, 'fofo').texto)
  })

  it('junta as frases próprias às dicas e às falas de cada página', () => {
    const cfg = { phrases: 'Liga à mãe\n\n  Bebe água  ', onlyMine: false }
    expect(listaDeDicas(cfg)).toEqual([...DICAS, 'Liga à mãe', 'Bebe água'])
    expect(listaDeDicas({ ...cfg, onlyMine: true })).toEqual(['Liga à mãe', 'Bebe água'])
    expect(listaDeDicas({ phrases: '', onlyMine: true })).toEqual(DICAS)
    expect(falasDaPagina('compras', { phrases: '', onlyMine: false }).some((f) => f.includes('leite'))).toBe(true)
    expect(falasDaPagina('pagina-nova', { phrases: '', onlyMine: false })).toHaveLength(1)
  })

  it('guarda as opções novas e o texto livre com limites', () => {
    const cfg = normalizar({ scene: 'space', back: 'cape', hand: 'balloon', tone: 'serio', nick: 'x'.repeat(50), phrases: 'a\nb', onlyMine: true })
    expect([cfg.scene, cfg.back, cfg.hand, cfg.tone]).toEqual(['space', 'cape', 'balloon', 'serio'])
    expect(cfg.nick).toHaveLength(20)
    expect(cfg.onlyMine).toBe(true)
    expect(normalizar({}).onlyMine).toBe(false)
  })

  it('desenha todas as opções sem rebentar, e o cenário automático segue a hora', () => {
    for (const [k, p] of Object.entries(PECAS)) {
      for (const v of Object.keys(p.opts)) {
        const svg = desenhar(normalizar({ [k]: v }), 'neutral', { hora: 12 })
        expect(svg.startsWith('<svg')).toBe(true)
        expect(svg).not.toContain('undefined')
        expect(svg).not.toContain('NaN')
      }
    }
    const auto = normalizar({ scene: 'auto' })
    expect(desenhar(auto, 'neutral', { hora: 12 })).toContain('#7dd3fc')
    expect(desenhar(auto, 'neutral', { hora: 23 })).toContain('#1e1b4b')
  })

  it('desenha com a coroa a esconder a antena', () => {
    const com = desenhar({ ...PADRAO, hat: 'crown' }, 'neutral')
    expect(com).toContain('#fbbf24')
    expect(com).not.toContain('cx="60" cy="12"')
    expect(desenhar(PADRAO, 'neutral')).toContain('cx="60" cy="12"')
  })
})
