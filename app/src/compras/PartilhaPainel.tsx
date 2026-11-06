import { useEffect, useState, type FormEvent } from 'react'
import type { ListaStore } from './lista'
import type { ApiPartilha, EstadoPartilha } from './listaSupabase'

type Props = { store: ListaStore; api: ApiPartilha; copiar: (texto: string) => Promise<void> }

export function PartilhaPainel({ store, api, copiar }: Props) {
  const [estado, setEstado] = useState<EstadoPartilha | null>(null)
  const [codigo, setCodigo] = useState('')
  const [escrito, setEscrito] = useState('')
  const [erro, setErro] = useState('')
  const [aviso, setAviso] = useState('')
  const [aConfirmar, setAConfirmar] = useState(false)
  const [ocupado, setOcupado] = useState(false)

  useEffect(() => {
    let ativo = true
    api.estado().then((e) => { if (ativo) setEstado(e) }).catch(() => { if (ativo) setErro('Não foi possível ver a partilha. Verifica a internet.') })
    return () => { ativo = false }
  }, [api])

  async function fazer(acao: () => Promise<void>, falhou: string) {
    setOcupado(true)
    setErro('')
    setAviso('')
    try {
      await acao()
      setEstado(await api.estado())
    } catch {
      setErro(falhou)
    } finally {
      setOcupado(false)
    }
  }

  const gerar = () => fazer(async () => {
    const atual = await api.estado()
    if (!atual.emCasa) await api.criar(store.obter())
    await store.carregar()
    setCodigo(await api.convite())
  }, 'Não foi possível criar o código.')

  function entrar(e: FormEvent) {
    e.preventDefault()
    if (!escrito.trim()) return
    void fazer(async () => {
      if (!(await api.entrar(escrito))) {
        setErro('Este código não serve. Pode ter expirado ou já ter sido usado; pede um novo.')
        return
      }
      // a lista própria junta-se à partilhada: nada do que estava neste computador se perde
      store.esquecerBase()
      await store.carregar()
      setEscrito('')
      setAviso('Já estão a partilhar. A tua lista juntou-se à da casa.')
    }, 'Não foi possível entrar na partilha.')
  }

  const sair = () => fazer(async () => {
    await api.sair()
    store.esquecerBase()
    await store.carregar()
    setAConfirmar(false)
    setCodigo('')
    setAviso('Deixaste de partilhar. Ficas com uma cópia do que estava na lista.')
  }, 'Não foi possível sair da partilha.')

  return (
    <div className="dia-colunas">
      <main className="dia-principal">
        <section className="cartao">
          <div className="momento-topo"><h3>Partilhar a Casa</h3></div>
          <p className="detalhe">Partilha a lista de compras, os gastos do mês, a despensa e as lojas com outra conta. Peso, sono, refeições, trabalho e chat continuam privados. Os preços lidos ficam em cada computador. As Finanças ativam-se a seguir, em Finanças → Orçamento.</p>
          {estado === null && !erro ? <p className="vazio">A ver a partilha…</p> : null}
          {estado && !estado.disponivel ? <p className="vazio">A partilha ainda não está ativa na base de dados. Enquanto isso, a tua lista continua a funcionar normalmente.</p> : null}
          {estado?.disponivel && estado.emCasa ? <p role="status"><strong>{estado.membros >= 2 ? 'A partilhar entre duas contas.' : 'À espera da outra conta.'}</strong></p> : null}
          {estado?.disponivel && (!estado.emCasa || estado.membros < 2) ? (
            <div className="acoes">
              <button type="button" className="secundario" disabled={ocupado} onClick={() => void gerar()}>Criar código de convite</button>
            </div>
          ) : null}
          {codigo ? (
            <div className="form-lista-curta">
              <strong className="codigo-convite">{codigo}</strong>
              <button type="button" className="secundario" onClick={() => void copiar(codigo).then(() => setAviso('Código copiado.')).catch(() => setErro('Não foi possível copiar.'))}>Copiar</button>
              <small className="campo-inteiro">Vale 24 horas e só uma vez. Na outra conta, em Casa → Partilha, escreve-o em «Tenho um código».</small>
            </div>
          ) : null}
          {estado?.disponivel && !estado.emCasa ? (
            <form className="form-lista-curta" onSubmit={entrar}>
              <input name="codigo" autoComplete="off" aria-label="Tenho um código" placeholder="Tenho um código" value={escrito} onChange={(e) => setEscrito(e.target.value)} />
              <button type="submit" className="secundario" disabled={ocupado}>Entrar</button>
            </form>
          ) : null}
          {estado?.disponivel && estado.emCasa ? (
            aConfirmar ? (
              <div className="acoes">
                <span>Deixar de partilhar? Ficas com uma cópia neste computador.</span>
                <button type="button" className="secundario" disabled={ocupado} onClick={() => void sair()}>Sim, deixar</button>
                <button type="button" className="secundario" onClick={() => setAConfirmar(false)}>Não</button>
              </div>
            ) : <div className="acoes"><button type="button" className="sugestao" onClick={() => setAConfirmar(true)}>Deixar de partilhar</button></div>
          ) : null}
          {erro ? <p role="alert" className="erro">{erro}</p> : null}
          {aviso ? <p role="status" className="detalhe">{aviso}</p> : null}
        </section>
      </main>
    </div>
  )
}
