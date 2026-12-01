import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, type Categoria, type Modo } from '../db'
import { Campo, Folha, Opcoes } from '../componentes/ui'
import { CORES } from '../componentes/SeletorCategoria'

/** Lista de categorias com adicionar, editar e arquivar. */
export function Categorias() {
  const [modo, setModo] = useState<Modo>('pessoal')
  const [editando, setEditando] = useState<Categoria | null>(null)
  const [tipo, setTipo] = useState<'saida' | 'entrada'>('saida')
  const [verArquivadas, setVerArquivadas] = useState(false)
  const categorias = useLiveQuery(
    async () => (await db.categorias.where({ modo }).sortBy('ordem')).filter((c) => (c.tipo ?? 'saida') === tipo),
    [modo, tipo],
    [],
  )
  const ativas = categorias.filter((c) => !c.arquivada)
  const arquivadas = categorias.filter((c) => c.arquivada)

  async function alternarArquivo(c: Categoria) {
    await db.categorias.update(c.id!, { arquivada: c.arquivada ? 0 : 1 })
  }

  return (
    <section className="bloco">
      <h2>Categorias</h2>
      <Opcoes rotulo="Modo" opcoes={[{ valor: 'pessoal' as Modo, rotulo: 'Pessoal' }, { valor: 'empresa' as Modo, rotulo: 'Empresa' }]} valor={modo} aoMudar={setModo} />
      <Opcoes rotulo="Tipo" opcoes={[{ valor: 'saida' as const, rotulo: '📤 De saídas' }, { valor: 'entrada' as const, rotulo: '📥 De entradas' }]} valor={tipo} aoMudar={setTipo} />
      <div className="lista">
        {ativas.map((c) => (
          <div key={c.id} className="item item-estatico">
            <span className="item-icone" style={{ background: `${c.cor}22` }}>{c.icone}</span>
            <span className="item-texto"><strong>{c.nome}</strong></span>
            <button className="botao-link" onClick={() => setEditando(c)}>Editar</button>
            <button className="botao-link texto-suave" onClick={() => alternarArquivo(c)}>Arquivar</button>
          </div>
        ))}
      </div>
      <button
        className="botao"
        onClick={() => setEditando({ modo, nome: '', icone: '🏷️', cor: CORES[0], arquivada: 0, ordem: categorias.length, tipo: tipo === 'entrada' ? 'entrada' : undefined })}
      >
        + Nova categoria
      </button>
      {arquivadas.length > 0 && (
        <>
          <button className="botao-link" onClick={() => setVerArquivadas(!verArquivadas)}>
            {verArquivadas ? 'Esconder' : 'Ver'} arquivadas ({arquivadas.length})
          </button>
          {verArquivadas && (
            <div className="lista">
              {arquivadas.map((c) => (
                <div key={c.id} className="item item-estatico arquivada">
                  <span className="item-icone">{c.icone}</span>
                  <span className="item-texto"><strong>{c.nome}</strong></span>
                  <button className="botao-link" onClick={() => alternarArquivo(c)}>Reativar</button>
                  <button className="botao-link texto-suave" onClick={() => setEditando(c)}>Excluir</button>
                </div>
              ))}
            </div>
          )}
        </>
      )}
      <p className="texto-suave">Arquivar tira a categoria das opções, mas os gastos antigos continuam com ela. Para excluir de vez, toque em Editar.</p>
      {editando && <FormCategoria categoria={editando} aoFechar={() => setEditando(null)} />}
    </section>
  )
}

