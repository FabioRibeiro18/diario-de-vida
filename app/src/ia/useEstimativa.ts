import { useEffect, useRef, useState } from 'react'
import type { Estimativa } from './ia'

export type EstadoEstimativa = { kcal: number | null; estado: string }

// Pede à IA as calorias de um prato assim que aparece. A função chega nova a cada
// render da App; só o texto deve voltar a pedir (e a cache em calcularCalorias evita repetir).
export function useEstimativa(texto: string, calcularKcal?: (nome: string) => Promise<Estimativa>): EstadoEstimativa {
  const [r, setR] = useState<EstadoEstimativa>({ kcal: null, estado: calcularKcal && texto.trim() ? 'a calcular…' : '' })
  const calcular = useRef(calcularKcal)
  useEffect(() => {
    calcular.current = calcularKcal
  })

  useEffect(() => {
    if (!calcular.current || !texto.trim()) {
      setR({ kcal: null, estado: '' })
      return
    }
    const pedido = { ativo: true }
    setR({ kcal: null, estado: 'a calcular…' })
    calcular.current(texto)
      .then((e) => { if (pedido.ativo) setR({ kcal: e.kcal, estado: '' }) })
      .catch((e) => { if (pedido.ativo) setR({ kcal: null, estado: e instanceof Error && e.message ? e.message : 'sem estimativa' }) })
    return () => { pedido.ativo = false }
  }, [texto])

  return r
}
