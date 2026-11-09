import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import userEvent from '@testing-library/user-event'
import { descreverCodigo, LISBOA, lerLocal, nomeDia, pedirTempo, procurarLocais, urlTempo } from './tempo'
import { TempoLocalCard } from './TempoLocalCard'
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

const fetchSimulado = (corpo: unknown, ok = true) => vi.fn(async (_url: RequestInfo | URL) => ({ ok, status: ok ? 200 : 500, json: async () => corpo }) as Response)

describe('pedido do tempo', () => {
  it('pede Lisboa à Open-Meteo e lê a resposta', async () => {
    const buscar = fetchSimulado(resposta)
    const t = await pedirTempo(LISBOA, buscar)
    expect(buscar).toHaveBeenCalledWith(urlTempo(LISBOA))
    expect(urlTempo(LISBOA)).toContain('latitude=38.72')
    expect(t.agora).toEqual({ temperatura: 17.6, sensacao: 16.2, codigo: 61, vento: 12.4 })
    expect(t.dias).toHaveLength(4)
    expect(t.dias[3]).toEqual({ data: '2026-11-12', codigo: 95, max: 16, min: 9.4, chuva: 90 })
  })

  it('falha se o serviço responder com erro ou sem dados', async () => {
    await expect(pedirTempo(LISBOA, fetchSimulado(resposta, false))).rejects.toThrow('500')
    await expect(pedirTempo(LISBOA, fetchSimulado({}))).rejects.toThrow('incompleta')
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
    render(<TempoCard hoje="2026-11-09" local="Lisboa" carregar={() => pedirTempo(LISBOA, fetchSimulado(resposta))} />)
    expect(await screen.findByText('18°')).toBeInTheDocument()
    expect(screen.getByText('Chuva')).toBeInTheDocument()
    expect(screen.getByText(/Sensação 16° · vento 12 km\/h · 12° a 18° · chuva 80%/)).toBeInTheDocument()
    expect(screen.getByText('Ter')).toBeInTheDocument()
    expect(screen.getByText('Qui')).toBeInTheDocument()
    expect(screen.getByText('9° / 16°')).toBeInTheDocument()
  })

  it('avisa sem estragar a página se o pedido falhar', async () => {
    render(<TempoCard hoje="2026-11-09" local="Lisboa" carregar={() => Promise.reject(new Error('sem rede'))} />)
    expect(await screen.findByText('Sem ligação ao tempo de momento.')).toBeInTheDocument()
  })
})

const porto = { nome: 'Porto', detalhe: 'Porto, Portugal', latitude: 41.15, longitude: -8.61 }

describe('localidade do tempo', () => {
  it('usa a localidade guardada e cai para Lisboa se não houver', () => {
    expect(lerLocal(null)).toEqual(LISBOA)
    expect(lerLocal({ tempoLocal: { nome: 'x' } })).toEqual(LISBOA)
    expect(lerLocal({ tempoLocal: porto })).toEqual(porto)
    expect(urlTempo(porto)).toContain('latitude=41.15&longitude=-8.61')
  })

  it('procura localidades na Open-Meteo', async () => {
    const buscar = fetchSimulado({ results: [{ name: 'Porto', latitude: 41.15, longitude: -8.61, admin1: 'Porto', country: 'Portugal' }, { name: 'sem coordenadas' }] })
    expect(await procurarLocais('Porto', buscar)).toEqual([porto])
    expect(String(buscar.mock.calls[0][0])).toContain('geocoding-api.open-meteo.com/v1/search?name=Porto')
    expect(await procurarLocais(' p ', buscar)).toEqual([])
    expect(await procurarLocais('xyz', fetchSimulado({}))).toEqual([])
  })

  it('na Conta, procura e guarda a localidade escolhida', async () => {
    const procurar = vi.fn(async () => [porto])
    const onGuardar = vi.fn(async () => {})
    render(<TempoLocalCard atual={LISBOA} procurar={procurar} onGuardar={onGuardar} />)
    expect(screen.getByText('Lisboa, Portugal')).toBeInTheDocument()
    await userEvent.type(screen.getByLabelText('Procurar localidade'), 'Porto')
    await userEvent.click(screen.getByRole('button', { name: 'Procurar' }))
    expect(procurar).toHaveBeenCalledWith('Porto')
    await userEvent.click(await screen.findByRole('button', { name: /Porto/ }))
    expect(onGuardar).toHaveBeenCalledWith(porto)
    expect(await screen.findByText('Guardado: Porto, Porto, Portugal')).toBeInTheDocument()
  })

  it('avisa se não conseguir guardar', async () => {
    render(<TempoLocalCard atual={LISBOA} procurar={async () => [porto]} onGuardar={() => Promise.reject(new Error('x'))} />)
    await userEvent.type(screen.getByLabelText('Procurar localidade'), 'Porto')
    await userEvent.click(screen.getByRole('button', { name: 'Procurar' }))
    await userEvent.click(await screen.findByRole('button', { name: /Porto/ }))
    expect(await screen.findByText('Não foi possível guardar a localidade. Nada mudou.')).toBeInTheDocument()
  })
})
