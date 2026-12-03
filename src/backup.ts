import { db, TABELAS, salvarConfig, lerConfig } from './db'

const ASSINATURA = 'meu-financeiro'
const VERSAO = 1

export interface ArquivoBackup {
  app: string
  versao: number
  exportadoEm: string
  dados: Record<string, unknown[]>
}

/* ---------- Mudanças desde o último backup ---------- */

const CHAVE_MUDANCA = 'mf-ultima-mudanca'
const CHAVE_LEMBRETE = 'mf-lembrete-backup'

/** Marca que algum dado mudou (para o lembrete de backup). Chamado pelos ganchos do banco. */
export function marcarMudanca() {
  try {
    localStorage.setItem(CHAVE_MUDANCA, new Date().toISOString())
  } catch {
    /* sem localStorage: o lembrete só não aparece */
  }
}

/** Liga os ganchos: qualquer gravação nas tabelas de dados (não nas configurações) conta como mudança. */
export function vigiarMudancas() {
  for (const nome of TABELAS) {
    if (nome === 'config') continue
    const tabela = db.table(nome)
    tabela.hook('creating', marcarMudanca)
    tabela.hook('updating', marcarMudanca)
    tabela.hook('deleting', marcarMudanca)
  }
}

async function montarBackup() {
  const dados: Record<string, unknown[]> = {}
  for (const nome of TABELAS) dados[nome] = await db.table(nome).toArray()
  const agora = new Date()
  const arquivo: ArquivoBackup = { app: ASSINATURA, versao: VERSAO, exportadoEm: agora.toISOString(), dados }
  const nome = `meu-financeiro-backup-${agora.toISOString().slice(0, 10)}.json`
  return { agora, nome, conteudo: JSON.stringify(arquivo, null, 2) }
}

/** Salva o arquivo no celular (pasta Downloads). */
export async function exportarBackup(): Promise<void> {
  const { agora, nome, conteudo } = await montarBackup()
  const blob = new Blob([conteudo], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = nome
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
  await salvarConfig('ultimoBackup', agora.toISOString())
}

/** O celular sabe compartilhar arquivos (Drive, WhatsApp, e-mail…)? */
export function podeCompartilharArquivo(): boolean {
  try {
    const teste = new File(['{}'], 'teste.json', { type: 'application/json' })
    return typeof navigator.share === 'function' && !!navigator.canShare?.({ files: [teste] })
  } catch {
    return false
  }
}

/**
 * Abre o menu de compartilhar do celular com o arquivo de backup.
 * Devolve 'ok', 'cancelado' (a pessoa fechou o menu) ou 'sem-suporte' (aí salva no celular).
 */
export async function compartilharBackup(): Promise<'ok' | 'cancelado' | 'sem-suporte'> {
  if (!podeCompartilharArquivo()) {
    await exportarBackup()
    return 'sem-suporte'
  }
  const { agora, nome, conteudo } = await montarBackup()
  const arquivo = new File([conteudo], nome, { type: 'application/json' })
  try {
    await navigator.share({ files: [arquivo], title: 'Backup do Meu Financeiro' })
  } catch (erro) {
    if ((erro as Error).name === 'AbortError') return 'cancelado'
    throw erro
  }
  await salvarConfig('ultimoBackup', agora.toISOString())
  return 'ok'
}

/** Lê e valida o arquivo, sem gravar nada ainda. */
export async function lerBackup(arquivo: File): Promise<ArquivoBackup> {
  let conteudo: ArquivoBackup
  try {
    conteudo = JSON.parse(await arquivo.text())
  } catch {
    throw new Error('Esse arquivo não é um backup válido.')
  }
  if (conteudo?.app !== ASSINATURA || typeof conteudo.dados !== 'object' || conteudo.dados === null) {
    throw new Error('Esse arquivo não é um backup do Meu Financeiro.')
  }
  if (conteudo.versao > VERSAO) {
    throw new Error('Esse backup é de uma versão mais nova do app. Atualize o app antes.')
  }
  return conteudo
}

export function contarRegistros(backup: ArquivoBackup): number {
  return Object.entries(backup.dados)
    .filter(([nome]) => nome !== 'config')
    .reduce((total, [, linhas]) => total + (Array.isArray(linhas) ? linhas.length : 0), 0)
}

/** Substitui todos os dados do app pelos do backup. */
export async function restaurarBackup(backup: ArquivoBackup): Promise<void> {
  const tabelas = TABELAS.map((n) => db.table(n))
  await db.transaction('rw', tabelas, async () => {
    for (const nome of TABELAS) {
      const tabela = db.table(nome)
      await tabela.clear()
      const linhas = backup.dados[nome]
      if (Array.isArray(linhas) && linhas.length) await tabela.bulkAdd(linhas)
    }
  })
  await salvarConfig('ultimoBackup', backup.exportadoEm)
  // Os dados agora são iguais ao backup: nada pendente.
  try {
    localStorage.removeItem(CHAVE_MUDANCA)
  } catch {
    /* ignora */
  }
}

/** Quantos lançamentos o app tem (sem contar categorias e configurações). */
export async function totalDeDados(): Promise<number> {
  const contagens = await Promise.all(
    TABELAS.filter((n) => n !== 'config' && n !== 'categorias').map((n) => db.table(n).count()),
  )
  return contagens.reduce((s, n) => s + n, 0)
}

export type SituacaoBackup = 'vazio' | 'lembrar' | 'ok'

/**
 * vazio: o app não tem nada (instalação nova ou dados apagados pelo navegador) → oferecer restaurar.
 * lembrar: mudou algo desde o último backup e o lembrete ainda não foi dispensado hoje.
 */
export async function situacaoBackup(): Promise<SituacaoBackup> {
  if ((await totalDeDados()) === 0) return 'vazio'
  const ultimo = await lerConfig<string | null>('ultimoBackup', null)
  let mudanca: string | null = null
  let dispensadoEm: string | null = null
  try {
    mudanca = localStorage.getItem(CHAVE_MUDANCA)
    dispensadoEm = localStorage.getItem(CHAVE_LEMBRETE)
  } catch {
    return 'ok'
  }
  const hoje = new Date().toISOString().slice(0, 10)
  if (dispensadoEm === hoje) return 'ok'
  // Nunca fez backup: lembra (já tem dados). Fez: só lembra se mudou algo depois.
  if (!ultimo) return 'lembrar'
  return mudanca && mudanca > ultimo ? 'lembrar' : 'ok'
}

/** "Agora não": o lembrete volta amanhã (se ainda houver mudança sem backup). */
export function dispensarLembreteHoje() {
  try {
    localStorage.setItem(CHAVE_LEMBRETE, new Date().toISOString().slice(0, 10))
  } catch {
    /* ignora */
  }
}

/** Pede ao navegador para não apagar os dados quando faltar espaço. */
export async function pedirArmazenamentoPersistente(): Promise<boolean> {
  if (!navigator.storage?.persist) return false
  if (await navigator.storage.persisted()) return true
  return navigator.storage.persist()
}
