import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { descreverCodigo, nomeDia, pedirTempo, URL_TEMPO } from './tempo'
import { TempoCard } from './TempoCard'

afterEach(cleanup)

const resposta = {
  current: { temperature_2m: 17.6, apparent_temperature: 16.2, weather_code: 61, wind_speed_10m: 12.4 },
  daily: {
    time: ['2026-11-09', '2026-11-10', '2026-11-11', '2026-11-12'],
    weather_code: [61, 3, 0, 95],
    temperature_2m_max: [18.4, 19, 20.2, 16],
    temperature_2m_min: [12.1, 11, 10.6, 9.4],
    precipitation_probability_max: [80, 10, 0, 90],
  },
}

const fetchSimulado = (corpo: unknown, ok = true) => vi.fn(async () => ({ ok, status: ok ? 200 : 500, json: async () => corpo }) as Response)

describe('pedido do tempo', () => {
  it('pede Lisboa à Open-Meteo e lê a resposta', async () => {
    const buscar = fetchSimulado(resposta)
    const t = await pedirTempo(buscar)
    expect(buscar).toHaveBeenCalledWith(URL_TEMPO)
    expect(URL_TEMPO).toContain('latitude=38.72')
    expect(t.agora).toEqual({ temperatura: 17.6, sensacao: 16.2, codigo: 61, vento: 12.4 })
    expect(t.dias).toHaveLength(4)
    expect(t.dias[3]).toEqual({ data: '2026-11-12', codigo: 95, max: 16, min: 9.4, chuva: 90 })
  })

  it('falha se o serviço responder com erro ou sem dados', async () => {
    await expect(pedirTempo(fetchSimulado(resposta, false))).rejects.toThrow('500')
    await expect(pedirTempo(fetchSimulado({}))).rejects.toThrow('incompleta')
  })

  it('descreve os códigos e os dias', () => {
    expect(descreverCodigo(0).texto).toBe('Céu limpo')
    expect(descreverCodigo(63).texto).toBe('Chuva')
    expect(descreverCodigo(96).texto).toBe('Trovoada')
    expect(nomeDia('2026-11-09', '2026-11-09')).toBe('Hoje')
    expect(nomeDia('2026-11-10', '2026-11-09')).toBe('Ter')
  })
})

describe('cartão do tempo', () => {
  it('mostra agora e os três dias seguintes', async () => {
    render(<TempoCard hoje="2026-11-09" carregar={() => pedirTempo(fetchSimulado(resposta))} />)
    expect(await screen.findByText('18°')).toBeInTheDocument()
    expect(screen.getByText('Chuva')).toBeInTheDocument()
    expect(screen.getByText(/Sensação 16° · vento 12 km\/h · 12° a 18° · chuva 80%/)).toBeInTheDocument()
    expect(screen.getByText('Ter')).toBeInTheDocument()
    expect(screen.getByText('Qui')).toBeInTheDocument()
    expect(screen.getByText('9° / 16°')).toBeInTheDocument()
  })

  it('avisa sem estragar a página se o pedido falhar', async () => {
    render(<TempoCard hoje="2026-11-09" carregar={() => Promise.reject(new Error('sem rede'))} />)
    expect(await screen.findByText('Sem ligação ao tempo de momento.')).toBeInTheDocument()
  })
})
