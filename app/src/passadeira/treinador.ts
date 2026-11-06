import type { PedirIa } from '../ia/ia'
import type { Historico, SessaoPlano } from './passadeira'

const PROMPT =
  'És um treinador de passadeira. Escreve em português de Portugal, em 3 ou 4 frases curtas, um conselho prático para os próximos treinos. Baseia-te só nos números indicados e não inventes outros. Não faças diagnósticos; se alguém sentir dor ou mal-estar, recomenda parar e falar com um profissional de saúde.'

const n = (v: number, c = 1) => v.toFixed(c)

// Só números de treino: nada de nomes, notas ou outros dados pessoais.
export function montarPedidoTreinador(h: Historico, sessaoHoje: SessaoPlano | undefined): string {
  const linhas = [
    `Sessões no total: ${h.sessoes}; distância total: ${n(h.kmTotal)} km; tempo total: ${n(h.minutosTotal, 0)} min.`,
    `Velocidade média de sempre: ${n(h.velocidadeMedia)} km/h.`,
    `Últimas sessões: ${n(h.minutosRecentes, 0)} min, ${n(h.kmRecentes, 2)} km, ${n(h.velocidadeRecente)} km/h de média.`,
    `Treinos por semana nas últimas 4 semanas: ${h.porSemana}.`,
  ]
  if (sessaoHoje) linhas.push(`Plano de hoje: ${sessaoHoje.descanso ? 'descanso' : sessaoHoje.texto.replace(/^\d{4}-\d{2}-\d{2}\s*[:·-]?\s*/, '')}.`)
  return linhas.join('\n')
}

export async function pedirConselho(h: Historico, sessaoHoje: SessaoPlano | undefined, pedir: PedirIa): Promise<string> {
  const r = await pedir({ systemPrompt: PROMPT, userPrompt: montarPedidoTreinador(h, sessaoHoje), maxTokens: 300, purpose: 'treinador' })
  return r.trim()
}
