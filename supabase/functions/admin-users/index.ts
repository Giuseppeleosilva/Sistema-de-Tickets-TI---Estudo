import { createClient } from 'npm:@supabase/supabase-js@2'

const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? ''
const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? ''
const supabaseServiceRoleKey =
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
const allowedOrigin = Deno.env.get('ALLOWED_ORIGIN') ?? '*'

const corsHeaders = {
  'Access-Control-Allow-Origin': allowedOrigin,
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

function responder(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders,
      'Content-Type': 'application/json; charset=utf-8',
    },
  })
}

function validarSenha(senha: unknown) {
  return (
    typeof senha === 'string' &&
    senha.length >= 12 &&
    /[a-z]/.test(senha) &&
    /[A-Z]/.test(senha) &&
    /\d/.test(senha) &&
    /[^A-Za-z0-9]/.test(senha)
  )
}

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  if (request.method !== 'POST') {
    return responder({ error: 'Método não permitido.' }, 405)
  }

  if (!supabaseUrl || !supabaseAnonKey || !supabaseServiceRoleKey) {
    return responder({ error: 'Configuração segura indisponível.' }, 500)
  }

  const authorization = request.headers.get('Authorization')

  if (!authorization?.startsWith('Bearer ')) {
    return responder({ error: 'Sessão ausente.' }, 401)
  }

  const token = authorization.slice('Bearer '.length)
  const adminClient = createClient(supabaseUrl, supabaseServiceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  })

  const { data: dadosClaims, error: erroUsuario } =
    await adminClient.auth.getClaims(token)
  const usuarioAtualId = String(dadosClaims?.claims?.sub ?? '')
  const sessaoAtualId = String(dadosClaims?.claims?.session_id ?? '')

  if (erroUsuario || !usuarioAtualId || !sessaoAtualId) {
    return responder({ error: 'Sessão inválida ou expirada.' }, 401)
  }

  const { data: perfilAdministrador, error: erroPermissao } = await adminClient
    .from('perfis')
    .select('funcao, ativo')
    .eq('user_id', usuarioAtualId)
    .single()

  if (
    erroPermissao ||
    perfilAdministrador?.funcao !== 'admin' ||
    perfilAdministrador?.ativo !== true
  ) {
    return responder({ error: 'Acesso restrito ao administrador.' }, 403)
  }

  const { data: sessaoAutorizada } = await adminClient
    .from('sessoes_autorizadas')
    .select('session_id')
    .eq('session_id', sessaoAtualId)
    .eq('user_id', usuarioAtualId)
    .gt('expira_em', new Date().toISOString())
    .maybeSingle()

  if (!sessaoAutorizada) {
    return responder({ error: 'Dispositivo não autorizado ou expirado.' }, 401)
  }

  let payload: Record<string, unknown>

  try {
    payload = await request.json()
  } catch {
    return responder({ error: 'Corpo da requisição inválido.' }, 400)
  }

  const acao = payload.action

  async function registrarLog(
    nomeAcao: string,
    usuarioAlvoId: string | null,
    detalhes: Record<string, unknown>,
  ) {
    const { error } = await adminClient.from('logs_atividade').insert({
      ator_id: usuarioAtualId,
      acao: nomeAcao,
      entidade: 'usuario',
      entidade_id: usuarioAlvoId,
      detalhes,
    })

    if (error) {
      console.error('Falha ao registrar log administrativo:', error)
    }
  }

  try {
    if (acao === 'list_users') {
      const { data, error } = await adminClient.auth.admin.listUsers({
        page: 1,
        perPage: 1000,
      })

      if (error) {
        throw error
      }

      const { data: perfis, error: erroPerfis } = await adminClient
        .from('perfis')
        .select('user_id, nome, funcao, ativo, criado_em')

      if (erroPerfis) {
        throw erroPerfis
      }

      const perfisPorId = new Map(
        (perfis ?? []).map((perfil) => [perfil.user_id, perfil]),
      )
      const usuarios = data.users.map((usuario) => {
        const perfil = perfisPorId.get(usuario.id)

        return {
          id: usuario.id,
          email: usuario.email,
          nome: perfil?.nome ?? usuario.user_metadata?.nome ?? '',
          funcao: perfil?.funcao ?? 'usuario',
          ativo: perfil?.ativo ?? true,
          email_confirmado_em: usuario.email_confirmed_at,
          ultimo_acesso_em: usuario.last_sign_in_at,
          criado_em: usuario.created_at,
          banido_ate: usuario.banned_until,
        }
      })

      return responder({ users: usuarios })
    }

    if (acao === 'create_user') {
      const email = String(payload.email ?? '').trim().toLowerCase()
      const nome = String(payload.nome ?? '').trim()
      const senha = payload.password

      if (!email || !email.includes('@')) {
        return responder({ error: 'E-mail inválido.' }, 400)
      }

      if (!validarSenha(senha)) {
        return responder(
          {
            error:
              'A senha deve ter ao menos 12 caracteres, com maiúscula, minúscula, número e símbolo.',
          },
          400,
        )
      }

      const { data, error } = await adminClient.auth.admin.createUser({
        email,
        password: senha as string,
        email_confirm: true,
        user_metadata: { nome },
      })

      if (error) {
        throw error
      }

      await adminClient
        .from('perfis')
        .update({ nome, funcao: 'usuario', ativo: true })
        .eq('user_id', data.user.id)

      await registrarLog('usuario_criado', data.user.id, { email, nome })
      return responder({ userId: data.user.id }, 201)
    }

    const usuarioAlvoId = String(payload.userId ?? '')

    if (!usuarioAlvoId) {
      return responder({ error: 'Usuário não informado.' }, 400)
    }

    if (
      usuarioAlvoId === usuarioAtualId &&
      (acao === 'set_active' || acao === 'delete_user')
    ) {
      return responder(
        { error: 'O administrador não pode desativar ou excluir a própria conta.' },
        400,
      )
    }

    if (acao === 'set_active') {
      const ativo = payload.active === true
      const { error } = await adminClient.auth.admin.updateUserById(
        usuarioAlvoId,
        { ban_duration: ativo ? 'none' : '876000h' },
      )

      if (error) {
        throw error
      }

      const { error: erroPerfil } = await adminClient
        .from('perfis')
        .update({ ativo, atualizado_em: new Date().toISOString() })
        .eq('user_id', usuarioAlvoId)

      if (erroPerfil) {
        throw erroPerfil
      }

      if (!ativo) {
        await adminClient.from('dispositivos_confiaveis').delete().eq('user_id', usuarioAlvoId)
        await adminClient.from('sessoes_autorizadas').delete().eq('user_id', usuarioAlvoId)
      }

      await registrarLog(
        ativo ? 'usuario_reativado' : 'usuario_desativado',
        usuarioAlvoId,
        {},
      )
      return responder({ success: true })
    }

    if (acao === 'update_user') {
      const email = String(payload.email ?? '').trim().toLowerCase()
      const nome = String(payload.nome ?? '').trim()

      if (!nome) {
        return responder({ error: 'Nome não informado.' }, 400)
      }
      if (!email || !email.includes('@')) {
        return responder({ error: 'E-mail inválido.' }, 400)
      }

      const { error } = await adminClient.auth.admin.updateUserById(
        usuarioAlvoId,
        { email, user_metadata: { nome } },
      )
      if (error) throw error

      const { error: erroPerfil } = await adminClient
        .from('perfis')
        .update({ nome, atualizado_em: new Date().toISOString() })
        .eq('user_id', usuarioAlvoId)
      if (erroPerfil) throw erroPerfil

      await adminClient.from('dispositivos_confiaveis').delete().eq('user_id', usuarioAlvoId)
      await adminClient.from('sessoes_autorizadas').delete().eq('user_id', usuarioAlvoId)

      await registrarLog('usuario_atualizado', usuarioAlvoId, { email, nome })
      return responder({ success: true })
    }

    if (acao === 'set_password') {
      const senha = payload.password

      if (!validarSenha(senha)) {
        return responder(
          {
            error:
              'A senha deve ter ao menos 12 caracteres, com maiúscula, minúscula, número e símbolo.',
          },
          400,
        )
      }

      const { error } = await adminClient.auth.admin.updateUserById(
        usuarioAlvoId,
        { password: senha as string },
      )

      if (error) {
        throw error
      }

      await adminClient.from('dispositivos_confiaveis').delete().eq('user_id', usuarioAlvoId)
      await adminClient.from('sessoes_autorizadas').delete().eq('user_id', usuarioAlvoId)

      await registrarLog('senha_redefinida_pelo_admin', usuarioAlvoId, {})
      return responder({ success: true })
    }

    if (acao === 'delete_user') {
      const { data: usuarioAlvo, error: erroBusca } =
        await adminClient.auth.admin.getUserById(usuarioAlvoId)

      if (erroBusca) {
        throw erroBusca
      }

      await registrarLog('usuario_excluido', usuarioAlvoId, {
        email: usuarioAlvo.user.email,
      })

      const { error } = await adminClient.auth.admin.deleteUser(
        usuarioAlvoId,
        false,
      )

      if (error) {
        throw error
      }

      return responder({ success: true })
    }

    return responder({ error: 'Ação administrativa desconhecida.' }, 400)
  } catch (error) {
    console.error(error)
    const message = error instanceof Error ? error.message : 'Erro interno.'
    return responder({ error: message }, 500)
  }
})
