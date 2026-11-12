import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { ComprasPage } from './ComprasPage'
import { jaProcurouHoje, linksDoClaude, lojaOnline, marcarProcura, procurarPrecos, type ClaudeLocal } from './claudePrecos'
import { criarListaStore, produtosConhecidos, type Lista } from './lista'

function memoria() {
  const m = new Map<string, string>()
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) }
}

const pagina = (euros: string) => `<script type="application/ld+json">{"@type":"Product","offers":{"price":"${euros}"}}</script>`

const RESPOSTA = JSON.stringify({
  links: [
    { i: 0, loja: 'Continente', link: 'https://www.continente.pt/produto/leite-1.html' },
    { i: 0, loja: 'Pingo Doce', link: 'https://www.pingodoce.pt/produtos/leite-2' },
    { i: 0, loja: 'Outra', link: 'https://loja-falsa.pt/leite' },
    { i: 0, loja: 'Continente', link: 'https://www.continente.pt/produto/leite-repetido.html' },
    { i: 9, loja: 'Continente', link: 'https://www.continente.pt/produto/nada.html' },
    { i: 1, loja: 'Auchan', link: 'http://www.auchan.pt/arroz' },
  ],
})

const pedirNada = vi.fn().mockRejectedValue(new Error('sem modelo'))

describe('preços com o Claude Code', () => {
  it('só aceita links https das lojas da lista', () => {
    expect(lojaOnline('https://www.continente.pt/produto/a.html')).toBe('Continente')
    expect(lojaOnline('https://continente.pt.falso.com/a')).toBeNull()
    expect(lojaOnline('http://www.continente.pt/a')).toBeNull()
    expect(lojaOnline('não é link')).toBeNull()
    const links = linksDoClaude(RESPOSTA, ['Leite', 'Arroz'])
    expect(links).toEqual([
      { nome: 'Leite', loja: 'Continente', link: 'https://www.continente.pt/produto/leite-1.html' },
      { nome: 'Leite', loja: 'Pingo Doce', link: 'https://www.pingodoce.pt/produtos/leite-2' },
    ])
  })

  it('lê o preço em cada página e o mais barato fica por último', async () => {
    const claude: ClaudeLocal = { disponivel: async () => true, procurarLinks: vi.fn(async () => RESPOSTA) }
    const lerPagina = vi.fn(async (url: string) => pagina(url.includes('continente') ? '1.09' : '0.99'))
    const lidos: [string, number | null, string, string][] = []
    const r = await procurarPrecos(['Leite', 'Arroz'], claude, lerPagina, pedirNada, '2026-11', '2026-11-12', (n, p, link) => lidos.push([n, p.centimos, p.loja, link]))
    expect(claude.procurarLinks).toHaveBeenCalledWith(['Leite', 'Arroz'])
    expect(lidos).toEqual([
      ['Leite', 109, 'Continente', 'https://www.continente.pt/produto/leite-1.html'],
      ['Leite', 99, 'Pingo Doce', 'https://www.pingodoce.pt/produtos/leite-2'],
    ])
    expect(r).toEqual({ produtos: 1, precos: 2, semPreco: ['Arroz'] })
  })

  it('uma procura por dia', () => {
    const m = memoria()
    expect(jaProcurouHoje(m, 'u', '2026-11-12')).toBe(false)
    marcarProcura(m, 'u', '2026-11-12')
    expect(jaProcurouHoje(m, 'u', '2026-11-12')).toBe(true)
    expect(jaProcurouHoje(m, 'u', '2026-11-13')).toBe(false)
    expect(jaProcurouHoje(m, 'outra', '2026-11-12')).toBe(false)
  })

  it('na lista: o botão só aparece com o Claude ligado, grava o mais barato e o link, e fica bloqueado até amanhã', async () => {
    const dados: { v: Lista | null } = { v: null }
    const store = criarListaStore({ ler: async () => dados.v, gravar: async (l) => { dados.v = l } }, memoria(), 'u')
    const lerPagina = vi.fn(async (url: string) => pagina(url.includes('continente') ? '1.09' : '0.99'))
    const claude: ClaudeLocal = { disponivel: async () => true, procurarLinks: vi.fn(async () => RESPOSTA) }
    const props = { store, hoje: '2026-11-12', copiar: vi.fn(async () => {}), guardarFicheiro: vi.fn(), uid: 'u', armazem: memoria(), pedirLocal: pedirNada, lerPagina }
    const { rerender } = render(<ComprasPage {...props} />)
    expect(screen.queryByRole('button', { name: /Procurar preços nas lojas/ })).toBeNull()
    rerender(<ComprasPage {...props} claude={claude} />)
    const user = userEvent.setup()
    await user.type(screen.getByRole('combobox', { name: 'Item' }), 'Leite{Enter}')
    await user.click(screen.getByRole('button', { name: /Procurar preços nas lojas/ }))
    expect(await screen.findByText(/2 preços lidos para 1 produto/)).toBeInTheDocument()
    const linha = screen.getByRole('button', { name: 'Remover Leite' }).closest('li')
    expect(linha?.textContent).toMatch(/0,99.*Pingo Doce/)
    expect(produtosConhecidos(store.obter()).find((p) => p.name === 'Leite')?.link).toBe('https://www.pingodoce.pt/produtos/leite-2')
    await waitFor(() => expect(screen.getByRole('button', { name: /Procurar preços nas lojas/ })).toBeDisabled())
  })
})
