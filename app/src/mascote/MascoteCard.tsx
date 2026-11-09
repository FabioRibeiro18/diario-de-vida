import { useState, useSyncExternalStore, type CSSProperties } from 'react'
import type { KeyValue } from '../dados/dayStore'
import { rgb, desenhar } from './desenho'
import {
  CORES, DICAS, EXPRESSOES, OPCOES, PECAS, TEMAS, aleatoria, coresDoTema, guardarConfig, lerConfig, normalizar,
  proximaDica, reagir, reporConfig, subscrever, type CampoCor, type Config, type Estado, type Expressao, type Opcao, type Peca,
} from './mascote'

function useConfig(storage: KeyValue): Config {
  return useSyncExternalStore(subscrever, () => lerConfig(storage))
}

function Palco({ cfg, expressao, className = '' }: { cfg: Config; expressao: Expressao; className?: string }) {
  const estilo = { '--mascote-brilho': rgb(cfg.colors.eyes).join(',') } as CSSProperties
  return (
    // o SVG é gerado só a partir de valores validados (cores #rrggbb e opções fixas)
    <div className={`mascote-palco${cfg.glow ? '' : ' sem-brilho'} ${className}`} style={estilo} dangerouslySetInnerHTML={{ __html: desenhar(cfg, expressao) }} />
  )
}

export function MascoteCard({ storage, estado, onPersonalizar }: { storage: KeyValue; estado: Estado; onPersonalizar?: () => void }) {
  const cfg = useConfig(storage)
  const reacao = reagir(estado)
  const [dica, setDica] = useState<number | null>(null)
  const [salto, setSalto] = useState(0)

  function clicar() {
    if (cfg.tips) setDica((d) => proximaDica(d ?? -1))
    setSalto((n) => n + 1)
  }

  return (
    <section className="cartao mascote-cartao" aria-label={`Mascote ${cfg.name}`}>
      <button type="button" className="mascote-botao" title="Clica para uma dica" aria-label="Pedir uma dica ao mascote" onClick={clicar}>
        <Palco key={salto} cfg={cfg} expressao={reacao.expressao} className={salto ? 'salta' : ''} />
      </button>
      <div className="mascote-lado">
        <div className="mascote-topo">
          <strong>{cfg.name}</strong>
          <small>{EXPRESSOES[reacao.expressao]}</small>
          {onPersonalizar ? <button type="button" className="ligacao mascote-personalizar" onClick={onPersonalizar}>Personalizar</button> : null}
        </div>
        <p className="mascote-balao" role="status">{dica === null ? reacao.texto : `💡 ${DICAS[dica]}`}</p>
      </div>
    </section>
  )
}

function Escolhas({ grupo, opcoes, ativo, onEscolher }: { grupo: string; opcoes: Record<string, string>; ativo: string; onEscolher: (v: string) => void }) {
  return (
    <div className="acoes-linha" role="group" aria-label={grupo}>
      {Object.entries(opcoes).map(([v, nome]) => (
        <button type="button" key={v} className="separador" aria-pressed={ativo === v} onClick={() => onEscolher(v)}>{nome}</button>
      ))}
    </div>
  )
}

const CORPO: Peca[] = ['head', 'ears', 'eyes', 'mouth', 'tail', 'antenna', 'pattern']
const ACESSORIOS: Peca[] = ['hat', 'face', 'neck']

export function MascoteEditor({ storage }: { storage: KeyValue }) {
  const cfg = useConfig(storage)
  const [ver, setVer] = useState<Expressao>('neutral')
  const [nome, setNome] = useState(cfg.name)

  const mudar = (patch: Partial<Config>) => guardarConfig(storage, normalizar({ ...cfg, ...patch }))
  const mudarCor = (k: CampoCor, v: string) => mudar({ colors: { ...cfg.colors, [k]: v } })

  function repor() {
    if (!window.confirm('Repor o mascote original? Perdes as cores e peças escolhidas.')) return
    reporConfig(storage)
    setNome(lerConfig(storage).name)
  }

  return (
    <section className="cartao largo mascote-editor">
      <h3>Mascote</h3>
      <div className="mascote-editor-grelha">
        <div className="mascote-editor-pre">
          <Palco cfg={cfg} expressao={ver} />
          <Escolhas grupo="Ver expressão" opcoes={EXPRESSOES} ativo={ver} onEscolher={(v) => setVer(v as Expressao)} />
        </div>
        <div className="mascote-editor-campos">
          <label className="mascote-nome">Nome
            <input value={nome} maxLength={20} autoComplete="off" onChange={(e) => { setNome(e.target.value); mudar({ name: e.target.value }) }} />
          </label>

          <details open>
            <summary>🎨 Cores</summary>
            <div className="mascote-temas">
              {Object.entries(TEMAS).map(([id, t]) => (
                <button type="button" key={id} className="mascote-tema" title={t.label} aria-label={`Tema ${t.label}`}
                  style={{ background: `linear-gradient(135deg, ${t.body} 55%, ${t.eyes} 55%)` }}
                  onClick={() => mudar({ colors: coresDoTema(id) })} />
              ))}
              <button type="button" className="secundario" onClick={() => mudar({ ...aleatoria(), name: cfg.name, animate: cfg.animate, glow: cfg.glow, tips: cfg.tips, speed: cfg.speed })}>🎲 Surpresa</button>
            </div>
            <div className="mascote-cores">
              {(Object.keys(CORES) as CampoCor[]).map((k) => (
                <label key={k}><input type="color" value={cfg.colors[k]} onChange={(e) => mudarCor(k, e.target.value)} />{CORES[k]}</label>
              ))}
            </div>
          </details>

          <details>
            <summary>🐱 Corpo e cara</summary>
            {CORPO.map((k) => (
              <div key={k} className="mascote-grupo"><span>{PECAS[k].label}</span>
                <Escolhas grupo={PECAS[k].label} opcoes={PECAS[k].opts} ativo={cfg[k]} onEscolher={(v) => mudar({ [k]: v })} />
              </div>
            ))}
          </details>

          <details>
            <summary>🎀 Acessórios</summary>
            {ACESSORIOS.map((k) => (
              <div key={k} className="mascote-grupo"><span>{PECAS[k].label}</span>
                <Escolhas grupo={PECAS[k].label} opcoes={PECAS[k].opts} ativo={cfg[k]} onEscolher={(v) => mudar({ [k]: v })} />
              </div>
            ))}
          </details>

          <details>
            <summary>⚙️ Comportamento</summary>
            <div className="mascote-grupo"><span>{PECAS.speed.label}</span>
              <Escolhas grupo={PECAS.speed.label} opcoes={PECAS.speed.opts} ativo={cfg.speed} onEscolher={(v) => mudar({ speed: v })} />
            </div>
            {(Object.keys(OPCOES) as Opcao[]).map((k) => (
              <label key={k} className="mascote-opcao"><input type="checkbox" checked={cfg[k]} onChange={(e) => mudar({ [k]: e.target.checked })} />{OPCOES[k]}</label>
            ))}
          </details>

          <div className="acoes"><button type="button" className="secundario" onClick={repor}>↺ Repor tudo</button></div>
          <p className="detalhe">Tudo fica guardado logo, neste computador. O gato aparece na página Dia e reage ao teu humor, sono, água e sequência.</p>
        </div>
      </div>
    </section>
  )
}
