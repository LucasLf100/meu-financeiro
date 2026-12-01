// Gastos fixos da empresa (contador, aluguel, internet, impostos mensais…).
// Por baixo é uma "plataforma" marcada como fixo, com uma cobrança mensal ou anual:
// assim aparece sozinho em Saídas no mês em que vence, no Início e no custo mensal.
import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, lerConfig, type Cobranca, type Plataforma } from '../../db'
import { formatarReais, lerValor } from '../../dinheiro'
import { diaDoMes, formatarDiaCurto, hoje, mesAtual, somarMeses } from '../../datas'
import { SeletorCategoria } from '../../componentes/SeletorCategoria'
import { Campo, Folha, Opcoes, mascararValor, valorParaTexto } from '../../componentes/ui'

type Fixo = { plataforma: Plataforma & { id: number }; cobranca?: Cobranca & { id: number } }

export function useGastosFixos() {
  return useLiveQuery(async () => {
    const plataformas = (await db.plataformas.toArray()).filter((p) => p.fixo && p.status !== 'cancelada')
    const cobrancas = await db.cobrancas.where('plataformaId').anyOf(plataformas.map((p) => p.id!)).toArray()
    return plataformas
      .map((p) => ({ plataforma: p as Fixo['plataforma'], cobranca: cobrancas.find((c) => c.plataformaId === p.id) as Fixo['cobranca'] }))
      .sort((a, b) => (b.cobranca?.valor ?? 0) - (a.cobranca?.valor ?? 0))
  }, [], [] as Fixo[])
}

/** Bloco "Gastos fixos" da tela Saídas. */
export function ListaGastosFixos() {
  const fixos = useGastosFixos()
  const [aberto, setAberto] = useState<Fixo | 'novo' | null>(null)
  const totalMes = fixos.reduce((s, f) => s + (f.cobranca ? (f.cobranca.tipo === 'anual' ? Math.round(f.cobranca.valor / 12) : f.cobranca.valor) : 0), 0)
  return (
    <section className="bloco">
      <div className="linha-resumo">
        <h2>Gastos fixos</h2>
        <button className="botao-link" onClick={() => setAberto('novo')}>+ Gasto fixo</button>
      </div>
      {fixos.length === 0 ? (
        <p className="texto-suave">Contador, aluguel, internet, impostos… O que a empresa paga todo mês ou todo ano. Aparece sozinho em “A pagar” no mês em que vence.</p>
      ) : (
        <>
          <div className="lista">
            {fixos.map((f) => (
              <button key={f.plataforma.id} className="item" onClick={() => setAberto(f)}>
                <span className="item-icone" style={{ background: 'var(--destaque-suave)' }}>📌</span>
                <span className="item-texto">
                  <strong>{f.plataforma.nome}</strong>
                  <small>
                    {f.cobranca?.tipo === 'anual' ? 'todo ano' : 'todo mês'}
                    {f.cobranca?.proximaRenovacao ? ` · próximo ${formatarDiaCurto(f.cobranca.proximaRenovacao)}` : ''}
                    {f.cobranca?.pagoPorMim ? ' · eu pago' : ''}
                  </small>
                </span>
                <strong className="item-valor">{formatarReais(f.cobranca?.valor ?? 0)}</strong>
              </button>
            ))}
          </div>
          <small className="texto-suave">Total por mês: {formatarReais(totalMes)}</small>
        </>
      )}
      {aberto && <FormGastoFixo fixo={aberto === 'novo' ? undefined : aberto} aoFechar={() => setAberto(null)} />}
    </section>
  )
}

/** Próximo vencimento a partir do dia escolhido: este mês se ainda não passou, senão o próximo. */
function proximoVencimento(dia: number) {
  const neste = diaDoMes(mesAtual(), dia)
  return neste >= hoje() ? neste : diaDoMes(somarMeses(mesAtual(), 1), dia)
}

