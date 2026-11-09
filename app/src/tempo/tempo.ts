// O tempo em Lisboa, pela Open-Meteo (gratuita, sem chave).

export type DiaTempo = { data: string; codigo: number; max: number; min: number; chuva: number | null }
export type Tempo = { agora: { temperatura: number; sensacao: number; codigo: number; vento: number }; dias: DiaTempo[] }

export const LISBOA = { latitude: 38.72, longitude: -9.14 }

export const URL_TEMPO = 'https://api.open-meteo.com/v1/forecast'
  + `?latitude=${LISBOA.latitude}&longitude=${LISBOA.longitude}`
  + '&current=temperature_2m,apparent_temperature,weather_code,wind_speed_10m'
  + '&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max'
  + '&timezone=Europe%2FLisbon&forecast_days=4'

type Resposta = {
  current?: { temperature_2m?: number; apparent_temperature?: number; weather_code?: number; wind_speed_10m?: number }
  daily?: { time?: string[]; weather_code?: number[]; temperature_2m_max?: number[]; temperature_2m_min?: number[]; precipitation_probability_max?: (number | null)[] }
}

export function lerResposta(r: Resposta): Tempo {
  const c = r.current
  const d = r.daily
  if (!c || typeof c.temperature_2m !== 'number' || !d?.time) throw new Error('Resposta do tempo incompleta')
  return {
    agora: {
      temperatura: c.temperature_2m,
      sensacao: c.apparent_temperature ?? c.temperature_2m,
      codigo: c.weather_code ?? 0,
      vento: c.wind_speed_10m ?? 0,
    },
    dias: d.time.map((data, i) => ({
      data,
      codigo: d.weather_code?.[i] ?? 0,
      max: d.temperature_2m_max?.[i] ?? NaN,
      min: d.temperature_2m_min?.[i] ?? NaN,
      chuva: d.precipitation_probability_max?.[i] ?? null,
    })),
  }
}

export async function pedirTempo(buscar: typeof fetch = fetch): Promise<Tempo> {
  const res = await buscar(URL_TEMPO)
  if (!res.ok) throw new Error(`Tempo: ${res.status}`)
  return lerResposta(await res.json())
}

// Códigos WMO usados pela Open-Meteo.
export function descreverCodigo(codigo: number): { texto: string; icone: string } {
  if (codigo === 0) return { texto: 'Céu limpo', icone: '☀️' }
  if (codigo === 1) return { texto: 'Pouco nublado', icone: '🌤️' }
  if (codigo === 2) return { texto: 'Parcialmente nublado', icone: '⛅' }
  if (codigo === 3) return { texto: 'Nublado', icone: '☁️' }
  if (codigo === 45 || codigo === 48) return { texto: 'Nevoeiro', icone: '🌫️' }
  if (codigo >= 51 && codigo <= 57) return { texto: 'Chuvisco', icone: '🌦️' }
  if (codigo >= 61 && codigo <= 67) return { texto: 'Chuva', icone: '🌧️' }
  if (codigo >= 71 && codigo <= 77) return { texto: 'Neve', icone: '🌨️' }
  if (codigo >= 80 && codigo <= 82) return { texto: 'Aguaceiros', icone: '🌦️' }
  if (codigo === 85 || codigo === 86) return { texto: 'Aguaceiros de neve', icone: '🌨️' }
  if (codigo >= 95) return { texto: 'Trovoada', icone: '⛈️' }
  return { texto: 'Tempo variável', icone: '🌡️' }
}

const DIAS_SEMANA = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb']

export function nomeDia(data: string, hoje: string): string {
  if (data === hoje) return 'Hoje'
  const [a, m, d] = data.split('-').map(Number)
  return DIAS_SEMANA[new Date(a, m - 1, d).getDay()]
}

export const graus = (n: number) => `${Math.round(n)}°`
