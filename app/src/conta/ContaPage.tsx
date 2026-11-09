import { useEffect, useState, useSyncExternalStore, type FormEvent, type ReactNode } from 'react'
import { mensagemDeErro } from '../auth/authErrors'
import type { DayStore } from '../dados/dayStore'
import { calcularImc, faltaParaObjetivo, formatarNumero, paraNumero } from '../dados/pesoSono'
import { formatarData } from '../dados/resumoDia'
import { textoVersao } from '../versao'
import { gerarExportacao, lerPerfil, patchDeHoje, pesoInicial, pesoMaisRecente, progresso, validarPalavraPasse, validarPerfil, type Perfil } from './conta'

export type ContaApi = {
  lerConfig: () => Promise<unknown>
  gravarPerfil: (perfil: Perfil) => Promise<void>
  alterarPalavraPasse: (nova: string) => Promise<void>
  guardarFicheiro: (nome: string, conteudo: string, tipo: string) => void
}

type Props = { store: DayStore; hoje: string; email: string; horaAgora: () => string; api: ContaApi; extra?: ReactNode; topo?: ReactNode }

const INICIO = '2000-01-01'

function agora() {
  return new Date()
}

type CamposPerfil = { altura: string; peso: string; objetivo: string; metaKcal: string }

function FormPerfil({ inicial, onGuardar }: {
  inicial: CamposPerfil
  onGuardar: (c: CamposPerfil) => Promise<void>
}) {
  const [c, setC] = useState(inicial)
  const [mensagem, setMensagem] = useState('')
  const [erro, setErro] = useState('')
  const [aGuardar, setAGuardar] = useState(false)

  async function submeter(e: FormEvent) {
    e.preventDefault()
    setMensagem('')
    const problema = validarPerfil(c)
    setErro(problema ?? '')
    if (problema) return
    setAGuardar(true)
    try {
      await onGuardar(c)
      setMensagem('Perfil guardado.')
    } catch (err) {
      setErro(mensagemDeErro(err))
    } finally {
      setAGuardar(false)
    }
  }

  return (
    <form className="form-campos" onSubmit={submeter}>
      <div className="niveis campo-inteiro">
        <label>Altura (cm)<input name="altura" inputMode="numeric" autoComplete="off" value={c.altura} onChange={(e) => setC({ ...c, altura: e.target.value })} /></label>
        <label>Peso atual (kg)<input name="peso" inputMode="decimal" autoComplete="off" value={c.peso} onChange={(e) => setC({ ...c, peso: e.target.value })} /></label>
        <label>Peso objetivo (kg)<input name="objetivo" inputMode="decimal" autoComplete="off" value={c.objetivo} onChange={(e) => setC({ ...c, objetivo: e.target.value })} /></label>
        <label>Meta diária (kcal)<input name="meta-kcal" inputMode="numeric" autoComplete="off" value={c.metaKcal} onChange={(e) => setC({ ...c, metaKcal: e.target.value })} /></label>
      </div>
      {erro ? <p role="alert" className="erro campo-inteiro">{erro}</p> : null}
      {mensagem ? <p role="status" className="detalhe campo-inteiro">{mensagem}</p> : null}
      <button type="submit" className="secundario campo-inteiro" disabled={aGuardar}>{aGuardar ? 'A guardar…' : 'Guardar perfil'}</button>
    </form>
  )
}

function FormPalavraPasse({ onAlterar }: { onAlterar: (nova: string) => Promise<void> }) {
  const [nova, setNova] = useState('')
  const [repetir, setRepetir] = useState('')
  const [erro, setErro] = useState('')
  const [mensagem, setMensagem] = useState('')
  const [aGuardar, setAGuardar] = useState(false)

  async function submeter(e: FormEvent) {
    e.preventDefault()
    setMensagem('')
    const problema = validarPalavraPasse(nova, repetir)
    setErro(problema ?? '')
    if (problema) return
    setAGuardar(true)
    try {
      await onAlterar(nova)
      setNova('')
      setRepetir('')
      setMensagem('Palavra-passe alterada.')
    } catch (err) {
      setErro(mensagemDeErro(err))
    } finally {
      setAGuardar(false)
    }
  }

  return (
    <form className="form-campos" onSubmit={submeter}>
      <label>Palavra-passe nova<input name="nova" type="password" autoComplete="new-password" value={nova} onChange={(e) => setNova(e.target.value)} /></label>
      <label>Repetir palavra-passe<input name="repetir" type="password" autoComplete="new-password" value={repetir} onChange={(e) => setRepetir(e.target.value)} /></label>
      {erro ? <p role="alert" className="erro campo-inteiro">{erro}</p> : null}
      {mensagem ? <p role="status" className="detalhe campo-inteiro">{mensagem}</p> : null}
      <button type="submit" className="secundario campo-inteiro" disabled={aGuardar}>{aGuardar ? 'A guardar…' : 'Alterar palavra-passe'}</button>
    </form>
  )
}

