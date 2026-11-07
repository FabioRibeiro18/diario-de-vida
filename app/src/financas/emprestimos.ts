import { faltaCobrar, type Cobranca } from './orcamento'

export type SituacaoPrazo = { estado: 'pago' | 'atrasado' | 'hoje' | 'breve' | 'normal' | 'semPrazo'; dias: number | null; texto: string }

const PERTO_DIAS = 7

const emDias = (data: string) => {
  const [a, m, d] = data.split('-').map(Number)
  return Date.UTC(a, m - 1, d) / 86_400_000
}

export const emFalta = (c: Cobranca) => Math.max(0, faltaCobrar(c))

export function situacaoPrazo(c: Cobranca, hoje: string): SituacaoPrazo {
  if (emFalta(c) === 0) return { estado: 'pago', dias: null, texto: 'Pago' }
  if (!c.prazo) return { estado: 'semPrazo', dias: null, texto: 'Sem prazo' }
  const dias = emDias(c.prazo) - emDias(hoje)
  if (dias < 0) return { estado: 'atrasado', dias, texto: `Atrasado ${-dias} ${dias === -1 ? 'dia' : 'dias'}` }
  if (dias === 0) return { estado: 'hoje', dias, texto: 'Termina hoje' }
  return { estado: dias <= PERTO_DIAS ? 'breve' : 'normal', dias, texto: `Faltam ${dias} ${dias === 1 ? 'dia' : 'dias'}` }
}

// O mais urgente primeiro; os pagos ficam no fim.
export function ordenarEmprestimos(lista: Cobranca[], hoje: string): Cobranca[] {
  const peso = (c: Cobranca) => {
    const s = situacaoPrazo(c, hoje)
    return s.estado === 'pago' ? 2 : s.estado === 'semPrazo' ? 1 : 0
  }
  return [...lista].sort((a, b) => peso(a) - peso(b) || (a.prazo ?? '').localeCompare(b.prazo ?? '') || a.nome.localeCompare(b.nome, 'pt'))
}

export function totaisEmprestimos(lista: Cobranca[], hoje: string): { aReceber: number; aPagar: number; atrasados: number } {
  return lista.reduce((t, c) => ({
    aReceber: t.aReceber + (c.sentido === 'devo' ? 0 : emFalta(c)),
    aPagar: t.aPagar + (c.sentido === 'devo' ? emFalta(c) : 0),
    atrasados: t.atrasados + (situacaoPrazo(c, hoje).estado === 'atrasado' ? 1 : 0),
  }), { aReceber: 0, aPagar: 0, atrasados: 0 })
}

// Quantos precisam de atenção: em atraso ou a terminar nos próximos dias.
export function prazosProximos(lista: Cobranca[], hoje: string): number {
  return lista.filter((c) => ['atrasado', 'hoje', 'breve'].includes(situacaoPrazo(c, hoje).estado)).length
}

export function validarPagamento(c: Cobranca, valor: number | null): string | null {
  if (!valor || valor <= 0) return 'Escreve o valor.'
  return Math.round(valor * 100) > emFalta(c) ? 'Esse valor é maior do que o que falta.' : null
}
