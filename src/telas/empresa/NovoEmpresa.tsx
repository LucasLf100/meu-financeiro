import { useState } from 'react'
import { Folha } from '../../componentes/ui'
import { FormEntradaAvulsa } from './Entradas'
import { FormGastoEmpresa } from './Formularios'
import { FormGastoFixo } from './GastosFixos'
import { mesAtual } from '../../datas'

/** O + da Empresa: pergunta se é dinheiro entrando ou saindo. */
export function NovoEmpresa({ aoFechar }: { aoFechar: () => void }) {
  const [tipo, setTipo] = useState<'entrada' | 'saida' | 'fixo' | null>(null)
  if (tipo === 'entrada') return <FormEntradaAvulsa mes={mesAtual()} aoFechar={aoFechar} />
  if (tipo === 'saida') return <FormGastoEmpresa aoFechar={aoFechar} />
  if (tipo === 'fixo') return <FormGastoFixo aoFechar={aoFechar} />
  return (
    <Folha titulo="Novo lançamento da empresa" aoFechar={aoFechar}>
      <div className="escolha-novo">
        <button onClick={() => setTipo('saida')}>
          <span>📤</span>
          Saída
          <small>Gasto, taxa, compra</small>
        </button>
        <button onClick={() => setTipo('entrada')}>
          <span>📥</span>
          Entrada
          <small>Venda, serviço, recebimento</small>
        </button>
        <button onClick={() => setTipo('fixo')}>
          <span>📌</span>
          Gasto fixo
          <small>Contador, aluguel, todo mês</small>
        </button>
      </div>
      <p className="texto-suave">Gastos fixos e assinaturas aparecem sozinhos em Saídas no mês em que vencem. Clientes que pagam todo mês você cadastra em Entradas.</p>
    </Folha>
  )
}
