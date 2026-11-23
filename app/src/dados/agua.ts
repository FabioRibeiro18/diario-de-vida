// Quando chega a hora do próximo copo. A meta espalha-se das 9h às 22h,
// igual ao alerta do Windows: estás em dia enquanto os copos bebidos
// chegarem para o ritmo; o próximo copo é quando deixam de chegar.

const INICIO = 9
const FIM = 22

export function proximoCopo(copos: number, meta: number, agora: Date): string {
  if (meta <= 0 || copos >= meta) return 'Meta de água cumprida'
  const devido = Math.round(INICIO * 60 + ((FIM - INICIO) * 60 * copos) / meta) // minutos do dia
  const falta = devido - (agora.getHours() * 60 + agora.getMinutes())
  if (falta <= 0) return 'Próximo copo: agora'
  const hh = Math.floor(devido / 60)
  const mm = devido % 60
  const as = `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`
  const h = Math.floor(falta / 60)
  const m = falta % 60
  const daqui = h ? `${h} h${m ? ` ${m} min` : ''}` : `${m} min`
  return `Próximo copo daqui a ${daqui} (${as})`
}
