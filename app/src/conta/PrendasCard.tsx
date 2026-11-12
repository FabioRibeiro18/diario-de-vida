import { epocaDeNatal } from '../compras/prendas'

type Props = {
  ativo: boolean
  hoje: string
  onMudar: (ativo: boolean) => void
}

export function PrendasCard({ ativo, hoje, onMudar }: Props) {
  const epoca = epocaDeNatal(hoje)
  return (
    <section className="cartao">
      <h3>🎄 Prendas de Natal</h3>
      <label className="opcao">
        <input type="checkbox" checked={ativo} onChange={(e) => onMudar(e.target.checked)} />
        Mostrar as Prendas de Natal em Casa
      </label>
      <p className="detalhe">
        Área sazonal para combinar as prendas com a Marta: para quem, ideia, preço, quem compra e se já está embrulhada.
        As prendas são partilhadas com a casa; esta opção vale só para esta conta.
        {!ativo && epoca ? ' Já é época de Natal: boa altura para a ligar.' : ''}
        {ativo && !epoca ? ' O Natal já passou: pode desligar até ao próximo ano, as prendas ficam guardadas.' : ''}
      </p>
    </section>
  )
}
