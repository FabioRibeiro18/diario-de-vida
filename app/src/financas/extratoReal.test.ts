/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { PedirIa } from '../ia/ia'
import { lerExtratoBpi, type ItemTexto } from './extratoBpi'
import { chaveComerciante, importarExtrato, sugerirCategorias } from './movimentos'

// Só corre se indicares um extrato. Mostra apenas contagens: valores e nomes não aparecem.
const caminho = process.env.EXTRATO_PDF
const modelo = process.env.EXTRATO_OLLAMA

const pedirOllama: PedirIa = async (p) => {
  const r = await fetch('http://127.0.0.1:11434/api/chat', {
    method: 'POST',
    body: JSON.stringify({
      model: modelo,
      stream: false,
      format: 'json',
      messages: [{ role: 'system', content: p.systemPrompt }, { role: 'user', content: p.userPrompt }],
      options: { num_predict: p.maxTokens },
    }),
  })
  return ((await r.json()) as { message: { content: string } }).message.content
}

describe.runIf(caminho)('extrato real', () => {
  it('lê o PDF, os saldos batem certo e classifica', async () => {
    const { getDocument } = await import('pdfjs-dist/legacy/build/pdf.mjs')
    const doc = await getDocument({ data: new Uint8Array(readFileSync(caminho as string)), verbosity: 0 }).promise
    const paginas: ItemTexto[][] = []
    for (let n = 1; n <= doc.numPages; n += 1) {
      const c = await (await doc.getPage(n)).getTextContent()
      paginas.push(c.items.flatMap((i) => ('str' in i && i.str.trim() ? [{ x: i.transform[4], y: i.transform[5], s: i.str.trim() }] : [])))
    }
    const r = lerExtratoBpi(paginas)
    const somaOk = r.saldoInicialCentimos + r.movimentos.reduce((s, m) => s + m.centimos, 0) === r.saldoFinalCentimos
    const { estado } = importarExtrato({ movimentos: [], regras: {}, extra: [] }, r)
    const relatorio: Record<string, unknown> = {
      movimentos: r.movimentos.length,
      dentroDoPeriodo: r.movimentos.filter((m) => m.data >= r.periodo.de && m.data <= r.periodo.ate).length,
      chavesDistintas: new Set(estado.movimentos.map((m) => chaveComerciante(m.comerciante))).size,
      porRegras: estado.movimentos.filter((m) => m.categoria).length,
      somaOk,
    }
    if (modelo) {
      const inicio = Date.now()
      const s = await sugerirCategorias(estado, pedirOllama)
      const porCategoria: Record<string, number> = {}
      for (const m of s.estado.movimentos) {
        const c = m.categoria ?? 'sem categoria'
        porCategoria[c] = (porCategoria[c] ?? 0) + 1
      }
      Object.assign(relatorio, { pelaIa: s.sugeridos, segundos: Math.round((Date.now() - inicio) / 1000), porCategoria })
    }
    console.log(JSON.stringify(relatorio))
    expect(somaOk).toBe(true)
    expect(r.movimentos.length).toBeGreaterThan(0)
  }, 300_000)
})
