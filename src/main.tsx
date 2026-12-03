import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { registerSW } from 'virtual:pwa-register'
import App from './App'
import { Abertura } from './componentes/Selo'
import { prepararDadosIniciais } from './dadosIniciais'
import { pedirArmazenamentoPersistente, vigiarMudancas } from './backup'
import { aplicarTema } from './tema'
import { atualizarCotacao } from './regras/cotacao'
import './estilos.css'

// Já marca o modo salvo antes de desenhar, para as cores certas aparecerem de primeira.
document.documentElement.dataset.modo = localStorage.getItem('mf-modo') === 'empresa' ? 'empresa' : 'pessoal'
aplicarTema()
vigiarMudancas()

// Deixa o app pronto para funcionar offline e se atualizar sozinho.
registerSW({ immediate: true })

prepararDadosIniciais()
  .catch((erro) => console.error('Erro ao preparar dados iniciais', erro))
  .finally(() => {
    pedirArmazenamentoPersistente().catch(() => undefined)
    // Cotação do dólar do dia (só com internet; sem internet fica a última salva).
    atualizarCotacao().catch(() => undefined)
    createRoot(document.getElementById('root')!).render(
      <StrictMode>
        <App />
        <Abertura />
      </StrictMode>,
    )
  })
