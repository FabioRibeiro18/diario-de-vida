type Props = {
  ativo: boolean
  onMudar: (ativo: boolean) => void
}

export function ApagaoCard({ ativo, onMudar }: Props) {
  return (
    <section className="cartao">
      <h3>Plano Apagão</h3>
      <label className="opcao">
        <input type="checkbox" checked={ativo} onChange={(e) => onMudar(e.target.checked)} />
        Mostrar o Plano Apagão em Casa
      </label>
      <p className="detalhe">Kit de emergência, o que fazer durante um corte de luz e lembrete para rever o kit. O plano é partilhado com a casa; esta opção vale só neste computador.</p>
    </section>
  )
}
