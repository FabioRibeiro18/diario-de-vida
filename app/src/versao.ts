declare const __GERADA_EM__: string | undefined

const FORMATO = new Intl.DateTimeFormat('pt-PT', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })

// "Versão de 9 de nov. de 2026, 22:09"; nos testes e no modo de desenvolvimento não há data
export function textoVersao(geradaEm: string | null = typeof __GERADA_EM__ === 'string' ? __GERADA_EM__ : null): string {
  const d = geradaEm ? new Date(geradaEm) : null
  return d && !Number.isNaN(d.getTime()) ? `Versão de ${FORMATO.format(d)}` : 'Versão de desenvolvimento'
}