export function ContaPage({ store, hoje, email, horaAgora, api, extra, topo }: Props) {
  useSyncExternalStore(store.subscribe, store.version)
  const [config, setConfig] = useState<unknown>(undefined)
  const [erroConfig, setErroConfig] = useState('')
  const [mensagemExportar, setMensagemExportar] = useState('')

  useEffect(() => {
    void store.refresh(INICIO, hoje)
    let ativo = true
    api.lerConfig().then((c) => {
      if (ativo) setConfig(c)
    }).catch(() => {
      if (ativo) setErroConfig('Não foi possível carregar o perfil. Verifica a internet e volta a abrir esta secção.')
    })
    return () => {
      ativo = false
    }
  }, [store, hoje, api])

  const dias = store.daysBetween(INICIO, hoje)
  const perfil = config === undefined ? null : lerPerfil(config)
  const recente = pesoMaisRecente(dias)
  const atual = recente?.peso ?? null
  const inicial = pesoInicial(dias)
  const imc = perfil ? calcularImc(atual, perfil.altura) : null
  const objetivo = perfil?.pesoObjetivo ?? null
  const feito = atual && objetivo && inicial ? progresso(inicial, atual, objetivo) : null

  async function guardarPerfil(c: CamposPerfil) {
    const novoPerfil = { altura: paraNumero(c.altura), pesoObjetivo: paraNumero(c.objetivo), metaKcal: paraNumero(c.metaKcal) }
    await api.gravarPerfil(novoPerfil)
    const novo = patchDeHoje(c, store.getDay(hoje), String(recente?.peso ?? ''), horaAgora())
    if (Object.keys(novo).length) store.update(hoje, novo)
    setConfig({ ...(config as object | null), perfil: novoPerfil })
  }

  async function exportar() {
    setMensagemExportar('')
    try {
      const atualizado = await api.lerConfig()
      api.guardarFicheiro(`diario-de-vida-${hoje}.json`, gerarExportacao(dias, atualizado, agora()), 'application/json')
      setMensagemExportar(`Cópia com ${dias.length} ${dias.length === 1 ? 'dia' : 'dias'} criada. Guarda-a num sítio seguro, porque tem dados pessoais.`)
    } catch (err) {
      setMensagemExportar(mensagemDeErro(err))
    }
  }

  return (
    <div className="pagina">
      <div className="dia-topo">
        <h2 className="titulo-pagina">Conta e perfil</h2>
        <span className="estado" translate="no">{email}</span>
      </div>
      <div className="cartoes">
        {topo}
        <section className="cartao">
          <h3>Perfil</h3>
          {erroConfig ? <p role="alert" className="erro">{erroConfig}</p> : null}
          {perfil ? (
            <FormPerfil
              key={`${perfil.altura}|${perfil.pesoObjetivo}|${perfil.metaKcal}|${atual}`}
              inicial={{ altura: perfil.altura ? String(perfil.altura) : '', peso: atual ? String(atual) : '', objetivo: objetivo ? String(objetivo) : '', metaKcal: perfil.metaKcal ? String(perfil.metaKcal) : '' }}
              onGuardar={guardarPerfil}
            />
          ) : !erroConfig ? <p role="status" className="vazio">A carregar…</p> : null}
          <p className="detalhe">
            {recente ? `Último registo de peso: ${formatarData(recente.data)}.` : 'Ainda não registaste o teu peso. O valor que indicares fica como o peso de hoje.'}
          </p>
        </section>

        <section className="cartao">
          <h3>Ponto de situação</h3>
          <dl className="metricas">
            <div><dt>IMC</dt><dd>{imc ? formatarNumero(imc.valor) : '—'}</dd></div>
            <div><dt>Do caminho</dt><dd>{feito === null ? '—' : `${Math.round(feito * 100)}%`}</dd></div>
          </dl>
          {feito !== null ? (
            <div className="barra" role="progressbar" aria-label="Progresso até ao objetivo" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(feito * 100)}>
              <i style={{ width: `${Math.round(feito * 100)}%` }} />
            </div>
          ) : null}
          {atual && objetivo ? <p className="detalhe">{faltaParaObjetivo(atual, objetivo)}</p> : null}
          {imc ? <p className="detalhe">{imc.categoria}. Valor indicativo, que não substitui a avaliação de um profissional de saúde.</p> : null}
        </section>

        <section className="cartao">
          <h3>Palavra-passe</h3>
          <FormPalavraPasse onAlterar={api.alterarPalavraPasse} />
        </section>

        {extra}

        <section className="cartao">
          <h3>Os teus dados</h3>
          <p className="detalhe">Descarrega uma cópia dos teus registos do dia a dia. As Finanças ficam fora desta cópia, cifradas neste computador.</p>
          <div className="acoes"><button type="button" className="secundario" onClick={() => void exportar()}>Exportar cópia (JSON)</button></div>
          <p role="status" className="detalhe">{mensagemExportar}</p>
          <p className="detalhe versao-app">{textoVersao()}</p>
        </section>
      </div>
    </div>
  )
}
