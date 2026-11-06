import { GlobalWorkerOptions, getDocument } from 'pdfjs-dist'
import urlDoTrabalhador from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import type { ItemTexto } from './extratoBpi'

GlobalWorkerOptions.workerSrc = urlDoTrabalhador

// Lê o texto e a posição de cada pedaço, sem enviar o ficheiro para lado nenhum.
export async function lerTextoDoPdf(ficheiro: File): Promise<ItemTexto[][]> {
  const tarefa = getDocument({ data: new Uint8Array(await ficheiro.arrayBuffer()), verbosity: 0 })
  try {
    const doc = await tarefa.promise
    const paginas: ItemTexto[][] = []
    for (let n = 1; n <= doc.numPages; n += 1) {
      const conteudo = await (await doc.getPage(n)).getTextContent()
      paginas.push(
        conteudo.items.flatMap((i) => ('str' in i && i.str.trim() ? [{ x: i.transform[4], y: i.transform[5], s: i.str.trim() }] : [])),
      )
    }
    return paginas
  } finally {
    await tarefa.destroy()
  }
}
