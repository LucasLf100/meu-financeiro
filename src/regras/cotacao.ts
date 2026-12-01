// Cotação do dólar atualizada sozinha, uma vez por dia, quando há internet.
// Só pergunta "quanto está o dólar" a um serviço público de câmbio: nenhum dado do app sai do celular.
import { lerConfig, salvarConfig } from '../db'
import { hoje } from '../datas'

const ENDERECO = 'https://economia.awesomeapi.com.br/json/last/USD-BRL'

export interface InfoCotacao {
  /** Quando foi buscada pela última vez (ISO), ou vazio se nunca. */
  atualizadaEm?: string
  /** Atualizar sozinho todo dia (padrão: sim). */
  automatica: boolean
}

export async function lerInfoCotacao(): Promise<InfoCotacao> {
  const [atualizadaEm, automatica] = await Promise.all([
    lerConfig<string | undefined>('cotacaoAtualizadaEm', undefined),
    lerConfig<boolean>('cotacaoAutomatica', true),
  ])
  return { atualizadaEm, automatica }
}

/** Busca a cotação atual. Devolve o valor em centavos de real por US$ 1, ou null se não conseguiu. */
async function buscarCotacao(): Promise<number | null> {
  const controle = new AbortController()
  const tempo = setTimeout(() => controle.abort(), 8000)
  try {
    const resposta = await fetch(ENDERECO, { signal: controle.signal, cache: 'no-store' })
    if (!resposta.ok) return null
    const dados = (await resposta.json()) as { USDBRL?: { bid?: string } }
    const valor = Number(dados.USDBRL?.bid)
    // Proteção contra resposta estranha: dólar entre R$ 1 e R$ 50.
    if (!Number.isFinite(valor) || valor < 1 || valor > 50) return null
    return Math.round(valor * 100)
  } catch {
    return null
  } finally {
    clearTimeout(tempo)
  }
}

/**
 * Atualiza a cotação salva. Sem "agora", só busca se a automática estiver ligada
 * e ainda não tiver buscado hoje. Devolve o novo valor ou null.
 */
export async function atualizarCotacao(agora = false): Promise<number | null> {
  if (!agora) {
    const info = await lerInfoCotacao()
    if (!info.automatica) return null
    if (info.atualizadaEm && info.atualizadaEm.slice(0, 10) === hoje()) return null
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return null
  }
  const valor = await buscarCotacao()
  if (valor === null) return null
  await salvarConfig('cotacaoDolar', valor)
  await salvarConfig('cotacaoAtualizadaEm', new Date().toISOString())
  return valor
}
