import { useEffect, useState } from 'react'
import { supabase } from './lib/supabase'
import './App.css'

const categorias = [
  'Cadastro de produto',
  'Alteração de produto',
  'Preço / promoção',
  'Imagem',
  'Categoria / página',
  'Banner',
  'Correção',
  'Outro',
]

function normalizarTexto(valor) {
  return String(valor ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
}

const CHAVE_TENTATIVAS_LOGIN = 'seguranca_tentativas_login'
const CHAVE_NIVEL_BLOQUEIO = 'seguranca_nivel_bloqueio'
const CHAVE_BLOQUEADO_ATE = 'seguranca_bloqueado_ate'
const DURACOES_BLOQUEIO = [60, 300, 900, 3600]
const CHAVE_DISPOSITIVO = 'tickets_ti_dispositivo_confiavel'

function gerarTokenDispositivo() {
  const bytes = crypto.getRandomValues(new Uint8Array(32))
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')
}

function obterDispositivoSalvo(emailUsuario) {
  try {
    const dispositivos = JSON.parse(localStorage.getItem(CHAVE_DISPOSITIVO) || '{}')
    return dispositivos[emailUsuario] || ''
  } catch {
    return ''
  }
}

function salvarDispositivo(emailUsuario, token) {
  let dispositivos
  try {
    dispositivos = JSON.parse(localStorage.getItem(CHAVE_DISPOSITIVO) || '{}')
  } catch {
    dispositivos = {}
  }
  localStorage.setItem(CHAVE_DISPOSITIVO, JSON.stringify({ ...dispositivos, [emailUsuario]: token }))
}

function App() {
  const [tema, setTema] = useState(() => {
  return localStorage.getItem('tema') || 'claro'
})
  const [usuario, setUsuario] = useState(null)

  const [email, setEmail] = useState('')
  const [senha, setSenha] = useState('')
  const [codigoEmail, setCodigoEmail] = useState('')
  const [emailVerificacao, setEmailVerificacao] = useState('')
  const [aguardandoCodigo, setAguardandoCodigo] = useState(false)
  const [carregandoLogin, setCarregandoLogin] = useState(false)
  const [erroLogin, setErroLogin] = useState('')
  const [tentativasLogin, setTentativasLogin] = useState(() =>
    Number(localStorage.getItem(CHAVE_TENTATIVAS_LOGIN) || 0),
  )
  const [nivelBloqueio, setNivelBloqueio] = useState(() =>
    Number(localStorage.getItem(CHAVE_NIVEL_BLOQUEIO) || 0),
  )
  const [bloqueadoAte, setBloqueadoAte] = useState(() =>
    Number(localStorage.getItem(CHAVE_BLOQUEADO_ATE) || 0),
  )
  const [segundosBloqueio, setSegundosBloqueio] = useState(0)

  const [solicitacoes, setSolicitacoes] = useState([])
  const [carregando, setCarregando] = useState(true)
  const [erroBanco, setErroBanco] = useState('')
  const [pesquisa, setPesquisa] = useState('')
  const [filtroStatus, setFiltroStatus] = useState('todos')
  const [filtroPrioridade, setFiltroPrioridade] = useState('todas')
  const [filtroCategoria, setFiltroCategoria] = useState('todas')
  const [filtroRapido, setFiltroRapido] = useState(null)

  const [mostrarFormulario, setMostrarFormulario] = useState(false)
  const [salvando, setSalvando] = useState(false)
  const [atualizandoStatusId, setAtualizandoStatusId] = useState(null)
  const [atribuindoId, setAtribuindoId] = useState(null)
  const [editandoId, setEditandoId] = useState(null)
  const [dadosEdicao, setDadosEdicao] = useState(null)
  const [salvandoEdicao, setSalvandoEdicao] = useState(false)
  const [solicitandoExclusaoId, setSolicitandoExclusaoId] = useState(null)
  const [pedidosExclusao, setPedidosExclusao] = useState([])
  const [perfilAtual, setPerfilAtual] = useState(null)
  const [perfisVisiveis, setPerfisVisiveis] = useState([])
  const [solicitacaoExpandidaId, setSolicitacaoExpandidaId] = useState(null)
  const [abaAtiva, setAbaAtiva] = useState('solicitacoes')
  const [pedidosAdmin, setPedidosAdmin] = useState([])
  const [carregandoAdmin, setCarregandoAdmin] = useState(false)
  const [decidindoPedidoId, setDecidindoPedidoId] = useState(null)
  const [erroAdmin, setErroAdmin] = useState('')
  const [secaoAdmin, setSecaoAdmin] = useState('exclusoes')
  const [contasAdmin, setContasAdmin] = useState([])
  const [logsAdmin, setLogsAdmin] = useState([])
  const [carregandoContas, setCarregandoContas] = useState(false)
  const [carregandoLogs, setCarregandoLogs] = useState(false)
  const [acaoContaId, setAcaoContaId] = useState(null)
  const [mensagemAdmin, setMensagemAdmin] = useState('')
  const [novaConta, setNovaConta] = useState({ nome: '', email: '', senha: '' })
  const [criandoConta, setCriandoConta] = useState(false)
  const [avisoMensal, setAvisoMensal] = useState(null)
  const [historicoMensal, setHistoricoMensal] = useState([])
  const [replanejamentos, setReplanejamentos] = useState([])
  const [dadosReplanejamento, setDadosReplanejamento] = useState({})
  const [salvandoReplanejamentoId, setSalvandoReplanejamentoId] = useState(null)
  const [mostrarResumo, setMostrarResumo] = useState(false)
  const [mensagemResumo, setMensagemResumo] = useState('')
  const [resultadoCopia, setResultadoCopia] = useState('')

  const [titulo, setTitulo] = useState('')
  const [descricao, setDescricao] = useState('')
  const [categoria, setCategoria] = useState('Alteração de produto')
  const [prioridade, setPrioridade] = useState('media')
  const [prazo, setPrazo] = useState('')
  const [codigoProduto, setCodigoProduto] = useState('')
  const [urlReferencia, setUrlReferencia] = useState('')
  const [observacoes, setObservacoes] = useState('')

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', tema)
    localStorage.setItem('tema', tema)
  }, [tema])

  useEffect(() => {
    function atualizarContagemBloqueio() {
      const segundosRestantes = Math.max(
        0,
        Math.ceil((bloqueadoAte - Date.now()) / 1000),
      )

      setSegundosBloqueio(segundosRestantes)

      if (segundosRestantes === 0 && bloqueadoAte) {
        localStorage.removeItem(CHAVE_BLOQUEADO_ATE)
      }
    }

    atualizarContagemBloqueio()

    if (!bloqueadoAte || bloqueadoAte <= Date.now()) {
      return undefined
    }

    const intervalo = window.setInterval(atualizarContagemBloqueio, 1000)
    return () => window.clearInterval(intervalo)
  }, [bloqueadoAte])

  function alternarTema() {
    setTema((temaAtual) =>
      temaAtual === 'claro' ? 'escuro' : 'claro'
  )
}
  useEffect(() => {
    verificarSessao()

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_OUT') setUsuario(null)
    })

    return () => {
      subscription.unsubscribe()
    }
  }, [])

  useEffect(() => {
    if (usuario) {
      carregarSolicitacoes()
      carregarPedidosExclusao(usuario.id)
      carregarPerfil(usuario.id)
      carregarPerfisVisiveis()
      carregarAvisoMensal()
      carregarReplanejamentos()
    }
  }, [usuario])

  useEffect(() => {
    if (perfilAtual?.funcao === 'admin') {
      carregarPedidosAdmin()
      carregarContasAdmin()
      carregarHistoricoMensal()
    }
    // Os carregamentos devem ocorrer somente quando o perfil autenticado muda.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [perfilAtual])

  useEffect(() => {
    if (perfilAtual?.funcao === 'admin' && secaoAdmin === 'logs') {
      carregarLogsAdmin()
    }
  }, [perfilAtual, secaoAdmin])

  async function verificarSessao() {
    const { data } = await supabase.auth.getSession()
    if (!data.session) {
      setUsuario(null)
      return
    }

    const { data: sessaoAutorizada } = await supabase.rpc('usuario_esta_ativo')
    if (sessaoAutorizada === true) {
      setUsuario(data.session.user)
    } else {
      await supabase.auth.signOut()
      setUsuario(null)
    }
  }

  async function fazerLogin(event) {
    event.preventDefault()

    if (segundosBloqueio > 0) {
      return
    }

    setCarregandoLogin(true)
    setErroLogin('')

    const { data: dadosLogin, error } = await supabase.auth.signInWithPassword({
      email,
      password: senha,
    })

    if (error) {
      if (error.code !== 'invalid_credentials') {
        setErroLogin(
          error.status === 429
            ? 'Muitas tentativas. Aguarde antes de tentar novamente.'
            : 'Não foi possível entrar. Tente novamente em instantes.',
        )
        setCarregandoLogin(false)
        return
      }

      const novasTentativas = tentativasLogin + 1

      if (novasTentativas >= 3) {
        const novoNivel = Math.min(nivelBloqueio + 1, 4)
        const duracao = DURACOES_BLOQUEIO[novoNivel - 1]
        const novoBloqueadoAte = Date.now() + duracao * 1000

        setTentativasLogin(0)
        setNivelBloqueio(novoNivel)
        setBloqueadoAte(novoBloqueadoAte)
        localStorage.setItem(CHAVE_TENTATIVAS_LOGIN, '0')
        localStorage.setItem(CHAVE_NIVEL_BLOQUEIO, String(novoNivel))
        localStorage.setItem(
          CHAVE_BLOQUEADO_ATE,
          String(novoBloqueadoAte),
        )
        setErroLogin(
          `Muitas tentativas incorretas. Aguarde ${duracao / 60} minuto${duracao > 60 ? 's' : ''}.`,
        )
      } else {
        setTentativasLogin(novasTentativas)
        localStorage.setItem(
          CHAVE_TENTATIVAS_LOGIN,
          String(novasTentativas),
        )
        setErroLogin('E-mail ou senha inválidos.')
      }
    } else {
      setTentativasLogin(0)
      setNivelBloqueio(0)
      localStorage.removeItem(CHAVE_TENTATIVAS_LOGIN)
      localStorage.removeItem(CHAVE_NIVEL_BLOQUEIO)
      localStorage.removeItem(CHAVE_BLOQUEADO_ATE)
      const emailNormalizado = email.trim().toLowerCase()
      const tokenDispositivo = obterDispositivoSalvo(emailNormalizado)

      if (tokenDispositivo) {
        const { data: dispositivoValido } = await supabase.rpc(
          'autorizar_sessao_dispositivo',
          { token_dispositivo: tokenDispositivo },
        )
        if (dispositivoValido === true) {
          setUsuario(dadosLogin.user)
          setCarregandoLogin(false)
          return
        }
      }

      await supabase.auth.signOut()
      const { error: erroCodigo } = await supabase.auth.signInWithOtp({
        email: emailNormalizado,
        options: { shouldCreateUser: false },
      })
      if (erroCodigo) {
        const limiteEnvio =
          erroCodigo.status === 429 ||
          erroCodigo.code === 'over_email_send_rate_limit'
        setErroLogin(
          limiteEnvio
            ? 'Aguarde pelo menos 60 segundos antes de solicitar outro código.'
            : `Não foi possível enviar o código: ${erroCodigo.message}`,
        )
      } else {
        setEmailVerificacao(emailNormalizado)
        setAguardandoCodigo(true)
        setErroLogin('')
      }
    }

    setCarregandoLogin(false)
  }

  async function confirmarCodigoEmail(event) {
    event.preventDefault()
    setCarregandoLogin(true)
    setErroLogin('')
    const { data, error } = await supabase.auth.verifyOtp({
      email: emailVerificacao,
      token: codigoEmail.trim(),
      type: 'email',
    })
    if (error) {
      setErroLogin('Código inválido ou expirado. Solicite um novo código.')
    } else {
      const tokenDispositivo = gerarTokenDispositivo()
      const { error: erroDispositivo } = await supabase.rpc(
        'registrar_dispositivo_confiavel',
        { token_dispositivo: tokenDispositivo },
      )
      if (erroDispositivo) {
        await supabase.auth.signOut()
        setErroLogin('Não foi possível autorizar este dispositivo. Tente novamente.')
        setCarregandoLogin(false)
        return
      }
      salvarDispositivo(emailVerificacao, tokenDispositivo)
      const { error: erroLog } = await supabase.rpc('registrar_meu_login')
      if (erroLog) console.error('Não foi possível registrar o login:', erroLog)
      setAguardandoCodigo(false)
      setCodigoEmail('')
      setUsuario(data.user)
    }
    setCarregandoLogin(false)
  }

  async function reenviarCodigoEmail() {
    setCarregandoLogin(true)
    setErroLogin('')
    const { error } = await supabase.auth.signInWithOtp({
      email: emailVerificacao,
      options: { shouldCreateUser: false },
    })
    setErroLogin(
      error
        ? error.status === 429 || error.code === 'over_email_send_rate_limit'
          ? 'Aguarde pelo menos 60 segundos antes de solicitar outro código.'
          : `Não foi possível reenviar o código: ${error.message}`
        : 'Um novo código foi enviado.',
    )
    setCarregandoLogin(false)
  }

  async function sair() {
    await supabase.auth.signOut()
    setUsuario(null)
    setSolicitacoes([])
    setPedidosExclusao([])
    setPerfilAtual(null)
    setPerfisVisiveis([])
    setSolicitacaoExpandidaId(null)
    setPedidosAdmin([])
    setAbaAtiva('solicitacoes')
  }

  async function carregarSolicitacoes() {
    setCarregando(true)
    setErroBanco('')

    const { data, error } = await supabase
      .from('solicitacoes')
      .select('*')
      .eq('arquivada', false)
      .order('criado_em', { ascending: false })

    if (error) {
      console.error(error)
      setErroBanco(error.message)
      setSolicitacoes([])
    } else {
      setSolicitacoes(data ?? [])
    }

    setCarregando(false)
  }

  async function carregarAvisoMensal() {
    const { data, error } = await supabase.rpc('obter_aviso_fechamento_pendente')
    if (error) {
      console.error('Erro ao carregar fechamento mensal:', error)
      return
    }
    setAvisoMensal(data?.[0] ?? null)
  }

  async function confirmarAvisoMensal() {
    if (!avisoMensal) return
    const { error } = await supabase.rpc('confirmar_aviso_fechamento', {
      fechamento_id: avisoMensal.id,
    })
    if (!error) setAvisoMensal(null)
  }

  async function carregarHistoricoMensal() {
    const { data, error } = await supabase
      .from('historico_solicitacoes')
      .select('*')
      .order('competencia', { ascending: false })
      .order('arquivado_em', { ascending: false })
    if (error) {
      setErroAdmin('Erro ao carregar histórico mensal: ' + error.message)
      return
    }
    setHistoricoMensal(data ?? [])
  }

  async function carregarReplanejamentos() {
    const { data, error } = await supabase
      .from('replanejamentos_mensais')
      .select('*')
      .neq('status', 'concluido')
      .order('criado_em', { ascending: true })
    if (error) {
      console.error('Erro ao carregar replanejamentos:', error)
      return
    }
    setReplanejamentos(data ?? [])
  }

  function alterarDadosReplanejamento(id, campo, valor) {
    setDadosReplanejamento((atuais) => ({
      ...atuais,
      [id]: { ...(atuais[id] ?? {}), [campo]: valor },
    }))
  }

  async function enviarReplanejamento(item, comoAdmin = false) {
    const dados = dadosReplanejamento[item.id] ?? {}
    if (!dados.motivo?.trim() || !dados.prazo) return
    setSalvandoReplanejamentoId(item.id)
    const parametros = comoAdmin
      ? {
          replanejamento_id: item.id,
          motivo_final: dados.motivo,
          novo_prazo: dados.prazo,
          novo_responsavel: dados.responsavelId || null,
        }
      : {
          replanejamento_id: item.id,
          motivo_informado: dados.motivo,
          prazo_proposto: dados.prazo,
          responsavel_proposto: dados.responsavelId || null,
        }
    const { error } = await supabase.rpc(
      comoAdmin ? 'aprovar_replanejamento' : 'enviar_replanejamento',
      parametros,
    )
    if (error) {
      const mensagem = 'Erro ao enviar replanejamento: ' + error.message
      if (comoAdmin) setErroAdmin(mensagem)
      else setErroBanco(mensagem)
    } else {
      setDadosReplanejamento((atuais) => {
        const copia = { ...atuais }
        delete copia[item.id]
        return copia
      })
      await Promise.all([carregarReplanejamentos(), carregarSolicitacoes()])
    }
    setSalvandoReplanejamentoId(null)
  }

  async function carregarPedidosExclusao(usuarioId) {
    const { data, error } = await supabase
      .from('pedidos_exclusao')
      .select('id, solicitacao_id, status')
      .eq('solicitante_id', usuarioId)
      .eq('status', 'pendente')

    if (error) {
      console.error(error)
      setErroBanco('Erro ao carregar pedidos de exclusão: ' + error.message)
      setPedidosExclusao([])
      return
    }

    setPedidosExclusao(data ?? [])
  }

  async function carregarPerfil(usuarioId) {
    const { data, error } = await supabase
      .from('perfis')
      .select('user_id, nome, funcao, ativo')
      .eq('user_id', usuarioId)
      .maybeSingle()

    if (error || !data) {
      console.error(error)
      setPerfilAtual(null)
      setUsuario(null)
      await supabase.auth.signOut()
      setErroLogin('Sua sessão precisa ser validada novamente neste dispositivo.')
      return
    }

    setPerfilAtual(data)
  }

  async function carregarPerfisVisiveis() {
    const { data, error } = await supabase
      .from('perfis')
      .select('user_id, nome, funcao, ativo')
      .eq('ativo', true)

    if (error) {
      console.error(error)
      return
    }
    setPerfisVisiveis(data ?? [])
  }

  async function carregarPedidosAdmin() {
    setCarregandoAdmin(true)
    setErroAdmin('')

    const { data: pedidos, error } = await supabase
      .from('pedidos_exclusao')
      .select(
        'id, solicitacao_id, solicitacao_titulo, solicitante_id, motivo, criado_em',
      )
      .eq('status', 'pendente')
      .order('criado_em', { ascending: true })

    if (error) {
      console.error(error)
      setErroAdmin('Erro ao carregar pedidos: ' + error.message)
      setPedidosAdmin([])
      setCarregandoAdmin(false)
      return
    }

    const solicitantesIds = [
      ...new Set(
        (pedidos ?? [])
          .map((pedido) => pedido.solicitante_id)
          .filter(Boolean),
      ),
    ]
    let perfisPorId = new Map()

    if (solicitantesIds.length > 0) {
      const { data: perfis, error: erroPerfis } = await supabase
        .from('perfis')
        .select('user_id, nome')
        .in('user_id', solicitantesIds)

      if (erroPerfis) {
        console.error(erroPerfis)
      } else {
        perfisPorId = new Map(
          (perfis ?? []).map((perfil) => [perfil.user_id, perfil.nome]),
        )
      }
    }

    setPedidosAdmin(
      (pedidos ?? []).map((pedido) => ({
        ...pedido,
        solicitante_nome: perfisPorId.get(pedido.solicitante_id) || '',
      })),
    )
    setCarregandoAdmin(false)
  }

  async function executarAcaoAdmin(payload) {
    let { data: sessaoAtual, error: erroSessao } = await supabase.auth.getSession()
    let sessao = sessaoAtual?.session
    const expiraEmBreve = !sessao?.expires_at || sessao.expires_at * 1000 < Date.now() + 60000

    if (!erroSessao && expiraEmBreve) {
      const resultadoRenovacao = await supabase.auth.refreshSession()
      erroSessao = resultadoRenovacao.error
      sessao = resultadoRenovacao.data.session
    }

    if (erroSessao || !sessao?.access_token) {
      throw new Error('Sua sessão expirou. Saia do sistema e entre novamente.')
    }

    const { data, error } = await supabase.functions.invoke('admin-users', {
      body: payload,
      headers: { Authorization: `Bearer ${sessao.access_token}` },
    })

    if (error) {
      let mensagem = data?.error || error.message

      if (error.context instanceof Response) {
        try {
          const resposta = await error.context.clone().json()
          mensagem = resposta?.error || mensagem
        } catch {
          // Mantém a mensagem original quando a resposta não contém JSON.
        }
      }

      throw new Error(mensagem || 'Falha na operação administrativa.')
    }
    if (data?.error) throw new Error(data.error)
    return data
  }

  async function carregarContasAdmin() {
    setCarregandoContas(true)
    setErroAdmin('')
    try {
      const data = await executarAcaoAdmin({ action: 'list_users' })
      setContasAdmin(data?.users ?? [])
    } catch (error) {
      setErroAdmin('Erro ao carregar contas: ' + error.message)
    } finally {
      setCarregandoContas(false)
    }
  }

  async function criarContaAdmin(event) {
    event.preventDefault()
    setCriandoConta(true)
    setErroAdmin('')
    setMensagemAdmin('')
    try {
      await executarAcaoAdmin({
        action: 'create_user',
        nome: novaConta.nome,
        email: novaConta.email,
        password: novaConta.senha,
      })
      setNovaConta({ nome: '', email: '', senha: '' })
      setMensagemAdmin('Conta criada e liberada para acesso.')
      await carregarContasAdmin()
    } catch (error) {
      setErroAdmin('Erro ao criar conta: ' + error.message)
    } finally {
      setCriandoConta(false)
    }
  }

  async function alterarStatusConta(conta) {
    const novoStatus = !conta.ativo
    if (!window.confirm(`${novoStatus ? 'Reativar' : 'Bloquear'} a conta ${conta.email}?`)) return
    setAcaoContaId(conta.id)
    setErroAdmin('')
    try {
      await executarAcaoAdmin({ action: 'set_active', userId: conta.id, active: novoStatus })
      setMensagemAdmin(`Conta ${novoStatus ? 'reativada' : 'bloqueada'} com sucesso.`)
      await carregarContasAdmin()
    } catch (error) {
      setErroAdmin('Erro ao alterar conta: ' + error.message)
    } finally {
      setAcaoContaId(null)
    }
  }

  async function redefinirSenhaConta(conta) {
    const novaSenha = window.prompt(`Nova senha para ${conta.email}:\nMínimo de 12 caracteres, com maiúscula, minúscula, número e símbolo.`)
    if (!novaSenha) return
    setAcaoContaId(conta.id)
    setErroAdmin('')
    try {
      await executarAcaoAdmin({ action: 'set_password', userId: conta.id, password: novaSenha })
      setMensagemAdmin('Senha redefinida com sucesso.')
    } catch (error) {
      setErroAdmin('Erro ao redefinir senha: ' + error.message)
    } finally {
      setAcaoContaId(null)
    }
  }

  async function editarContaAdmin(conta) {
    const nome = window.prompt('Nome da conta:', conta.nome || '')
    if (nome === null) return
    const emailEditado = window.prompt('E-mail da conta:', conta.email || '')
    if (emailEditado === null) return
    setAcaoContaId(conta.id)
    setErroAdmin('')
    try {
      await executarAcaoAdmin({ action: 'update_user', userId: conta.id, nome, email: emailEditado })
      setMensagemAdmin('Nome e e-mail atualizados com sucesso.')
      await carregarContasAdmin()
    } catch (error) {
      setErroAdmin('Erro ao editar conta: ' + error.message)
    } finally {
      setAcaoContaId(null)
    }
  }

  async function excluirContaAdmin(conta) {
    if (!window.confirm(`Excluir definitivamente a conta ${conta.email}? Esta ação não pode ser desfeita.`)) return
    setAcaoContaId(conta.id)
    setErroAdmin('')
    try {
      await executarAcaoAdmin({ action: 'delete_user', userId: conta.id })
      setMensagemAdmin('Conta excluída com sucesso.')
      await carregarContasAdmin()
    } catch (error) {
      setErroAdmin('Erro ao excluir conta: ' + error.message)
    } finally {
      setAcaoContaId(null)
    }
  }

  async function carregarLogsAdmin() {
    setCarregandoLogs(true)
    setErroAdmin('')
    const { data, error } = await supabase
      .from('logs_atividade')
      .select('id, ator_id, acao, entidade, entidade_id, detalhes, criado_em')
      .order('criado_em', { ascending: false })
      .limit(200)

    if (error) {
      setErroAdmin('Erro ao carregar atividades: ' + error.message)
      setLogsAdmin([])
    } else {
      setLogsAdmin(data ?? [])
    }
    setCarregandoLogs(false)
  }

  async function decidirPedido(pedido, decisao) {
    const acao = decisao === 'aprovado' ? 'aprovar' : 'recusar'
    const confirmou = window.confirm(
      `Deseja ${acao} a exclusão de "${pedido.solicitacao_titulo}"?`,
    )

    if (!confirmou) {
      return
    }

    setDecidindoPedidoId(pedido.id)
    setErroAdmin('')

    const { error } = await supabase.rpc('decidir_pedido_exclusao', {
      pedido_id: pedido.id,
      decisao,
      observacao: null,
    })

    if (error) {
      console.error(error)
      setErroAdmin('Erro ao decidir pedido: ' + error.message)
      setDecidindoPedidoId(null)
      return
    }

    setPedidosAdmin((pedidosAtuais) =>
      pedidosAtuais.filter((item) => item.id !== pedido.id),
    )
    setPedidosExclusao((pedidosAtuais) =>
      pedidosAtuais.filter((item) => item.id !== pedido.id),
    )

    if (decisao === 'aprovado' && pedido.solicitacao_id) {
      setSolicitacoes((itensAtuais) =>
        itensAtuais.filter((item) => item.id !== pedido.solicitacao_id),
      )
    }

    setDecidindoPedidoId(null)
  }

  async function criarSolicitacao(event) {
    event.preventDefault()

    if (!titulo.trim()) {
      return
    }

    setSalvando(true)
    setErroBanco('')

    const { error } = await supabase
      .from('solicitacoes')
      .insert({
        titulo: titulo.trim(),
        descricao: descricao.trim() || null,
        categoria,
        prioridade,
        status: 'pendente',
        prazo: prazo || null,
        codigo_produto: codigoProduto.trim() || null,
        url_referencia: urlReferencia.trim() || null,
        observacoes: observacoes.trim() || null,
      })

    if (error) {
      console.error(error)
      setErroBanco(error.message)
      setSalvando(false)
      return
    }

    setTitulo('')
    setDescricao('')
    setCategoria('Alteração de produto')
    setPrioridade('media')
    setPrazo('')
    setCodigoProduto('')
    setUrlReferencia('')
    setObservacoes('')
    setMostrarFormulario(false)

    await carregarSolicitacoes()

    setSalvando(false)
  }

  async function mudarStatus(solicitacaoId, novoStatus) {
    const solicitacaoAtual = solicitacoes.find(
      (item) => item.id === solicitacaoId,
    )

    if (!solicitacaoAtual || solicitacaoAtual.status === novoStatus) {
      return
    }

    setErroBanco('')
    setAtualizandoStatusId(solicitacaoId)

    const { data, error } = await supabase
      .from('solicitacoes')
      .update({ status: novoStatus })
      .eq('id', solicitacaoId)
      .select('*')
      .single()

    if (error) {
      console.error(error)
      setErroBanco('Erro ao atualizar status: ' + error.message)
      setAtualizandoStatusId(null)
      return
    }

    setSolicitacoes((itensAtuais) =>
      itensAtuais.map((item) =>
        item.id === solicitacaoId ? data : item,
      ),
    )
    setAtualizandoStatusId(null)
  }

  async function mudarStatusTaskAtribuida(solicitacao, novoStatus) {
    setAtualizandoStatusId(solicitacao.id)
    setErroBanco('')
    const { data, error } = await supabase.rpc('atualizar_status_task_atribuida', {
      solicitacao_id: solicitacao.id,
      novo_status: novoStatus,
    })

    if (error) {
      setErroBanco('Erro ao atualizar a tarefa: ' + error.message)
    } else {
      setSolicitacoes((itens) => itens.map((item) => item.id === solicitacao.id ? data : item))
    }
    setAtualizandoStatusId(null)
  }

  async function atribuirSolicitacao(solicitacaoId, responsavelId) {
    setAtribuindoId(solicitacaoId)
    setErroBanco('')
    const { data, error } = await supabase
      .from('solicitacoes')
      .update({ responsavel_id: responsavelId || null })
      .eq('id', solicitacaoId)
      .select('*')
      .single()

    if (error) {
      setErroBanco('Erro ao atribuir solicitação: ' + error.message)
    } else {
      setSolicitacoes((itens) => itens.map((item) => item.id === solicitacaoId ? data : item))
    }
    setAtribuindoId(null)
  }

  function iniciarEdicao(solicitacao) {
    setErroBanco('')
    setEditandoId(solicitacao.id)
    setDadosEdicao({
      titulo: solicitacao.titulo ?? '',
      descricao: solicitacao.descricao ?? '',
      categoria: solicitacao.categoria ?? 'Alteração de produto',
      prioridade: solicitacao.prioridade ?? 'media',
      prazo: solicitacao.prazo ?? '',
      codigo_produto: solicitacao.codigo_produto ?? '',
      url_referencia: solicitacao.url_referencia ?? '',
      observacoes: solicitacao.observacoes ?? '',
    })
  }

  function cancelarEdicao() {
    setEditandoId(null)
    setDadosEdicao(null)
  }

  function alterarCampoEdicao(campo, valor) {
    setDadosEdicao((dadosAtuais) => ({
      ...dadosAtuais,
      [campo]: valor,
    }))
  }

  async function salvarEdicao(event) {
    event.preventDefault()

    if (!dadosEdicao?.titulo.trim()) {
      return
    }

    setSalvandoEdicao(true)
    setErroBanco('')

    const { data, error } = await supabase
      .from('solicitacoes')
      .update({
        titulo: dadosEdicao.titulo.trim(),
        descricao: dadosEdicao.descricao.trim() || null,
        categoria: dadosEdicao.categoria,
        prioridade: dadosEdicao.prioridade,
        prazo: dadosEdicao.prazo || null,
        codigo_produto: dadosEdicao.codigo_produto.trim() || null,
        url_referencia: dadosEdicao.url_referencia.trim() || null,
        observacoes: dadosEdicao.observacoes.trim() || null,
      })
      .eq('id', editandoId)
      .select('*')
      .single()

    if (error) {
      console.error(error)
      setErroBanco('Erro ao editar solicitação: ' + error.message)
      setSalvandoEdicao(false)
      return
    }

    setSolicitacoes((itensAtuais) =>
      itensAtuais.map((item) =>
        item.id === editandoId ? data : item,
      ),
    )
    setSalvandoEdicao(false)
    cancelarEdicao()
  }

  async function excluirSolicitacaoAdmin(solicitacao) {
    const confirmou = window.confirm(
      `Deseja excluir definitivamente a solicitação "${solicitacao.titulo}"?`,
    )

    if (!confirmou) {
      return
    }

    setErroBanco('')
    setSolicitandoExclusaoId(solicitacao.id)

    let pedido = pedidosExclusao.find(
      (item) => item.solicitacao_id === solicitacao.id,
    )

    if (!pedido) {
      const { data, error } = await supabase
        .from('pedidos_exclusao')
        .insert({ solicitacao_id: solicitacao.id })
        .select('id, solicitacao_id, status')
        .single()

      if (error) {
        console.error(error)
        setErroBanco('Erro ao preparar exclusão: ' + error.message)
        setSolicitandoExclusaoId(null)
        return
      }

      pedido = data
    }

    const { error } = await supabase.rpc('decidir_pedido_exclusao', {
      pedido_id: pedido.id,
      decisao: 'aprovado',
      observacao: 'Exclusão direta realizada pelo administrador.',
    })

    if (error) {
      console.error(error)
      setErroBanco('Erro ao excluir solicitação: ' + error.message)
      setSolicitandoExclusaoId(null)
      return
    }

    setSolicitacoes((itensAtuais) =>
      itensAtuais.filter((item) => item.id !== solicitacao.id),
    )
    setPedidosExclusao((pedidosAtuais) =>
      pedidosAtuais.filter((item) => item.id !== pedido.id),
    )
    setPedidosAdmin((pedidosAtuais) =>
      pedidosAtuais.filter((item) => item.id !== pedido.id),
    )
    setSolicitandoExclusaoId(null)
  }

  async function solicitarExclusao(solicitacao) {
    if (!window.confirm(`Solicitar ao administrador a exclusão de "${solicitacao.titulo}"?`)) return
    setSolicitandoExclusaoId(solicitacao.id)
    setErroBanco('')
    const { data, error } = await supabase
      .from('pedidos_exclusao')
      .insert({ solicitacao_id: solicitacao.id })
      .select('id, solicitacao_id, status')
      .single()

    if (error) {
      setErroBanco('Erro ao solicitar exclusão: ' + error.message)
    } else {
      setPedidosExclusao((pedidos) => [...pedidos, data])
    }
    setSolicitandoExclusaoId(null)
  }

  function possuiPedidoExclusaoPendente(solicitacaoId) {
    return pedidosExclusao.some((pedido) => pedido.solicitacao_id === solicitacaoId)
  }

  function formatarDuracao(solicitacao) {
    if (!solicitacao.iniciado_em || !solicitacao.concluido_em) return 'Não calculado'
    const minutos = Math.max(0, Math.round((new Date(solicitacao.concluido_em) - new Date(solicitacao.iniciado_em)) / 60000))
    const dias = Math.floor(minutos / 1440)
    const horas = Math.floor((minutos % 1440) / 60)
    const restante = minutos % 60
    return [dias && `${dias}d`, horas && `${horas}h`, `${restante}min`].filter(Boolean).join(' ')
  }

  function nomePrioridade(valor) {
    const nomes = {
      urgente: 'Urgente',
      alta: 'Alta',
      media: 'Média',
      baixa: 'Baixa',
    }

    return nomes[valor] ?? valor
  }

  function nomeStatus(valor) {
    const nomes = {
      pendente: 'Pendente',
      em_andamento: 'Em andamento',
      concluida: 'Concluída',
    }

    return nomes[valor] ?? valor
  }

  function formatarData(data) {
    if (!data) {
      return null
    }

    const [ano, mes, dia] = data.split('-')

    return `${dia}/${mes}/${ano}`
  }

  const agora = new Date()
  const hojeUtc = Date.UTC(
    agora.getFullYear(),
    agora.getMonth(),
    agora.getDate(),
  )

  function diasAtePrazo(solicitacao) {
    if (!solicitacao.prazo || solicitacao.status === 'concluida') {
      return null
    }

    const [ano, mes, dia] = solicitacao.prazo
      .slice(0, 10)
      .split('-')
      .map(Number)
    const prazoUtc = Date.UTC(ano, mes - 1, dia)

    return Math.round((prazoUtc - hojeUtc) / 86400000)
  }

  function estaAtrasada(solicitacao) {
    const diasRestantes = diasAtePrazo(solicitacao)
    return diasRestantes !== null && diasRestantes < 0
  }

  function foiConcluidaHoje(solicitacao) {
    if (
      solicitacao.status !== 'concluida' ||
      !solicitacao.concluido_em
    ) {
      return false
    }

    const dataConclusao = new Date(solicitacao.concluido_em)

    return (
      dataConclusao.getFullYear() === agora.getFullYear() &&
      dataConclusao.getMonth() === agora.getMonth() &&
      dataConclusao.getDate() === agora.getDate()
    )
  }

  function obterAvisoPrazo(solicitacao) {
    const diasRestantes = diasAtePrazo(solicitacao)

    if (diasRestantes === 0) {
      return { texto: 'Vence hoje', classe: 'tag-prazo-hoje' }
    }

    if (diasRestantes > 0) {
      return {
        texto:
          diasRestantes === 1
            ? 'Falta 1 dia'
            : `Faltam ${diasRestantes} dias`,
        classe: 'tag-prazo-restante',
      }
    }

    return null
  }

  const pendentes = solicitacoes.filter(
    (item) => item.status === 'pendente',
  ).length

  const emAndamento = solicitacoes.filter(
    (item) => item.status === 'em_andamento',
  ).length

  const concluidas = solicitacoes.filter(
    (item) => item.status === 'concluida',
  ).length

  const urgentes = solicitacoes.filter(
    (item) =>
      item.prioridade === 'urgente' &&
      item.status !== 'concluida',
  ).length

  const atrasadas = solicitacoes.filter(estaAtrasada).length
  const concluidasHoje = solicitacoes.filter(foiConcluidaHoje).length

  const termoPesquisa = normalizarTexto(pesquisa.trim())
  const filtrosAtivos =
    Boolean(termoPesquisa) ||
    filtroStatus !== 'todos' ||
    filtroPrioridade !== 'todas' ||
    filtroCategoria !== 'todas' ||
    Boolean(filtroRapido)

  const pesoPrioridade = {
    urgente: 0,
    alta: 1,
    media: 2,
    baixa: 3,
  }

  const solicitacoesVisiveis = solicitacoes
    .filter((item) => abaAtiva !== 'minhas' || item.responsavel_id === usuario?.id)
    .filter((item) => abaAtiva !== 'concluidas_mim' || (item.status === 'concluida' && item.concluido_por === usuario?.id))
    .filter((item) => !['concluidas_grupo', 'concluidas_admin'].includes(abaAtiva) || item.status === 'concluida')
    .filter((item) => {
      const correspondePesquisa =
        !termoPesquisa ||
        [item.titulo, item.descricao, item.codigo_produto].some(
          (valor) => normalizarTexto(valor).includes(termoPesquisa),
        )
      const correspondeStatus =
        filtroStatus === 'todos' || item.status === filtroStatus
      const correspondePrioridade =
        filtroPrioridade === 'todas' ||
        item.prioridade === filtroPrioridade
      const correspondeCategoria =
        filtroCategoria === 'todas' ||
        item.categoria === filtroCategoria
      const correspondeFiltroRapido =
        !filtroRapido ||
        (filtroRapido === 'pendentes' && item.status === 'pendente') ||
        (filtroRapido === 'em_andamento' &&
          item.status === 'em_andamento') ||
        (filtroRapido === 'concluidas' &&
          item.status === 'concluida') ||
        (filtroRapido === 'urgentes' &&
          item.prioridade === 'urgente' &&
          item.status !== 'concluida') ||
        (filtroRapido === 'atrasadas' && estaAtrasada(item)) ||
        (filtroRapido === 'concluidas_hoje' &&
          foiConcluidaHoje(item))

      return (
        correspondePesquisa &&
        correspondeStatus &&
        correspondePrioridade &&
        correspondeCategoria &&
        correspondeFiltroRapido
      )
    })
    .sort((itemA, itemB) => {
      const itemAConcluido = itemA.status === 'concluida'
      const itemBConcluido = itemB.status === 'concluida'

      if (itemAConcluido !== itemBConcluido) {
        return itemAConcluido ? 1 : -1
      }

      if (itemAConcluido) {
        return 0
      }

      return (
        (pesoPrioridade[itemA.prioridade] ?? 4) -
        (pesoPrioridade[itemB.prioridade] ?? 4)
      )
    })

  function limparFiltros() {
    setFiltroStatus('todos')
    setFiltroPrioridade('todas')
    setFiltroCategoria('todas')
    setFiltroRapido(null)
  }

  function aplicarFiltroRapido(filtro) {
    setFiltroStatus('todos')
    setFiltroPrioridade('todas')
    setFiltroCategoria('todas')
    setFiltroRapido((filtroAtual) =>
      filtroAtual === filtro ? null : filtro,
    )
  }

  function gerarResumo() {
    const itensConcluidosHoje = solicitacoes.filter(foiConcluidaHoje)
    const itensPorCategoria = itensConcluidosHoje.reduce(
      (grupos, item) => {
        const nomeCategoria = item.categoria || 'Outro'

        if (!grupos[nomeCategoria]) {
          grupos[nomeCategoria] = []
        }

        grupos[nomeCategoria].push(item.titulo)
        return grupos
      },
      {},
    )
    const categoriasOrdenadas = Object.keys(itensPorCategoria).sort(
      (categoriaA, categoriaB) => {
        const indiceA = categorias.indexOf(categoriaA)
        const indiceB = categorias.indexOf(categoriaB)
        return (
          (indiceA === -1 ? categorias.length : indiceA) -
          (indiceB === -1 ? categorias.length : indiceB)
        )
      },
    )
    const blocos = categoriasOrdenadas.flatMap((nomeCategoria) => [
      nomeCategoria,
      ...itensPorCategoria[nomeCategoria].map((item) => `• ${item}`),
      '',
    ])

    setMensagemResumo(
      itensConcluidosHoje.length
        ? [
            '✅ ATUALIZAÇÕES REALIZADAS NO SITE',
            '',
            ...blocos,
            'Todas as alterações acima já foram concluídas. ✅',
          ].join('\n')
        : '',
    )
    setResultadoCopia('')
    setMostrarResumo(true)
  }

  async function copiarResumo() {
    if (!mensagemResumo) {
      return
    }

    try {
      await navigator.clipboard.writeText(mensagemResumo)
      setResultadoCopia('Mensagem copiada.')
    } catch (error) {
      console.error(error)
      setResultadoCopia('Não foi possível copiar a mensagem.')
    }
  }

  if (!usuario) {
    return (
      <main className="login-page">
        <section className="login-card">
          <div className="marca">
            <div className="logo">S</div>

            <div>
              <strong>Sonho dos Móveis</strong>
              <span>Controle de alterações</span>
            </div>
          </div>

          <h1>{aguardandoCodigo ? 'Confirme seu e-mail' : 'Entrar no sistema'}</h1>

          <p className="login-descricao">
            {aguardandoCodigo
              ? `Digite o código enviado para ${emailVerificacao}.`
              : 'Acesso interno para gerenciamento das alterações do site.'}
          </p>

          <form onSubmit={aguardandoCodigo ? confirmarCodigoEmail : fazerLogin}>
            {aguardandoCodigo ? (
              <div className="campo">
                <label>Código de autenticação</label>
                <input
                  className="campo-codigo-email"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength="10"
                  pattern="[0-9]{6,10}"
                  value={codigoEmail}
                  onChange={(event) => setCodigoEmail(event.target.value.replace(/\D/g, '').slice(0, 10))}
                  required
                  autoFocus
                />
              </div>
            ) : <>
            <div className="campo">
              <label>E-mail</label>

              <input
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                required
              />
            </div>

            <div className="campo">
              <label>Senha</label>

              <input
                type="password"
                value={senha}
                onChange={(event) => setSenha(event.target.value)}
                required
              />
            </div>
            </>}

            {erroLogin && (
              <div className="mensagem-erro">
                {erroLogin}
              </div>
            )}

            <button
              className="botao-principal login-botao"
              disabled={carregandoLogin || segundosBloqueio > 0}
            >
              {carregandoLogin
                ? 'Validando...'
                : segundosBloqueio > 0
                  ? `Tente novamente em ${segundosBloqueio}s`
                  : aguardandoCodigo ? 'Confirmar código' : 'Entrar'}
            </button>
            {aguardandoCodigo && (
              <div className="acoes-codigo-email">
                <button type="button" onClick={reenviarCodigoEmail} disabled={carregandoLogin}>Reenviar código</button>
                <button type="button" onClick={() => { setAguardandoCodigo(false); setErroLogin('') }}>Voltar</button>
              </div>
            )}
          </form>

          <div className="acesso-restrito">
            Sistema interno • Acesso restrito
          </div>
        </section>
      </main>
    )
  }

  return (
    <div className="app">
      <header className="cabecalho-app">
        <div>
          <span className="empresa">SONHO DOS MÓVEIS</span>
          <h1>Controle de Alterações</h1>
          <p>
            Organize e acompanhe as solicitações do site.
          </p>
        </div>

        <div className="acoes-cabecalho">
          <button className="botao-info-usuario">
            <span>Conectado como</span>
            <strong>{perfilAtual?.nome || 'Carregando perfil...'}</strong>
          </button>

          <button
            className="botao-sair"
            onClick={sair}
          >
            Sair
          </button>

          <button
            className="botao-tema"
            onClick={alternarTema}
            title={tema === 'claro' ? 'Tema escuro' : 'Tema claro'}
            aria-label={tema === 'claro' ? 'Ativar tema escuro' : 'Ativar tema claro'}
          >
            {tema === 'claro' ? '🌙' : '☀️'}
          </button>
        </div>
      </header>

      {avisoMensal && (
        <div className="modal-overlay" role="presentation">
          <section className="modal-fechamento" role="dialog" aria-modal="true" aria-labelledby="titulo-fechamento">
            <span className="rotulo-admin">FECHAMENTO MENSAL</span>
            <h2 id="titulo-fechamento">Resumo de {new Date(`${avisoMensal.competencia}T12:00:00`).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })}</h2>
            <p>O mês foi encerrado e as tasks foram registradas no histórico.</p>
            <div className="resumo-fechamento-grid">
              <div><strong>{avisoMensal.total}</strong><span>Total</span></div>
              <div className="resumo-concluido"><strong>{avisoMensal.concluidas}</strong><span>Concluídas</span></div>
              <div className="resumo-pendente"><strong>{avisoMensal.nao_concluidas}</strong><span>Não concluídas</span></div>
            </div>
            <p className="nota-fechamento">As tasks não concluídas foram transferidas e precisam de novo prazo, justificativa e responsável.</p>
            <button className="botao-principal" onClick={confirmarAvisoMensal}>Entendi</button>
          </section>
        </div>
      )}

      <main className="conteudo">
        {perfilAtual && (
          <nav className="navegacao-painel" aria-label="Áreas do sistema">
            <button
              type="button"
              className={abaAtiva === 'solicitacoes' ? 'ativa' : ''}
              onClick={() => setAbaAtiva('solicitacoes')}
            >
              Solicitações
            </button>
            {perfilAtual.funcao === 'admin' ? (
              <>
              <button type="button" className={abaAtiva === 'concluidas_admin' ? 'ativa' : ''} onClick={() => setAbaAtiva('concluidas_admin')}>
                Concluídas
              </button>
              <button type="button" className={abaAtiva === 'admin' ? 'ativa' : ''} onClick={() => setAbaAtiva('admin')}>
                Administração
                {pedidosAdmin.length > 0 && <span className="contador-pedidos">{pedidosAdmin.length}</span>}
              </button>
              </>
            ) : (
              <>
                <button type="button" className={abaAtiva === 'minhas' ? 'ativa' : ''} onClick={() => setAbaAtiva('minhas')}>Minhas solicitações</button>
                <button type="button" className={abaAtiva === 'concluidas_mim' ? 'ativa' : ''} onClick={() => setAbaAtiva('concluidas_mim')}>Concluídas por mim</button>
                <button type="button" className={abaAtiva === 'concluidas_grupo' ? 'ativa' : ''} onClick={() => setAbaAtiva('concluidas_grupo')}>Concluídas do grupo</button>
              </>
            )}
          </nav>
        )}

        {perfilAtual?.funcao === 'admin' && abaAtiva === 'admin' && (
          <section className="painel-admin">
            <div className="cabecalho-admin">
              <div>
                <span className="rotulo-admin">ADMINISTRAÇÃO</span>
                <h2>Central administrativa</h2>
                <p>Gerencie acessos, auditoria e pedidos de exclusão.</p>
              </div>
            </div>

            <div className="abas-admin">
              <button className={secaoAdmin === 'exclusoes' ? 'ativa' : ''} onClick={() => setSecaoAdmin('exclusoes')}>Exclusões {pedidosAdmin.length > 0 && <span>{pedidosAdmin.length}</span>}</button>
              <button className={secaoAdmin === 'replanejamentos' ? 'ativa' : ''} onClick={() => { setSecaoAdmin('replanejamentos'); carregarReplanejamentos() }}>Replanejamentos {replanejamentos.length > 0 && <span>{replanejamentos.length}</span>}</button>
              <button className={secaoAdmin === 'historico' ? 'ativa' : ''} onClick={() => { setSecaoAdmin('historico'); carregarHistoricoMensal() }}>Histórico mensal</button>
              <button className={secaoAdmin === 'contas' ? 'ativa' : ''} onClick={() => setSecaoAdmin('contas')}>Contas</button>
              <button className={secaoAdmin === 'logs' ? 'ativa' : ''} onClick={() => setSecaoAdmin('logs')}>Atividades</button>
            </div>

            {erroAdmin && <div className="mensagem-erro">{erroAdmin}</div>}
            {mensagemAdmin && <div className="mensagem-sucesso-admin">{mensagemAdmin}</div>}

            {secaoAdmin === 'exclusoes' && (carregandoAdmin ? (
              <div className="estado-vazio">Carregando pedidos...</div>
            ) : pedidosAdmin.length === 0 ? (
              <div className="estado-vazio estado-admin-vazio">
                <strong>Nenhum pedido pendente</strong>
                <span>Novas solicitações de exclusão aparecerão aqui.</span>
              </div>
            ) : (
              <div className="lista-pedidos-admin">
                {pedidosAdmin.map((pedido) => (
                  <article className="pedido-admin" key={pedido.id}>
                    <div className="pedido-admin-conteudo">
                      <span className="tag tag-atrasada">Pendente</span>
                      <h3>{pedido.solicitacao_titulo}</h3>
                      <div className="metadados-pedido">
                        <span>
                          Solicitante:{' '}
                          <strong>
                            {pedido.solicitante_nome ||
                              `Conta ${pedido.solicitante_id?.slice(0, 8) ?? 'removida'}`}
                          </strong>
                        </span>
                        <span>
                          Solicitado em:{' '}
                          <strong>
                            {new Date(pedido.criado_em).toLocaleString(
                              'pt-BR',
                            )}
                          </strong>
                        </span>
                      </div>
                      {pedido.motivo && (
                        <p className="motivo-pedido">{pedido.motivo}</p>
                      )}
                    </div>

                    <div className="acoes-pedido-admin">
                      <button
                        type="button"
                        className="botao-recusar"
                        onClick={() => decidirPedido(pedido, 'recusado')}
                        disabled={decidindoPedidoId === pedido.id}
                      >
                        Recusar
                      </button>
                      <button
                        type="button"
                        className="botao-aprovar"
                        onClick={() => decidirPedido(pedido, 'aprovado')}
                        disabled={decidindoPedidoId === pedido.id}
                      >
                        {decidindoPedidoId === pedido.id
                          ? 'Processando...'
                          : 'Aprovar exclusão'}
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            ))}

            {secaoAdmin === 'contas' && (
              <div className="area-contas-admin">
                <form className="formulario-conta-admin" onSubmit={criarContaAdmin}>
                  <div className="titulo-bloco-admin">
                    <div><h3>Nova conta</h3><p>O usuário receberá acesso imediato com a senha definida.</p></div>
                  </div>
                  <div className="grade-conta-admin">
                    <label className="campo"><span>Nome</span><input value={novaConta.nome} onChange={(e) => setNovaConta({ ...novaConta, nome: e.target.value })} required /></label>
                    <label className="campo"><span>E-mail</span><input type="email" value={novaConta.email} onChange={(e) => setNovaConta({ ...novaConta, email: e.target.value })} required /></label>
                    <label className="campo"><span>Senha inicial</span><input type="password" value={novaConta.senha} onChange={(e) => setNovaConta({ ...novaConta, senha: e.target.value })} minLength="12" required /></label>
                    <button className="botao-principal" disabled={criandoConta}>{criandoConta ? 'Criando...' : 'Criar conta'}</button>
                  </div>
                  <small>Use 12 ou mais caracteres, incluindo maiúscula, minúscula, número e símbolo.</small>
                </form>

                <div className="titulo-lista-admin">
                  <div><h3>Contas cadastradas</h3><span>{contasAdmin.length} conta(s)</span></div>
                  <button className="botao-secundario" onClick={carregarContasAdmin} disabled={carregandoContas}>{carregandoContas ? 'Atualizando...' : 'Atualizar'}</button>
                </div>
                {carregandoContas ? <div className="estado-vazio">Carregando contas...</div> : (
                  <div className="lista-contas-admin">
                    {contasAdmin.map((conta) => (
                      <article className="conta-admin" key={conta.id}>
                        <div className="identidade-conta"><strong>{conta.nome || 'Sem nome'}</strong><span>{conta.email}</span></div>
                        <div className="dados-conta">
                          <span className={`status-conta ${conta.ativo ? 'ativo' : 'bloqueado'}`}>{conta.ativo ? 'Ativa' : 'Bloqueada'}</span>
                          <span>{conta.funcao === 'admin' ? 'Administrador' : 'Usuário'}</span>
                          <span>Último acesso: {conta.ultimo_acesso_em ? new Date(conta.ultimo_acesso_em).toLocaleString('pt-BR') : 'Nunca'}</span>
                        </div>
                        <div className="acoes-conta">
                          <button onClick={() => editarContaAdmin(conta)} disabled={acaoContaId === conta.id}>Editar</button>
                          <button onClick={() => redefinirSenhaConta(conta)} disabled={acaoContaId === conta.id}>Senha</button>
                          {conta.id !== usuario.id && <button onClick={() => alterarStatusConta(conta)} disabled={acaoContaId === conta.id}>{conta.ativo ? 'Bloquear' : 'Reativar'}</button>}
                          {conta.id !== usuario.id && <button className="acao-perigosa" onClick={() => excluirContaAdmin(conta)} disabled={acaoContaId === conta.id}>Excluir</button>}
                        </div>
                      </article>
                    ))}
                  </div>
                )}
              </div>
            )}

            {secaoAdmin === 'replanejamentos' && (
              <div className="area-replanejamentos">
                <div className="titulo-lista-admin">
                  <div><h3>Tasks transferidas para o mês atual</h3><span>Defina o prazo final e o novo responsável.</span></div>
                  <button className="botao-secundario" onClick={carregarReplanejamentos}>Atualizar</button>
                </div>
                {replanejamentos.length === 0 ? (
                  <div className="estado-vazio">Nenhuma task aguardando replanejamento.</div>
                ) : replanejamentos.map((item) => {
                  const task = solicitacoes.find((solicitacao) => solicitacao.id === item.solicitacao_id)
                  const dados = dadosReplanejamento[item.id] ?? {}
                  return (
                    <article className="replanejamento-card" key={item.id}>
                      <div className="replanejamento-info">
                        <span className="tag tag-atrasada">Aguardando decisão</span>
                        <h3>{task?.titulo || 'Task transferida'}</h3>
                        <p>{item.motivo || (item.status === 'aguardando_usuario' ? 'O responsável ainda precisa informar o motivo.' : 'Task anterior sem responsável.')}</p>
                        {item.prazo_sugerido && <small>Prazo sugerido: {formatarData(item.prazo_sugerido)}</small>}
                      </div>
                      <div className="form-replanejamento">
                        <label className="campo"><span>Motivo final</span><textarea rows="2" value={dados.motivo ?? item.motivo ?? ''} onChange={(e) => alterarDadosReplanejamento(item.id, 'motivo', e.target.value)} /></label>
                        <label className="campo"><span>Novo prazo</span><input type="date" value={dados.prazo ?? item.prazo_sugerido ?? ''} onChange={(e) => alterarDadosReplanejamento(item.id, 'prazo', e.target.value)} /></label>
                        <label className="campo"><span>Novo responsável</span><select value={dados.responsavelId ?? item.responsavel_sugerido_id ?? ''} onChange={(e) => alterarDadosReplanejamento(item.id, 'responsavelId', e.target.value)}><option value="">Sem responsável</option>{contasAdmin.filter((conta) => conta.ativo).map((conta) => <option value={conta.id} key={conta.id}>{conta.nome || conta.email}</option>)}</select></label>
                        <button className="botao-principal" disabled={salvandoReplanejamentoId === item.id || item.status === 'aguardando_usuario'} onClick={() => enviarReplanejamento(item, true)}>{item.status === 'aguardando_usuario' ? 'Aguardando responsável' : 'Aprovar replanejamento'}</button>
                      </div>
                    </article>
                  )
                })}
              </div>
            )}

            {secaoAdmin === 'historico' && (
              <div className="area-historico-mensal">
                <div className="titulo-lista-admin"><div><h3>Arquivo mensal de tasks</h3><span>{historicoMensal.length} registro(s) arquivado(s)</span></div><button className="botao-secundario" onClick={carregarHistoricoMensal}>Atualizar</button></div>
                {historicoMensal.length === 0 ? <div className="estado-vazio">O primeiro histórico aparecerá após o fechamento do mês.</div> : (
                  <div className="lista-historico-mensal">{historicoMensal.map((item) => <article className="historico-mensal-item" key={item.id}><div><span className={`tag status-${item.status}`}>{nomeStatus(item.status)}</span><h3>{item.titulo}</h3><p>{item.categoria} · {nomePrioridade(item.prioridade)}</p></div><div><strong>{new Date(`${item.competencia}T12:00:00`).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })}</strong><span>{item.responsavel_id ? perfisVisiveis.find((perfil) => perfil.user_id === item.responsavel_id)?.nome || 'Conta removida' : 'Sem responsável'}</span></div></article>)}</div>
                )}
              </div>
            )}

            {secaoAdmin === 'logs' && (
              <div className="area-logs-admin">
                <div className="titulo-lista-admin">
                  <div><h3>Atividades recentes</h3><span>Últimos 200 registros de auditoria</span></div>
                  <button className="botao-secundario" onClick={carregarLogsAdmin} disabled={carregandoLogs}>{carregandoLogs ? 'Atualizando...' : 'Atualizar'}</button>
                </div>
                {carregandoLogs ? <div className="estado-vazio">Carregando atividades...</div> : logsAdmin.length === 0 ? <div className="estado-vazio">Nenhuma atividade registrada.</div> : (
                  <div className="lista-logs-admin">
                    {logsAdmin.map((log) => {
                      const contaAtora = contasAdmin.find((conta) => conta.id === log.ator_id)
                      const titulo = log.detalhes?.novo?.titulo || log.detalhes?.email || log.entidade_id
                      return <article className="log-admin" key={log.id}>
                        <span className="marcador-log" />
                        <div><strong>{log.acao.replaceAll('_', ' ')}</strong><p>{contaAtora?.email || 'Conta removida ou sistema'}{titulo ? ` · ${titulo}` : ''}</p></div>
                        <time>{new Date(log.criado_em).toLocaleString('pt-BR')}</time>
                      </article>
                    })}
                  </div>
                )}
              </div>
            )}
          </section>
        )}

        {perfilAtual?.funcao !== 'admin' && replanejamentos.some((item) => item.status === 'aguardando_usuario') && (
          <section className="painel-replanejamento-usuario">
            <div className="titulo-bloco-admin"><h2>Tasks transferidas do mês anterior</h2><p>Informe por que não foram concluídas e sugira o novo prazo e responsável. O administrador será avisado.</p></div>
            {replanejamentos.filter((item) => item.status === 'aguardando_usuario').map((item) => {
              const task = solicitacoes.find((solicitacao) => solicitacao.id === item.solicitacao_id)
              const dados = dadosReplanejamento[item.id] ?? {}
              return <article className="replanejamento-card" key={item.id}>
                <div className="replanejamento-info"><span className="tag tag-atrasada">Ação necessária</span><h3>{task?.titulo || 'Task transferida'}</h3></div>
                <div className="form-replanejamento">
                  <label className="campo"><span>Motivo da não conclusão</span><textarea rows="2" required value={dados.motivo ?? ''} onChange={(e) => alterarDadosReplanejamento(item.id, 'motivo', e.target.value)} /></label>
                  <label className="campo"><span>Novo prazo sugerido</span><input type="date" required value={dados.prazo ?? ''} onChange={(e) => alterarDadosReplanejamento(item.id, 'prazo', e.target.value)} /></label>
                  <label className="campo"><span>Responsável sugerido</span><select value={dados.responsavelId ?? ''} onChange={(e) => alterarDadosReplanejamento(item.id, 'responsavelId', e.target.value)}><option value="">Sem sugestão</option>{perfisVisiveis.filter((perfil) => perfil.funcao !== 'admin').map((perfil) => <option value={perfil.user_id} key={perfil.user_id}>{perfil.nome || 'Usuário'}</option>)}</select></label>
                  <button className="botao-principal" disabled={salvandoReplanejamentoId === item.id || !dados.motivo?.trim() || !dados.prazo} onClick={() => enviarReplanejamento(item)}>Enviar ao administrador</button>
                </div>
              </article>
            })}
          </section>
        )}

        <div hidden={perfilAtual?.funcao === 'admin' && abaAtiva === 'admin'}>
        <section className="cards">
          <button
            type="button"
            className="card-estatistica"
            onClick={() => aplicarFiltroRapido('pendentes')}
            aria-pressed={filtroRapido === 'pendentes'}
          >
            <span>Pendentes</span>
            <strong>{pendentes}</strong>
          </button>

          <button
            type="button"
            className="card-estatistica"
            onClick={() => aplicarFiltroRapido('em_andamento')}
            aria-pressed={filtroRapido === 'em_andamento'}
          >
            <span>Em andamento</span>
            <strong>{emAndamento}</strong>
          </button>

          <button
            type="button"
            className="card-estatistica"
            onClick={() => aplicarFiltroRapido('concluidas')}
            aria-pressed={filtroRapido === 'concluidas'}
          >
            <span>Concluídas</span>
            <strong>{concluidas}</strong>
          </button>

          <button
            type="button"
            className="card-estatistica urgente"
            onClick={() => aplicarFiltroRapido('urgentes')}
            aria-pressed={filtroRapido === 'urgentes'}
          >
            <span>Urgentes</span>
            <strong>{urgentes}</strong>
          </button>

          <button
            type="button"
            className="card-estatistica atrasada"
            onClick={() => aplicarFiltroRapido('atrasadas')}
            aria-pressed={filtroRapido === 'atrasadas'}
          >
            <span>Atrasadas</span>
            <strong>{atrasadas}</strong>
          </button>

          <button
            type="button"
            className="card-estatistica concluidas-hoje"
            onClick={() => aplicarFiltroRapido('concluidas_hoje')}
            aria-pressed={filtroRapido === 'concluidas_hoje'}
          >
            <span>Concluídas hoje</span>
            <strong>{concluidasHoje}</strong>
          </button>
        </section>

        <section className="barra-acoes">
          <div>
            <h2>Solicitações</h2>

            <p>
              {filtrosAtivos &&
                `${solicitacoesVisiveis.length} de `}
              {solicitacoes.length} solicitação
              {solicitacoes.length !== 1 ? 'ões' : ''} cadastrada
              {solicitacoes.length !== 1 ? 's' : ''}
            </p>
          </div>

          <div className="ferramentas-lista">
            <input
              className="campo-pesquisa"
              type="search"
              value={pesquisa}
              onChange={(event) => setPesquisa(event.target.value)}
              placeholder="Pesquisar solicitações..."
              aria-label="Pesquisar solicitações"
            />

            <button
              type="button"
              className="botao-secundario botao-resumo"
              onClick={gerarResumo}
            >
              Gerar resumo
            </button>

            <button
              className="botao-principal"
              onClick={() =>
                setMostrarFormulario(!mostrarFormulario)
              }
            >
              {mostrarFormulario
                ? 'Cancelar'
                : '+ Nova solicitação'}
            </button>
          </div>
        </section>

        <section className="barra-filtros" aria-label="Filtros da lista">
          <label>
            <span>Status</span>
            <select
              value={filtroStatus}
              onChange={(event) => {
                setFiltroStatus(event.target.value)
                setFiltroRapido(null)
              }}
            >
              <option value="todos">Todos</option>
              <option value="pendente">Pendentes</option>
              <option value="em_andamento">Em andamento</option>
              <option value="concluida">Concluídas</option>
            </select>
          </label>

          <fieldset className="filtro-prioridade">
            <legend>Prioridade</legend>
            <div className="opcoes-prioridade">
              {[
                ['todas', 'Todas'],
                ['urgente', 'Urgente'],
                ['alta', 'Alta'],
                ['media', 'Média'],
                ['baixa', 'Baixa'],
              ].map(([valor, texto]) => (
                <button
                  type="button"
                  className={`opcao-prioridade opcao-${valor}`}
                  key={valor}
                  onClick={() => {
                    setFiltroPrioridade(valor)
                    setFiltroRapido(null)
                  }}
                  aria-pressed={filtroPrioridade === valor}
                >
                  {texto}
                </button>
              ))}
            </div>
          </fieldset>

          <label>
            <span>Categoria</span>
            <select
              value={filtroCategoria}
              onChange={(event) => {
                setFiltroCategoria(event.target.value)
                setFiltroRapido(null)
              }}
            >
              <option value="todas">Todas as categorias</option>
              {categorias.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </label>

          {(filtroStatus !== 'todos' ||
            filtroPrioridade !== 'todas' ||
            filtroCategoria !== 'todas' ||
            filtroRapido) && (
            <button
              type="button"
              className="botao-limpar-filtros"
              onClick={limparFiltros}
            >
              Limpar filtros
            </button>
          )}
        </section>

        {mostrarResumo && (
          <section className="resumo-card">
            <div className="resumo-cabecalho">
              <div>
                <h2>Resumo de hoje</h2>
                <p>{concluidasHoje} concluída{concluidasHoje !== 1 ? 's' : ''}</p>
              </div>

              <button
                type="button"
                className="botao-fechar-resumo"
                onClick={() => setMostrarResumo(false)}
                aria-label="Fechar resumo"
                title="Fechar"
              >
                ×
              </button>
            </div>

            {mensagemResumo ? (
              <>
                <textarea
                  className="texto-resumo"
                  value={mensagemResumo}
                  readOnly
                  aria-label="Mensagem de resumo"
                />

                <div className="acoes-resumo">
                  {resultadoCopia && (
                    <span className="resultado-copia">
                      {resultadoCopia}
                    </span>
                  )}
                  <button
                    type="button"
                    className="botao-principal"
                    onClick={copiarResumo}
                  >
                    Copiar mensagem
                  </button>
                </div>
              </>
            ) : (
              <div className="resumo-vazio">
                Nenhuma solicitação foi concluída hoje.
              </div>
            )}
          </section>
        )}

        {mostrarFormulario && (
          <section className="formulario-card">
            <div className="formulario-titulo">
              <div>
                <h2>Nova solicitação</h2>
                <p>
                  Registre uma nova alteração que precisa ser feita no site.
                </p>
              </div>
            </div>

            <form onSubmit={criarSolicitacao}>
              <div className="campo">
                <label>Título *</label>

                <input
                  type="text"
                  value={titulo}
                  onChange={(event) =>
                    setTitulo(event.target.value)
                  }
                  placeholder="Ex.: Alterar foto do Guarda-Roupa Madrid"
                  required
                />
              </div>

              <div className="campo">
                <label>Descrição</label>

                <textarea
                  value={descricao}
                  onChange={(event) =>
                    setDescricao(event.target.value)
                  }
                  rows="4"
                  placeholder="Descreva o que precisa ser alterado no site"
                />
              </div>

              <div className="grade-formulario">
                <div className="campo">
                  <label>Categoria</label>

                  <select
                    value={categoria}
                    onChange={(event) =>
                      setCategoria(event.target.value)
                    }
                  >
                    {categorias.map((item) => (
                      <option
                        key={item}
                        value={item}
                      >
                        {item}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="campo">
                  <label>Prioridade</label>

                  <select
                    value={prioridade}
                    onChange={(event) =>
                      setPrioridade(event.target.value)
                    }
                  >
                    <option value="urgente">
                      Urgente
                    </option>

                    <option value="alta">
                      Alta
                    </option>

                    <option value="media">
                      Média
                    </option>

                    <option value="baixa">
                      Baixa
                    </option>
                  </select>
                </div>

                <div className="campo">
                  <label>Prazo</label>

                  <input
                    type="date"
                    value={prazo}
                    onChange={(event) =>
                      setPrazo(event.target.value)
                    }
                  />
                </div>
              </div>

              <div className="grade-formulario-complementar">
                <div className="campo">
                  <label>Código do produto</label>

                  <input
                    type="text"
                    value={codigoProduto}
                    onChange={(event) =>
                      setCodigoProduto(event.target.value)
                    }
                    placeholder="Ex.: 12345"
                  />
                </div>

                <div className="campo">
                  <label>Link de referência</label>

                  <input
                    type="url"
                    value={urlReferencia}
                    onChange={(event) =>
                      setUrlReferencia(event.target.value)
                    }
                    placeholder="https://"
                  />
                </div>
              </div>

              <div className="campo">
                <label>Observações</label>

                <textarea
                  value={observacoes}
                  onChange={(event) =>
                    setObservacoes(event.target.value)
                  }
                  rows="3"
                  placeholder="Informações adicionais para esta solicitação"
                />
              </div>

              <div className="acoes-formulario">
                <button
                  type="button"
                  className="botao-secundario"
                  onClick={() =>
                    setMostrarFormulario(false)
                  }
                >
                  Cancelar
                </button>

                <button
                  type="submit"
                  className="botao-principal"
                  disabled={salvando}
                >
                  {salvando
                    ? 'Salvando...'
                    : 'Salvar solicitação'}
                </button>
              </div>
            </form>
          </section>
        )}

        {erroBanco && (
          <div className="mensagem-erro">
            {erroBanco}
          </div>
        )}

        <section className="lista-card">
          {carregando ? (
            <div className="estado-vazio">
              Carregando solicitações...
            </div>
          ) : solicitacoes.length === 0 ? (
            <div className="estado-vazio">
              <strong>Nenhuma solicitação cadastrada</strong>
              <span>
                Clique em “Nova solicitação” para começar.
              </span>
            </div>
          ) : solicitacoesVisiveis.length === 0 ? (
            <div className="estado-vazio">
              <strong>Nenhuma solicitação encontrada</strong>
              <span>Ajuste a pesquisa ou os filtros selecionados.</span>
            </div>
          ) : (
            <div className="lista">
              {solicitacoesVisiveis.map((solicitacao) => (
                <article
                  className={`solicitacao prioridade-card-${solicitacao.prioridade} ${perfilAtual?.funcao !== 'admin' ? 'solicitacao-consultavel' : ''}`}
                  key={solicitacao.id}
                  onClick={perfilAtual?.funcao !== 'admin' ? () => setSolicitacaoExpandidaId((id) => id === solicitacao.id ? null : solicitacao.id) : undefined}
                  onKeyDown={perfilAtual?.funcao !== 'admin' ? (event) => {
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault()
                      setSolicitacaoExpandidaId((id) => id === solicitacao.id ? null : solicitacao.id)
                    }
                  } : undefined}
                  role={perfilAtual?.funcao !== 'admin' ? 'button' : undefined}
                  tabIndex={perfilAtual?.funcao !== 'admin' ? 0 : undefined}
                  aria-expanded={perfilAtual?.funcao !== 'admin' ? solicitacaoExpandidaId === solicitacao.id : undefined}
                >
                  <div className="solicitacao-conteudo">
                    <div className="tags">
                      <span
                        className={`tag prioridade-${solicitacao.prioridade}`}
                      >
                        {nomePrioridade(
                          solicitacao.prioridade,
                        )}
                      </span>

                      <span
                        className={`tag status-${solicitacao.status}`}
                      >
                        {nomeStatus(
                          solicitacao.status,
                        )}
                      </span>

                      {estaAtrasada(solicitacao) && (
                        <span className="tag tag-atrasada">
                          Atrasada
                        </span>
                      )}

                      {obterAvisoPrazo(solicitacao) && (
                        <span
                          className={`tag ${obterAvisoPrazo(solicitacao).classe}`}
                        >
                          {obterAvisoPrazo(solicitacao).texto}
                        </span>
                      )}
                    </div>

                    <h3>
                      {solicitacao.titulo}
                    </h3>

                    <div className="detalhes">
                      <span>
                        {solicitacao.categoria}
                      </span>

                      {solicitacao.prazo && (
                        <span
                          className={
                            estaAtrasada(solicitacao)
                              ? 'prazo-atrasado'
                              : undefined
                          }
                        >
                          Prazo:{' '}
                          {formatarData(
                            solicitacao.prazo,
                          )}
                        </span>
                      )}
                      <span className="responsavel-solicitacao">
                        Responsável: {solicitacao.responsavel_id
                          ? perfisVisiveis.find((perfil) => perfil.user_id === solicitacao.responsavel_id)?.nome || 'Usuário atribuído'
                          : 'Não atribuído'}
                      </span>
                      {solicitacao.status === 'concluida' && (
                        <>
                          <span>Concluída por: {perfisVisiveis.find((perfil) => perfil.user_id === solicitacao.concluido_por)?.nome || 'Usuário'}</span>
                          <span>Tempo de execução: {formatarDuracao(solicitacao)}</span>
                        </>
                      )}
                    </div>
                  </div>
                  {perfilAtual?.funcao === 'admin' && (
                  <div className="solicitacao-acoes">
                    <button
                      className="botao-editar"
                      onClick={() =>
                        editandoId === solicitacao.id
                          ? cancelarEdicao()
                          : iniciarEdicao(solicitacao)
                      }
                      disabled={salvandoEdicao}
                    >
                      {editandoId === solicitacao.id
                        ? 'Fechar edição'
                        : 'Editar'}
                    </button>

                    <button className="botao-excluir" onClick={() => excluirSolicitacaoAdmin(solicitacao)} disabled={solicitandoExclusaoId === solicitacao.id}>
                      {solicitandoExclusaoId === solicitacao.id ? 'Excluindo...' : 'Excluir'}
                    </button>

                    <label className="controle-status controle-responsavel">
                      <span>Responsável</span>
                      <select value={solicitacao.responsavel_id || ''} onChange={(event) => atribuirSolicitacao(solicitacao.id, event.target.value)} disabled={atribuindoId === solicitacao.id}>
                        <option value="">Sem responsável</option>
                        {contasAdmin.filter((conta) => conta.ativo).map((conta) => <option value={conta.id} key={conta.id}>{conta.nome || conta.email}</option>)}
                      </select>
                    </label>

                    <label className="controle-status">
                      <span>Status</span>
                      <select
                        value={solicitacao.status}
                        onChange={(event) =>
                          mudarStatus(
                            solicitacao.id,
                            event.target.value,
                          )
                        }
                        disabled={
                          atualizandoStatusId === solicitacao.id
                        }
                        aria-label={`Status de ${solicitacao.titulo}`}
                      >
                        <option value="pendente">Pendente</option>
                        <option value="em_andamento">
                          Em andamento
                        </option>
                        <option value="concluida">Concluída</option>
                      </select>
                    </label>

                    {solicitacao.status !== 'concluida' && (
                      <button
                        className="botao-concluir"
                        onClick={() =>
                          mudarStatus(solicitacao.id, 'concluida')
                        }
                        disabled={
                          atualizandoStatusId === solicitacao.id
                        }
                        title="Marcar como concluída"
                      >
                        {atualizandoStatusId === solicitacao.id
                          ? 'Salvando...'
                          : 'Concluir'}
                      </button>
                    )}

                    {solicitacao.status === 'concluida' &&
                      atualizandoStatusId === solicitacao.id && (
                        <span className="status-salvando">
                          Salvando...
                        </span>
                      )}
                  </div>
                  )}

                  {perfilAtual?.funcao !== 'admin' && solicitacao.responsavel_id === usuario.id && (
                    <div className="acoes-task-atribuida" onClick={(event) => event.stopPropagation()}>
                      {solicitacao.status === 'pendente' && (
                        <button className="botao-principal" onClick={() => mudarStatusTaskAtribuida(solicitacao, 'em_andamento')} disabled={atualizandoStatusId === solicitacao.id}>
                          {atualizandoStatusId === solicitacao.id ? 'Salvando...' : 'Iniciar tarefa'}
                        </button>
                      )}
                      {solicitacao.status === 'em_andamento' && (
                        <button className="botao-concluir" onClick={() => mudarStatusTaskAtribuida(solicitacao, 'concluida')} disabled={atualizandoStatusId === solicitacao.id}>
                          {atualizandoStatusId === solicitacao.id ? 'Salvando...' : 'Concluir tarefa'}
                        </button>
                      )}
                      <button className={`botao-excluir ${possuiPedidoExclusaoPendente(solicitacao.id) ? 'pendente' : ''}`} onClick={() => solicitarExclusao(solicitacao)} disabled={solicitandoExclusaoId === solicitacao.id || possuiPedidoExclusaoPendente(solicitacao.id)}>
                        {possuiPedidoExclusaoPendente(solicitacao.id) ? 'Exclusão pendente' : 'Solicitar exclusão'}
                      </button>
                    </div>
                  )}

                  {perfilAtual?.funcao !== 'admin' && solicitacaoExpandidaId === solicitacao.id && (
                    <div className="detalhes-completos-solicitacao">
                      <div><span>Descrição</span><p>{solicitacao.descricao || 'Nenhuma descrição informada.'}</p></div>
                      <div className="grade-detalhes-completos">
                        <div><span>Código do produto</span><strong>{solicitacao.codigo_produto || 'Não informado'}</strong></div>
                        <div><span>Responsável</span><strong>{solicitacao.responsavel_id ? perfisVisiveis.find((perfil) => perfil.user_id === solicitacao.responsavel_id)?.nome || 'Usuário atribuído' : 'Não atribuído'}</strong></div>
                        {solicitacao.status === 'concluida' && <div><span>Concluída por</span><strong>{perfisVisiveis.find((perfil) => perfil.user_id === solicitacao.concluido_por)?.nome || 'Usuário'}</strong></div>}
                        {solicitacao.status === 'concluida' && <div><span>Tempo de execução</span><strong>{formatarDuracao(solicitacao)}</strong></div>}
                      </div>
                      {solicitacao.observacoes && <div><span>Observações</span><p>{solicitacao.observacoes}</p></div>}
                      {solicitacao.url_referencia && <a href={solicitacao.url_referencia} target="_blank" rel="noreferrer" onClick={(event) => event.stopPropagation()}>Abrir link de referência</a>}
                    </div>
                  )}

                  {perfilAtual?.funcao === 'admin' && editandoId === solicitacao.id && dadosEdicao && (
                    <form
                      className="formulario-edicao"
                      onSubmit={salvarEdicao}
                    >
                      <div className="campo campo-edicao-titulo">
                        <label>Título *</label>
                        <input
                          type="text"
                          value={dadosEdicao.titulo}
                          onChange={(event) =>
                            alterarCampoEdicao(
                              'titulo',
                              event.target.value,
                            )
                          }
                          required
                        />
                      </div>

                      <div className="campo campo-edicao-descricao">
                        <label>Descrição</label>
                        <textarea
                          value={dadosEdicao.descricao}
                          onChange={(event) =>
                            alterarCampoEdicao(
                              'descricao',
                              event.target.value,
                            )
                          }
                          rows="3"
                        />
                      </div>

                      <div className="campo">
                        <label>Categoria</label>
                        <select
                          value={dadosEdicao.categoria}
                          onChange={(event) =>
                            alterarCampoEdicao(
                              'categoria',
                              event.target.value,
                            )
                          }
                        >
                          {categorias.map((item) => (
                            <option key={item} value={item}>
                              {item}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="campo">
                        <label>Prioridade</label>
                        <select
                          value={dadosEdicao.prioridade}
                          onChange={(event) =>
                            alterarCampoEdicao(
                              'prioridade',
                              event.target.value,
                            )
                          }
                        >
                          <option value="urgente">Urgente</option>
                          <option value="alta">Alta</option>
                          <option value="media">Média</option>
                          <option value="baixa">Baixa</option>
                        </select>
                      </div>

                      <div className="campo">
                        <label>Prazo</label>
                        <input
                          type="date"
                          value={dadosEdicao.prazo}
                          onChange={(event) =>
                            alterarCampoEdicao(
                              'prazo',
                              event.target.value,
                            )
                          }
                        />
                      </div>

                      <div className="campo">
                        <label>Código do produto</label>
                        <input
                          type="text"
                          value={dadosEdicao.codigo_produto}
                          onChange={(event) =>
                            alterarCampoEdicao(
                              'codigo_produto',
                              event.target.value,
                            )
                          }
                        />
                      </div>

                      <div className="campo campo-edicao-link">
                        <label>Link de referência</label>
                        <input
                          type="url"
                          value={dadosEdicao.url_referencia}
                          onChange={(event) =>
                            alterarCampoEdicao(
                              'url_referencia',
                              event.target.value,
                            )
                          }
                          placeholder="https://"
                        />
                      </div>

                      <div className="campo campo-edicao-observacoes">
                        <label>Observações</label>
                        <textarea
                          value={dadosEdicao.observacoes}
                          onChange={(event) =>
                            alterarCampoEdicao(
                              'observacoes',
                              event.target.value,
                            )
                          }
                          rows="3"
                        />
                      </div>

                      <div className="acoes-edicao">
                        <button
                          type="button"
                          className="botao-secundario"
                          onClick={cancelarEdicao}
                          disabled={salvandoEdicao}
                        >
                          Cancelar
                        </button>
                        <button
                          type="submit"
                          className="botao-principal"
                          disabled={salvandoEdicao}
                        >
                          {salvandoEdicao
                            ? 'Salvando...'
                            : 'Salvar alterações'}
                        </button>
                      </div>
                    </form>
                  )}
                </article>
              ))}
            </div>
          )}
        </section>
        </div>
      </main>
    </div>
  )
}

export default App
