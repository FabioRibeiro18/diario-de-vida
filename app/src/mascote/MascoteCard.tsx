import { useEffect, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from 'react'
import type { DayStore, KeyValue } from '../dados/dayStore'
import { lerHumor } from '../dados/humor'
import { horasDeSono } from '../dados/pesoSono'
import { dataLocal, resumirDia, somarDias } from '../dados/resumoDia'
import type { DadosPainel } from '../dados/PainelHoje'
import { desenhar, rgb, temCenario } from './desenho'
import { falasComDados } from './falasDados'
import {
  CORES, EXPRESSOES, INTERVALO_FALA, OPCOES, PECAS, TEMAS, aleatoria, coresDoTema, falasDaPagina, guardarConfig, lerConfig,
  esconderNoDia, lerEscondido, listaDeDicas, normalizar, proximaDica, reagir, reporConfig, sequencia, subscrever, subscreverEscondido,
  type CampoCor, type Config, type Estado, type Expressao, type Opcao, type Peca,
} from './mascote'

function useConfig(storage: KeyValue): Config {
  return useSyncExternalStore(subscrever, () => lerConfig(storage))
}

const horaMin = (d: Date) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`

// hora atual (HH:MM), atualizada de minuto a minuto: cenário que muda com a hora e próximos eventos
function useAgora(): string {
  const [agora, setAgora] = useState(() => horaMin(new Date()))
  useEffect(() => {
    const t = setInterval(() => setAgora(horaMin(new Date())), 60_000)
    return () => clearInterval(t)
  }, [])
  return agora
}

function useHora(): number {
  return Number(useAgora().slice(0, 2))
}

// os dados do painel (agenda e finanças) leem-se no máximo uma vez por minuto
const RECARREGAR_MS = 60_000

function Palco({ cfg, expressao, hora, className = '' }: { cfg: Config; expressao: Expressao; hora: number; className?: string }) {
  const estilo = { '--mascote-brilho': rgb(cfg.colors.eyes).join(',') } as CSSProperties
  const cenario = temCenario(cfg)
  const classes = ['mascote-palco', cenario ? 'com-cenario' : cfg.glow ? '' : 'sem-brilho', className].filter(Boolean).join(' ')
  // o SVG é gerado só a partir de valores validados (cores #rrggbb e opções fixas)
  return <div className={classes} style={estilo} dangerouslySetInnerHTML={{ __html: desenhar(cfg, expressao, { hora }) }} />
}

const TAMANHO: Record<string, number> = { small: 60, normal: 80, big: 112 }

function estadoDeHoje(store: DayStore, hoje: string, hora: number): Estado {
  const dados = store.getDay(hoje)
  const dia = resumirDia(dados)
  return {
    humor: lerHumor(dados), sono: horasDeSono(dados.bedtime, dados.waketime), copos: dia.copos, metaCopos: dia.metaCopos,
    sequencia: sequencia((d) => store.getDay(d), hoje, somarDias), hora,
  }
}

// O gato num canto do ecrã, em todas as páginas, com falas próprias de cada página.
export function MascoteCompanheiro({ storage, store, hoje, pagina, onPersonalizar, carregar, porComprar = 0 }: {
  storage: KeyValue; store: DayStore; hoje: string; pagina: string; onPersonalizar: () => void
  /** Agenda e finanças de hoje, para o gato falar de coisas concretas. */
  carregar?: () => Promise<DadosPainel>
  porComprar?: number
}) {
  const cfg = useConfig(storage)
  useSyncExternalStore(store.subscribe, store.version)
  const escondido = useSyncExternalStore(subscreverEscondido, () => lerEscondido(storage))
  const agora = useAgora()
  const hora = Number(agora.slice(0, 2))
  const [painel, setPainel] = useState<{ dados: DadosPainel; em: number } | null>(null)

  useEffect(() => {
    if (!carregar || cfg.companion === 'off') return
    if (painel && Date.now() - painel.em < RECARREGAR_MS) return
    const pedido = { vivo: true }
    carregar().then((dados) => {
      if (pedido.vivo) setPainel({ dados, em: Date.now() })
    }).catch(() => {
      // sem agenda nem finanças, o gato usa só as falas gerais
    })
    return () => {
      pedido.vivo = false
    }
  }, [carregar, pagina, cfg.companion, painel])
  const [fala, setFala] = useState({ pagina, n: 0, visivel: true, dica: -1 as number | null })
  const [salto, setSalto] = useState(0)

  // ao mudar de página, o gato diz logo uma fala dessa página
  if (fala.pagina !== pagina) setFala({ pagina, n: 0, visivel: true, dica: null })

  const estado = estadoDeHoje(store, hoje, hora)
  const proprias = falasDaPagina(pagina, cfg)
  const soMinhas = cfg.onlyMine && cfg.phrases.trim() !== ''
  // primeiro o que é concreto (agenda, lista, finanças), depois as falas gerais da página
  const falas = soMinhas ? proprias : [...falasComDados(pagina, {
    hoje, agora, eventos: painel?.dados.eventos ?? [], porComprar,
    gastoMes: painel?.dados.gastoMes ?? null, previsao: painel?.dados.previsao ?? null,
    alertas: painel?.dados.alertas ?? 0, prazos: painel?.dados.prazos ?? 0, porRever: painel?.dados.porRever ?? 0,
    copos: estado.copos, metaCopos: estado.metaCopos,
  }), ...proprias]
  const reacao = reagir(estado, cfg.tone, cfg.nick)
  const dicas = listaDeDicas(cfg)
  // no Dia começa por comentar o teu dia; depois vai alternando as falas da página
  const texto = fala.dica !== null && fala.dica >= 0 && dicas[fala.dica] ? `💡 ${dicas[fala.dica]}`
    : pagina === 'dia' && fala.n % (falas.length + 1) === 0 ? reacao.texto
    : falas[(pagina === 'dia' ? fala.n - 1 : fala.n) % falas.length] ?? reacao.texto

  useEffect(() => {
    const ms = INTERVALO_FALA[cfg.chatter] ?? 0
    if (!ms) return
    const t = setInterval(() => setFala((f) => ({ ...f, n: f.n + 1, visivel: true, dica: null })), ms)
    return () => clearInterval(t)
  }, [cfg.chatter])

  useEffect(() => {
    if (!fala.visivel) return
    const t = setTimeout(() => setFala((f) => ({ ...f, visivel: false })), 9_000)
    return () => clearTimeout(t)
  }, [fala.visivel, fala.n, fala.pagina])

  // escondido só hoje: amanhã volta sozinho
  if (cfg.companion === 'off' || escondido === hoje) return null
  const lado = TAMANHO[cfg.cardSize] ?? 80

  return (
    <aside className={`mascote-companheiro ${cfg.corner === 'left' ? 'esquerda' : 'direita'}`} aria-label={`Mascote ${cfg.name}`}>
      {cfg.bubble && fala.visivel ? (
        <div className="mascote-companheiro-balao" role="status">
          <span>{texto}</span>
          <button type="button" className="ligacao mascote-esconder" onClick={() => esconderNoDia(storage, hoje)}>Esconder por hoje</button>
          <button type="button" className="mascote-fechar" aria-label="Fechar balão" onClick={() => setFala((f) => ({ ...f, visivel: false }))}>×</button>
        </div>
      ) : null}
      <button type="button" className="mascote-companheiro-gato" style={{ width: lado, height: lado }} title={`${cfg.name}: clica para falar comigo. Botão direito para personalizar.`}
        aria-label={`Falar com ${cfg.name}`}
        onClick={() => {
          // com as dicas ligadas, o clique dá uma dica; senão, passa à fala seguinte
          setFala((f) => cfg.tips ? { ...f, visivel: true, dica: proximaDica(f.dica ?? -1, dicas.length) } : { ...f, n: f.n + 1, visivel: true, dica: null })
          setSalto((n) => n + 1)
        }}
        onContextMenu={(e) => { e.preventDefault(); onPersonalizar() }}>
        <Palco key={salto} cfg={cfg} expressao={reacao.expressao} hora={hora} className={salto ? 'salta' : ''} />
      </button>
    </aside>
  )
}

// ── editor (página Conta) ──

function Escolhas({ grupo, opcoes, ativo, onEscolher }: { grupo: string; opcoes: Record<string, string>; ativo: string; onEscolher: (v: string) => void }) {
  return (
    <div className="acoes-linha" role="group" aria-label={grupo}>
      {Object.entries(opcoes).map(([v, nome]) => (
        <button type="button" key={v} className="separador" aria-pressed={ativo === v} onClick={() => onEscolher(v)}>{nome}</button>
      ))}
    </div>
  )
}

function Seccao({ titulo, aberta, children }: { titulo: string; aberta?: boolean; children: ReactNode }) {
  return <details open={aberta}><summary>{titulo}</summary>{children}</details>
}

// O que o botão Surpresa não mexe: nome, falas e preferências de comportamento.
const MANTER_NA_SURPRESA = ['name', 'nick', 'phrases', 'animate', 'glow', 'tips', 'bubble', 'onlyMine', 'speed', 'scene', 'tone', 'cardSize', 'companion', 'corner', 'chatter', 'outline'] as const

export function MascoteEditor({ storage }: { storage: KeyValue }) {
  const cfg = useConfig(storage)
  const escondido = useSyncExternalStore(subscreverEscondido, () => lerEscondido(storage))
  const [hoje] = useState(() => dataLocal(new Date()))
  const hora = useHora()
  const [ver, setVer] = useState<Expressao>('neutral')
  const [nome, setNome] = useState(cfg.name)
  const [apelido, setApelido] = useState(cfg.nick)
  const [frases, setFrases] = useState(cfg.phrases)

  const mudar = (patch: Partial<Config>) => guardarConfig(storage, normalizar({ ...cfg, ...patch }))
  const mudarCor = (k: CampoCor, v: string) => mudar({ colors: { ...cfg.colors, [k]: v } })

  function surpresa() {
    const novo: Record<string, unknown> = { ...aleatoria() }
    for (const k of MANTER_NA_SURPRESA) novo[k] = cfg[k]
    guardarConfig(storage, normalizar(novo))
  }

  const pecas = (ks: Peca[]) => ks.map((k) => (
    <div key={k} className="mascote-grupo"><span>{PECAS[k].label}</span>
      <Escolhas grupo={PECAS[k].label} opcoes={PECAS[k].opts} ativo={cfg[k]} onEscolher={(v) => mudar({ [k]: v })} />
    </div>
  ))
  const opcoes = (ks: Opcao[]) => ks.map((k) => (
    <label key={k} className="mascote-opcao"><input type="checkbox" checked={cfg[k]} onChange={(e) => mudar({ [k]: e.target.checked })} />{OPCOES[k]}</label>
  ))

  function repor() {
    if (!window.confirm('Repor o mascote original? Perdes as cores, peças e frases escolhidas.')) return
    reporConfig(storage)
    const novo = lerConfig(storage)
    setNome(novo.name)
    setApelido(novo.nick)
    setFrases(novo.phrases)
  }

  const exemplo = reagir({ humor: null, sono: null, copos: 8, metaCopos: 8, sequencia: 0, hora: 9 }, cfg.tone, cfg.nick).texto

  return (
    <section id="mascote-editor" className="cartao largo mascote-editor">
      <h3>Mascote</h3>
      <div className="mascote-editor-grelha">
        <div className="mascote-editor-pre">
          <Palco cfg={cfg} expressao={ver} hora={hora} />
          <Escolhas grupo="Ver expressão" opcoes={EXPRESSOES} ativo={ver} onEscolher={(v) => setVer(v as Expressao)} />
          {cfg.bubble ? <p className="mascote-balao">{exemplo}</p> : null}
        </div>
        <div className="mascote-editor-campos">
          <label className="mascote-nome">Nome do mascote
            <input value={nome} maxLength={20} autoComplete="off" onChange={(e) => { setNome(e.target.value); mudar({ name: e.target.value }) }} />
          </label>

          <Seccao titulo="🎨 Cores" aberta>
            <div className="mascote-temas">
              {Object.entries(TEMAS).map(([id, t]) => (
                <button type="button" key={id} className="mascote-tema" title={t.label} aria-label={`Tema ${t.label}`}
                  style={{ background: `linear-gradient(135deg, ${t.body} 55%, ${t.eyes} 55%)` }}
                  onClick={() => mudar({ colors: coresDoTema(id) })} />
              ))}
              <button type="button" className="secundario" onClick={surpresa}>🎲 Surpresa</button>
            </div>
            <div className="mascote-cores">
              {(Object.keys(CORES) as CampoCor[]).map((k) => (
                <label key={k}><input type="color" value={cfg.colors[k]} onChange={(e) => mudarCor(k, e.target.value)} />{CORES[k]}</label>
              ))}
            </div>
          </Seccao>

          <Seccao titulo="🐱 Cabeça e cara">{pecas(['head', 'ears', 'eyes', 'mouth', 'antenna', 'whiskers', 'pattern'])}</Seccao>
          <Seccao titulo="🤖 Corpo e proporções">{pecas(['headSize', 'bodySize', 'legs', 'tail', 'outline'])}</Seccao>
          <Seccao titulo="🎀 Acessórios">{pecas(['hat', 'face', 'neck', 'back', 'hand'])}</Seccao>
          <Seccao titulo="🏞 Cenário">{pecas(['scene'])}<p className="detalhe">«Muda com a hora»: jardim de dia, pôr do sol ao fim da tarde e céu estrelado à noite.</p></Seccao>

          <Seccao titulo="💬 Personalidade e falas">
            {pecas(['tone'])}
            <label className="mascote-nome">Como te trata (o teu nome ou alcunha)
              <input value={apelido} maxLength={20} autoComplete="off" placeholder="ex.: chefe, campeão" onChange={(e) => { setApelido(e.target.value); mudar({ nick: e.target.value }) }} />
            </label>
            <label className="mascote-frases">As tuas frases e dicas (uma por linha)
              <textarea rows={4} value={frases} maxLength={4000} placeholder={'Bebe água, campeão!\nLembra-te de ligar à mãe.'} onChange={(e) => { setFrases(e.target.value); mudar({ phrases: e.target.value }) }} />
            </label>
            {opcoes(['tips', 'bubble', 'onlyMine'])}
          </Seccao>

          <Seccao titulo="🧭 Onde aparece">
            {pecas(['companion', 'corner', 'chatter', 'cardSize'])}
            {escondido === hoje ? (
              <p className="detalhe">Escondeste o gato por hoje; amanhã volta sozinho. <button type="button" className="ligacao" onClick={() => esconderNoDia(storage, '')}>Mostrar já</button></p>
            ) : null}
            <p className="detalhe">O gato fica num canto de todas as páginas e diz coisas sobre a página onde estás; no Dia comenta o teu humor, sono e água. Clica nele para uma dica; o botão direito abre esta personalização.</p>
          </Seccao>

          <Seccao titulo="⚙️ Animações">{pecas(['speed'])}{opcoes(['animate', 'glow'])}</Seccao>

          <div className="acoes"><button type="button" className="secundario" onClick={repor}>↺ Repor tudo</button></div>
          <p className="detalhe">Tudo fica guardado logo, neste computador.</p>
        </div>
      </div>
    </section>
  )
}