function FormCategoria({ categoria, aoFechar }: { categoria: Categoria; aoFechar: () => void }) {
  const [nome, setNome] = useState(categoria.nome)
  const [icone, setIcone] = useState(categoria.icone)
  const [cor, setCor] = useState(categoria.cor)
  const [erro, setErro] = useState('')
  const [excluindo, setExcluindo] = useState(false)
  const entrada = categoria.tipo === 'entrada'
  const nomeOutros = entrada ? 'Outras entradas' : 'Outros'
  const ehOutros = categoria.nome.trim().toLowerCase() === nomeOutros.toLowerCase()
  // Quantos lançamentos usam a categoria (vão para "Outros" ao excluir).
  const usos = useLiveQuery(async () => {
    if (!categoria.id) return 0
    const id = categoria.id
    const contagens = await Promise.all([
      db.gastos.where({ categoriaId: id }).count(),
      db.contas.filter((x) => x.categoriaId === id).count(),
      db.gastosEmpresa.where({ categoriaId: id }).count(),
      db.plataformas.filter((x) => x.categoriaId === id).count(),
      db.recebimentos.filter((x) => x.categoriaId === id).count(),
      db.entradas.filter((x) => x.categoriaId === id).count(),
      db.clientes.filter((x) => x.categoriaId === id).count(),
      db.entradasEmpresa.filter((x) => x.categoriaId === id).count(),
    ])
    return contagens.reduce((s, n) => s + n, 0)
  }, [categoria.id], 0)

  async function excluir() {
    const id = categoria.id!
    const tabelas = [db.categorias, db.gastos, db.contas, db.gastosEmpresa, db.plataformas, db.recebimentos, db.entradas, db.clientes, db.entradasEmpresa]
    await db.transaction('rw', tabelas, async () => {
      const doModo = (await db.categorias.where({ modo: categoria.modo }).toArray()).filter((c) => c.tipo === categoria.tipo)
      const outros = doModo.find((c) => c.id !== id && c.nome.trim().toLowerCase() === nomeOutros.toLowerCase())
      const destino = (outros?.id ??
        (await db.categorias.add({ modo: categoria.modo, nome: nomeOutros, icone: entrada ? '💰' : '📦', cor: '#64748b', arquivada: 0, ordem: doModo.length, tipo: categoria.tipo }))) as number
      const mover = { categoriaId: destino }
      await db.gastos.where({ categoriaId: id }).modify(mover)
      await db.contas.filter((x) => x.categoriaId === id).modify(mover)
      await db.gastosEmpresa.where({ categoriaId: id }).modify(mover)
      await db.plataformas.filter((x) => x.categoriaId === id).modify(mover)
      await db.recebimentos.filter((x) => x.categoriaId === id).modify(mover)
      await db.entradas.filter((x) => x.categoriaId === id).modify(mover)
      await db.clientes.filter((x) => x.categoriaId === id).modify(mover)
      await db.entradasEmpresa.filter((x) => x.categoriaId === id).modify(mover)
      await db.categorias.delete(id)
    })
    aoFechar()
  }

  async function salvar() {
    if (!nome.trim()) return setErro('Dê um nome para a categoria.')
    await db.categorias.put({ ...categoria, nome: nome.trim(), icone: icone.trim() || '🏷️', cor })
    aoFechar()
  }

  return (
    <Folha titulo={categoria.id ? 'Editar categoria' : 'Nova categoria'} aoFechar={aoFechar}>
      <div className="linha-campos">
        <Campo rotulo="Ícone">
          <input className="entrada-icone" value={icone} onChange={(e) => setIcone(e.target.value)} maxLength={4} />
        </Campo>
        <Campo rotulo="Nome">
          <input value={nome} onChange={(e) => setNome(e.target.value)} maxLength={24} autoFocus={!categoria.id} />
        </Campo>
      </div>
      <Campo rotulo="Cor">
        <div className="cores">
          {CORES.map((c) => (
            <button key={c} type="button" className={`cor ${cor === c ? 'ativa' : ''}`} style={{ background: c }} onClick={() => setCor(c)} aria-label={`Cor ${c}`} />
          ))}
        </div>
      </Campo>
      <p className="texto-suave">Dica: no celular, use o teclado de emojis para escolher o ícone.</p>
      {erro && <p className="aviso aviso-erro">{erro}</p>}
      <button className="botao botao-principal" onClick={salvar}>Salvar</button>
      {categoria.id && !ehOutros && !excluindo && (
        <button className="botao botao-texto-perigo" onClick={() => setExcluindo(true)}>Excluir categoria</button>
      )}
      {categoria.id && ehOutros && <p className="texto-suave">“{nomeOutros}” não pode ser excluída: é para onde vão os lançamentos das categorias excluídas.</p>}
      {excluindo && (
        <div className="confirmacao">
          <p>
            Excluir “{categoria.nome}”?{' '}
            {usos ? `${usos} lançamento${usos > 1 ? 's passam' : ' passa'} para “${nomeOutros}”.` : 'Nenhum lançamento usa essa categoria.'}
          </p>
          <div className="linha-campos">
            <button className="botao" onClick={() => setExcluindo(false)}>Cancelar</button>
            <button className="botao botao-perigo" onClick={excluir}>Excluir</button>
          </div>
        </div>
      )}
    </Folha>
  )
}