export function FormGastoFixo({ fixo, aoFechar }: { fixo?: Fixo; aoFechar: () => void }) {
  const produtos = useLiveQuery(() => db.produtos.toArray(), [], [])
  const padraoEuPago = useLiveQuery(() => lerConfig<boolean>('pagoPorMimPadrao', true), [], true)
  const c = fixo?.cobranca
  const [nome, setNome] = useState(fixo?.plataforma.nome ?? '')
  const [textoValor, setTextoValor] = useState(valorParaTexto(c?.valor))
  const [frequencia, setFrequencia] = useState<'mensal' | 'anual'>(c?.tipo === 'anual' ? 'anual' : 'mensal')
  const [dia, setDia] = useState(c?.proximaRenovacao ? String(Number(c.proximaRenovacao.slice(8, 10))) : '10')
  const [dataAnual, setDataAnual] = useState(c?.proximaRenovacao ?? '')
  const [produtoId, setProdutoId] = useState<number | undefined>(fixo?.plataforma.produtoId)
  const [categoriaId, setCategoriaId] = useState<number | undefined>(fixo?.plataforma.categoriaId)
  const [euPago, setEuPago] = useState<boolean | undefined>(c?.pagoPorMim)
  const [excluindo, setExcluindo] = useState(false)
  const [erro, setErro] = useState('')

  async function salvar() {
    const valor = lerValor(textoValor)
    if (!nome.trim()) return setErro('Dê um nome. Ex.: Contador')
    if (!valor || valor <= 0) return setErro('Informe o valor.')
    let proxima: string
    if (frequencia === 'mensal') {
      const d = Number(dia)
      if (!d || d < 1 || d > 31) return setErro('Dia entre 1 e 31.')
      // Mantém o mês já agendado ao editar; só muda o dia.
      proxima = c?.proximaRenovacao && c.tipo === 'mensal' ? diaDoMes(c.proximaRenovacao.slice(0, 7), d) : proximoVencimento(d)
    } else {
      if (!dataAnual) return setErro('Escolha a data do próximo vencimento.')
      proxima = dataAnual
    }
    await db.transaction('rw', db.plataformas, db.cobrancas, async () => {
      const plataformaId = (await db.plataformas.put({
        ...(fixo?.plataforma ?? { descricao: '', status: 'ativa' as const }),
        nome: nome.trim(),
        descricao: frequencia === 'anual' ? 'Gasto fixo anual' : 'Gasto fixo mensal',
        produtoId: produtoId || undefined,
        categoriaId,
        fixo: 1,
      })) as number
      await db.cobrancas.put({
        ...(c ?? {}),
        plataformaId,
        tipo: frequencia,
        moeda: 'BRL',
        valor,
        proximaRenovacao: proxima,
        renovacaoAutomatica: true,
        pagoPorMim: euPago ?? padraoEuPago,
      })
    })
    aoFechar()
  }

  async function excluir() {
    if (!fixo) return
    // Encerrar: some de "A pagar", mas os pagamentos já feitos continuam no histórico.
    await db.plataformas.update(fixo.plataforma.id, { status: 'cancelada' })
    aoFechar()
  }

  return (
    <Folha titulo={fixo ? 'Editar gasto fixo' : 'Novo gasto fixo da empresa'} aoFechar={aoFechar}>
      <Campo rotulo="Nome">
        <input value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Ex.: Contador, aluguel, internet" maxLength={40} autoFocus={!fixo} />
      </Campo>
      <div className="campo-valor">
        <span>R$</span>
        <input inputMode="numeric" placeholder="0,00" value={textoValor} onChange={(e) => setTextoValor(mascararValor(e.target.value))} aria-label="Valor" />
      </div>
      <Campo rotulo="Repete">
        <Opcoes rotulo="Repete" opcoes={[{ valor: 'mensal' as const, rotulo: 'Todo mês' }, { valor: 'anual' as const, rotulo: 'Todo ano' }]} valor={frequencia} aoMudar={setFrequencia} />
      </Campo>
      {frequencia === 'mensal' ? (
        <Campo rotulo="Dia do vencimento">
          <input inputMode="numeric" value={dia} onChange={(e) => setDia(e.target.value.replace(/\D/g, '').slice(0, 2))} />
        </Campo>
      ) : (
        <Campo rotulo="Próximo vencimento">
          <input type="date" value={dataAnual} onChange={(e) => setDataAnual(e.target.value)} />
        </Campo>
      )}
      <Campo rotulo="Categoria">
        <SeletorCategoria modo="empresa" valor={categoriaId} aoMudar={setCategoriaId} />
      </Campo>
      {produtos.length > 0 && (
        <Campo rotulo="Produto">
          <Opcoes rotulo="Produto" opcoes={[{ valor: 0, rotulo: 'Geral' }, ...produtos.map((p) => ({ valor: p.id!, rotulo: p.nome }))]} valor={produtoId ?? 0} aoMudar={(v) => setProdutoId(v || undefined)} />
        </Campo>
      )}
      <Campo rotulo="Quem costuma pagar" dica="Na hora de marcar como pago você escolhe de onde saiu o dinheiro (caixa, cartão da empresa, seu bolso ou seu cartão).">
        <Opcoes rotulo="Quem costuma pagar" opcoes={[{ valor: 0, rotulo: '🏢 A empresa' }, { valor: 1, rotulo: '👤 Eu (a reembolsar)' }]} valor={(euPago ?? padraoEuPago) ? 1 : 0} aoMudar={(v) => setEuPago(v === 1)} />
      </Campo>
      {erro && <p className="aviso aviso-erro">{erro}</p>}
      <button className="botao botao-principal" onClick={salvar}>Salvar</button>
      {fixo && !excluindo && <button className="botao botao-texto-perigo" onClick={() => setExcluindo(true)}>Encerrar gasto fixo</button>}
      {fixo && excluindo && (
        <div className="confirmacao">
          <p>Parar de lançar “{fixo.plataforma.nome}”? Os pagamentos já feitos continuam no histórico.</p>
          <div className="linha-campos">
            <button className="botao" onClick={() => setExcluindo(false)}>Cancelar</button>
            <button className="botao botao-perigo" onClick={excluir}>Encerrar</button>
          </div>
        </div>
      )}
    </Folha>
  )
}
