import { useEffect, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from 'react'
import type { DayStore, KeyValue } from '../dados/dayStore'
import { lerHumor } from '../dados/humor'
import { horasDeSono } from '../dados/pesoSono'
import { resumirDia, somarDias } from '../dados/resumoDia'
import { desenhar, rgb, temCenario } from './desenho'
import {
  CORES, EXPRESSOES, INTERVALO_FALA, OPCOES, PECAS, TEMAS, aleatoria, coresDoTema, falasDaPagina, guardarConfig, lerConfig,
  listaDeDicas, normalizar, proximaDica, reagir, reporConfig, sequencia, subscrever,
  type CampoCor, type Config, type Estado, type Expressao, type Opcao, type Peca,
} from './mascote'

function useConfig(storage: KeyValue): Config {
  return useSyncExternalStore(subscrever, () => lerConfig(storage))
}

// hora atual, atualizada de minuto a minuto (para o cenário que muda com a hora)
function useHora(): number {
  const [hora, setHora] = useState(() => new Date().getHours())
  useEffect(() => {
    const t = setInterval(() => setHora(new Date().getHours()), 60_000)
    return () => clearInterval(t)
  }, [])
  return hora
}

function Palco({ cfg, expressao, hora, className = '' }: { cfg: Config; expressao: Expressao; hora: number; className?: string }) {
  const estilo = { '--mascote-brilho': rgb(cfg.colors.eyes).join(',') } as CSSProperties
  const cenario = temCenario(cfg)
  const classes = ['mascote-palco', cenario ? 'com-cenario' : cfg.glow ? '' : 'sem-brilho', className].filter(Boolean).join(' ')
  // o SVG é gerado só a partir de valores validados (cores #rrggbb e opções fixas)
  return <div className={classes} style={estilo} dangerouslySetInnerHTML={{ __html: desenhar(cfg, expressao, { hora }) }} />
}

const TAMANHO_CARTAO: Record<string, number> = { small: 72, normal: 96, big: 132 }

export function MascoteCard({ storage, estado, onPersonalizar }: { storage: KeyValue; estado: Estado; onPersonalizar?: () => void }) {
  const cfg = useConfig(storage)
  const hora = useHora()
  const reacao = reagir(estado, cfg.tone, cfg.nick)
  const dicas = listaDeDicas(cfg)
  const [dica, setDica] = useState<number | null>(null)
  const [salto, setSalto] = useState(0)

  useEffect(() => {
    const ms = Number(cfg.autoTip) * 60_000
    if (!ms || !cfg.tips) return
    const t = setInterval(() => setDica((d) => proximaDica(d ?? -1, dicas.length)), ms)
    return () => clearInterval(t)
  }, [cfg.autoTip, cfg.tips, dicas.length])

  function clicar() {
    if (cfg.tips) setDica((d) => proximaDica(d ?? -1, dicas.length))
    setSalto((n) => n + 1)
  }

  const lado = TAMANHO_CARTAO[cfg.cardSize] ?? 96
  return (
    <section className="cartao mascote-cartao" aria-label={`Mascote ${cfg.name}`}>
      <button type="button" className="mascote-botao" style={{ width: lado, height: lado }} title="Clica para uma dica" aria-label="Pedir uma dica ao mascote" onClick={clicar}>
        <Palco key={salto} cfg={cfg} expressao={reacao.expressao} hora={hora} className={salto ? 'salta' : ''} />
      </button>
      <div className="mascote-lado">
        <div className="mascote-topo">
          <strong>{cfg.name}</strong>
          <small>{EXPRESSOES[reacao.expressao]}</small>
          {onPersonalizar ? <button type="button" className="ligacao mascote-personalizar" onClick={onPersonalizar}>Personalizar</button> : null}
        </div>
        {cfg.bubble ? <p className="mascote-balao" role="status">{dica === null || !dicas[dica] ? reacao.texto : `💡 ${dicas[dica]}`}</p> : null}
      </div>
    </section>
  )
}

function estadoDeHoje(store: DayStore, hoje: string, hora: number): Estado {
  const dados = store.getDay(hoje)
  const dia = resumirDia(dados)
  return {
    humor: lerHumor(dados), sono: horasDeSono(dados.bedtime, dados.waketime), copos: dia.copos, metaCopos: dia.metaCopos,
    sequencia: sequencia((d) => store.getDay(d), hoje, somarDias), hora,
  }
}

// O gato num canto do ecrã, em todas as páginas, com falas próprias de cada página.
export function MascoteCompanheiro({ storage, store, hoje, pagina, onPersonalizar }: {
  storage: KeyValue; store: DayStore; hoje: string; pagina: string; onPersonalizar: () => void
}) {
  const cfg = useConfig(storage)
  useSyncExternalStore(store.subscribe, store.version)
  const hora = useHora()
  const [fala, setFala] = useState({ pagina, n: 0, visivel: true })
  const [salto, setSalto] = useState(0)

  // ao mudar de página, o gato diz logo uma fala dessa página
  if (fala.pagina !== pagina) setFala({ pagina, n: 0, visivel: true })

  const falas = falasDaPagina(pagina, cfg)
  const reacao = reagir(estadoDeHoje(store, hoje, hora), cfg.tone, cfg.nick)
  const texto = pagina === 'dia' && fala.n === 0 ? reacao.texto : falas[fala.n % falas.length]

  useEffect(() => {
    const ms = INTERVALO_FALA[cfg.chatter] ?? 0
    if (!ms) return
    const t = setInterval(() => setFala((f) => ({ ...f, n: f.n + 1, visivel: true })), ms)
    return () => clearInterval(t)
  }, [cfg.chatter])

  useEffect(() => {
    if (!fala.visivel) return
    const t = setTimeout(() => setFala((f) => ({ ...f, visivel: false })), 9_000)
    return () => clearTimeout(t)
  }, [fala.visivel, fala.n, fala.pagina])

  if (cfg.companion === 'off' || (cfg.companion === 'notDia' && pagina === 'dia')) return null

  return (
    <aside className={`mascote-companheiro ${cfg.corner === 'left' ? 'esquerda' : 'direita'}`} aria-label={`Mascote ${cfg.name}`}>
      {cfg.bubble && fala.visivel ? (
        <div className="mascote-companheiro-balao" role="status">
          <span>{texto}</span>
          <button type="button" className="mascote-fechar" aria-label="Fechar balão" onClick={() => setFala((f) => ({ ...f, visivel: false }))}>×</button>
        </div>
      ) : null}
      <button type="button" className="mascote-companheiro-gato" title={`${cfg.name}: clica para falar comigo. Botão direito para personalizar.`}
        aria-label={`Falar com ${cfg.name}`}
        onClick={() => { setFala((f) => ({ ...f, n: f.n + 1, visivel: true })); setSalto((n) => n + 1) }}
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
const MANTER_NA_SURPRESA = ['name', 'nick', 'phrases', 'animate', 'glow', 'tips', 'bubble', 'onlyMine', 'speed', 'scene', 'tone', 'autoTip', 'cardSize', 'companion', 'corner', 'chatter', 'outline'] as const

export function MascoteEditor({ storage }: { storage: KeyValue }) {
  const cfg = useConfig(storage)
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
    <section className="cartao largo mascote-editor">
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
            {pecas(['autoTip'])}
            {opcoes(['tips', 'bubble', 'onlyMine'])}
          </Seccao>

          <Seccao titulo="🧭 Acompanhar-me na app">
            {pecas(['companion', 'corner', 'chatter', 'cardSize'])}
            <p className="detalhe">O gato fica num canto e diz coisas sobre a página onde estás. Clica nele para falar; o botão direito abre esta personalização.</p>
          </Seccao>

          <Seccao titulo="⚙️ Animações">{pecas(['speed'])}{opcoes(['animate', 'glow'])}</Seccao>

          <div className="acoes"><button type="button" className="secundario" onClick={repor}>↺ Repor tudo</button></div>
          <p className="detalhe">Tudo fica guardado logo, neste computador.</p>
        </div>
      </div>
    </section>
  )
}
