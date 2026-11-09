import type { Evento } from '../calendario/calendario'
import { formatarEuros } from '../compras/lista'

// O que a app já sabe sobre hoje, para o gato falar de coisas concretas em cada página.
export type Contexto = {
  hoje: string
  agora: string // HH:MM
  eventos: Evento[]
  porComprar: number
  gastoMes: number | null
  previsao: number | null
  alertas: number
  prazos: number
  porRever?: number
  copos: number
  metaCopos: number
}

const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`
const faltam = (n: number) => (n === 1 ? 'Falta' : 'Faltam')

function eventosDeHoje(c: Contexto): Evento[] {
  return c.eventos.filter((e) => e.data === c.hoje).sort((a, b) => a.inicio.localeCompare(b.inicio))
}

function proximoEvento(c: Contexto): Evento | undefined {
  return eventosDeHoje(c).find((e) => !e.inicio || e.inicio >= c.agora)
}

// Frases com dados reais; as primeiras são as mais importantes. Sem dados, devolve uma lista vazia.
export function falasComDados(pagina: string, c: Contexto): string[] {
  const out: string[] = []
  const prox = proximoEvento(c)
  const doDia = eventosDeHoje(c)
  const falta = c.metaCopos - c.copos

  switch (pagina) {
    case 'dia':
      if (prox) out.push(`A seguir${prox.inicio ? ` às ${prox.inicio}` : ''}: ${prox.titulo}. 📅`)
      if (falta > 0) out.push(`${faltam(falta)} ${plural(falta, 'copo', 'copos')} de água para a meta de hoje. 💧`)
      if (c.porComprar > 0) out.push(`Há ${plural(c.porComprar, 'coisa', 'coisas')} por comprar na lista da casa.`)
      break
    case 'calendario':
      if (!doDia.length) out.push('Hoje não tens nada marcado. Dia livre! 🎈')
      else if (prox) out.push(`Hoje tens ${plural(doDia.length, 'evento', 'eventos')}. O próximo${prox.inicio ? ` é às ${prox.inicio}` : ''}: ${prox.titulo}.`)
      else out.push(`Os ${plural(doDia.length, 'evento', 'eventos')} de hoje já passaram. Bom trabalho!`)
      break
    case 'compras':
      out.push(c.porComprar > 0
        ? `${faltam(c.porComprar)} ${plural(c.porComprar, 'coisa', 'coisas')} na lista de compras deste mês. 🛒`
        : 'A lista de compras está toda feita. Nada por comprar! ✅')
      break
    case 'financas':
      if (c.gastoMes !== null) {
        out.push(`Este mês já saíram ${formatarEuros(c.gastoMes)}.${c.previsao !== null && c.previsao !== c.gastoMes ? ` A previsão para o fim do mês é ${formatarEuros(c.previsao)}.` : ''}`)
      }
      if (c.porRever) out.push(`Tens ${plural(c.porRever, 'movimento', 'movimentos')} por classificar. Dás-me uma ajuda a arrumá-${c.porRever === 1 ? 'lo' : 'los'}? 🗂`)
      if (c.alertas > 0) out.push(`Tens ${plural(c.alertas, 'aviso', 'avisos')} nas finanças. Vale a pena espreitar. ⚠️`)
      if (c.prazos > 0) out.push(`Há ${plural(c.prazos, 'prazo', 'prazos')} de empréstimos a aproximar-se.`)
      break
    case 'passadeira':
      if (prox && prox.tipo === 'treino') out.push(`Treino marcado para hoje${prox.inicio ? ` às ${prox.inicio}` : ''}. Bora! 🏃`)
      break
    case 'trabalho':
      if (prox) out.push(`Não te esqueças: ${prox.titulo}${prox.inicio ? ` às ${prox.inicio}` : ''}.`)
      break
  }
  return out
}
