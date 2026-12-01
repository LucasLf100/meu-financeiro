import { categoriasDeEntrada, db, type Categoria, type Modo } from './db'

const PESSOAL: Array<[string, string, string]> = [
  ['Alimentação', '🍽️', '#f97316'],
  ['Mercado', '🛒', '#65a30d'],
  ['Transporte', '🚗', '#0ea5e9'],
  ['Casa', '🏠', '#a16207'],
  ['Saúde', '💊', '#ef4444'],
  ['Lazer', '🎉', '#d946ef'],
  ['Roupas', '👕', '#6366f1'],
  ['Educação', '📚', '#14b8a6'],
  ['Assinaturas', '🔁', '#64748b'],
  ['Presentes', '🎁', '#ec4899'],
  ['Outros', '📦', '#94a3b8'],
]

// Categorias da empresa pensadas para qualquer profissional (autônomo, MEI, clínica, loja, agência…).
const EMPRESA: Array<[string, string, string]> = [
  ['Aluguel', '🏢', '#a16207'],
  ['Internet e telefone', '📶', '#0ea5e9'],
  ['Sistemas e assinaturas', '🧩', '#6366f1'],
  ['Material e insumos', '🧴', '#14b8a6'],
  ['Fornecedores', '🚚', '#f59e0b'],
  ['Funcionários', '👥', '#8b5cf6'],
  ['Impostos e taxas', '🧾', '#ef4444'],
  ['Contador', '📊', '#0d9488'],
  ['Marketing', '📣', '#ec4899'],
  ['Equipamentos', '💻', '#475569'],
  ['Transporte', '🚗', '#64748b'],
  ['Outros', '📦', '#94a3b8'],
]

function montar(modo: Modo, lista: Array<[string, string, string]>): Categoria[] {
  return lista.map(([nome, icone, cor], ordem) => ({ modo, nome, icone, cor, arquivada: 0, ordem }))
}

/** Cria as categorias na primeira vez que o app abre. A empresa começa vazia. */
export async function prepararDadosIniciais(): Promise<void> {
  await db.transaction('rw', db.categorias, db.config, async () => {
    if (await db.config.get('dadosIniciais')) return
    if ((await db.categorias.count()) === 0) {
      await db.categorias.bulkAdd([...montar('pessoal', PESSOAL), ...montar('empresa', EMPRESA), ...categoriasDeEntrada()])
    }
    await db.config.put({ chave: 'dadosIniciais', valor: new Date().toISOString() })
  })
}
