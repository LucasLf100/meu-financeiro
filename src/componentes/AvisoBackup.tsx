import { useRef, useState, type ChangeEvent } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { compartilharBackup, dispensarLembreteHoje, exportarBackup, lerBackup, podeCompartilharArquivo, restaurarBackup, situacaoBackup } from '../backup'

/**
 * No Início:
 * - app vazio → "Já usava o app? Restaurar backup" (dados apagados pelo navegador ou celular novo);
 * - mudou algo desde o último backup → lembrete uma vez por dia, com salvar ou enviar.
 */
export function AvisoBackup({ aoAbrirAjustes }: { aoAbrirAjustes: () => void }) {
  const [versao, setVersao] = useState(0)
  const situacao = useLiveQuery(situacaoBackup, [versao], 'ok')
  const [mensagem, setMensagem] = useState<{ tipo: 'ok' | 'erro'; texto: string } | null>(null)
  const entrada = useRef<HTMLInputElement>(null)
  const recarregar = () => setVersao((v) => v + 1)

  async function restaurar(evento: ChangeEvent<HTMLInputElement>) {
    const arquivo = evento.target.files?.[0]
    evento.target.value = ''
    if (!arquivo) return
    try {
      // O app está vazio: não há nada para perder, então restaura direto.
      await restaurarBackup(await lerBackup(arquivo))
      setMensagem({ tipo: 'ok', texto: 'Backup restaurado. Seus dados voltaram.' })
    } catch (erro) {
      setMensagem({ tipo: 'erro', texto: (erro as Error).message || 'Não foi possível restaurar.' })
    }
    recarregar()
  }

  async function salvar() {
    try {
      await exportarBackup()
      setMensagem({ tipo: 'ok', texto: 'Backup salvo na pasta Downloads do celular.' })
    } catch {
      setMensagem({ tipo: 'erro', texto: 'Não foi possível salvar o backup.' })
    }
    recarregar()
  }

  async function enviar() {
    try {
      const r = await compartilharBackup()
      if (r === 'ok') setMensagem({ tipo: 'ok', texto: 'Backup enviado.' })
      if (r === 'sem-suporte') setMensagem({ tipo: 'ok', texto: 'Backup salvo na pasta Downloads do celular.' })
    } catch {
      setMensagem({ tipo: 'erro', texto: 'Não foi possível enviar o backup.' })
    }
    recarregar()
  }

  if (mensagem) {
    return (
      <button className={`aviso ${mensagem.tipo === 'ok' ? 'aviso-ok' : 'aviso-erro'}`} onClick={() => setMensagem(null)}>
        {mensagem.texto}
      </button>
    )
  }

  if (situacao === 'vazio') {
    return (
      <section className="aviso aviso-alerta aviso-backup">
        <strong>Já usava o app?</strong>
        <span>Se seus dados sumiram (o navegador foi limpo ou você trocou de celular), restaure o último backup.</span>
        <div className="linha-campos">
          <button className="botao botao-principal" onClick={() => entrada.current?.click()}>Restaurar backup</button>
        </div>
        <input ref={entrada} type="file" accept="application/json,.json" hidden onChange={restaurar} />
      </section>
    )
  }

  if (situacao === 'lembrar') {
    return (
      <section className="aviso aviso-alerta aviso-backup">
        <strong>Fazer o backup de hoje?</strong>
        <span>Você mudou dados desde o último backup. Seus dados ficam só neste celular: se o navegador for limpo, eles se perdem.</span>
        <div className="linha-campos">
          <button className="botao botao-principal" onClick={salvar}>Salvar no celular</button>
          {podeCompartilharArquivo() && <button className="botao" onClick={enviar}>Enviar (Drive…)</button>}
        </div>
        <button className="botao-link" onClick={() => { dispensarLembreteHoje(); recarregar() }}>Agora não</button>
        <button className="botao-link texto-suave" onClick={aoAbrirAjustes}>Mais opções de backup</button>
      </section>
    )
  }

  return null
}
