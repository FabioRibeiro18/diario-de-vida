type Props = {
  ligado: boolean
  onMudar: (ligado: boolean) => void
}

// Só aparece quando o Claude Code está instalado neste computador
export function ClaudeCard({ ligado, onMudar }: Props) {
  return (
    <section className="cartao">
      <h3>Claude</h3>
      <label className="opcao">
        <input type="checkbox" checked={ligado} onChange={(e) => onMudar(e.target.checked)} />
        Usar o Claude Code deste computador para procurar preços nas lojas
      </label>
      <p className="detalhe">Aparece na lista de compras um botão para procurar os preços nas lojas online, uma vez por dia. Usa a subscrição do Claude com que o Claude Code tem sessão iniciada, sem chave de API. Vale só para esta conta e neste computador.</p>
    </section>
  )
}
