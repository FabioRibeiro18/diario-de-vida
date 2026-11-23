// Água do dia em copos de 200 ml. O ritmo espalha a meta das 9h às 22h,
// igual ao alerta do Windows e ao painel do Obsidian.

export const ML_POR_COPO = 200
const INICIO = 9
const FIM = 22

export function litros(copos: number): string {
  return `${(copos * ML_POR_COPO / 1000).toLocaleString('pt-PT', { maximumFractionDigits: 1 })} L`
}

export type Ritmo = { estado: 'cumprida' | 'frente' | 'ritmo' | 'atras'; texto: string }

export function ritmoAgua(copos: number, meta: number, agora: Date): Ritmo {
  if (copos >= meta) return { estado: 'cumprida', texto: 'Meta cumprida' }
  const h = agora.getHours() + agora.getMinutes() / 60
  const esperado = meta * Math.min(1, Math.max(0, (h - INICIO) / (FIM - INICIO)))
  const dif = copos - esperado
  if (dif >= 1) return { estado: 'frente', texto: `À frente do ritmo (+${litros(dif)})` }
  if (dif <= -1) return { estado: 'atras', texto: `Atrás do ritmo (−${litros(-dif)})` }
  return { estado: 'ritmo', texto: 'No ritmo' }
}

// Um elemento por copo da meta: cheio, meio ou vazio.
export function coposDesenho(copos: number, meta: number): ('cheio' | 'meio' | 'vazio')[] {
  const n = Math.max(meta, Math.ceil(copos))
  return Array.from({ length: n }, (_, i) => (copos >= i + 1 ? 'cheio' : copos > i ? 'meio' : 'vazio'))
}
