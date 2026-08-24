begin;

-- Permite que o usuario responsavel pela tarefa prepare o pedido de exclusao.
-- A politica RLS continua validando que somente o responsavel ativo pode inserir.
create or replace function public.preparar_pedido_exclusao()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  titulo_encontrado text;
begin
  select titulo into titulo_encontrado
  from public.solicitacoes
  where id = new.solicitacao_id
    and responsavel_id = auth.uid();

  if titulo_encontrado is null then
    raise exception 'Solicitacao inexistente ou sem permissao para solicitar exclusao.';
  end if;

  new.solicitante_id := auth.uid();
  new.solicitacao_titulo := titulo_encontrado;
  new.status := 'pendente';
  new.administrador_id := null;
  new.observacao_administrador := null;
  new.decidido_em := null;
  new.criado_em := now();

  return new;
end;
$$;

-- A exclusao direta administrativa nao deve fabricar um pedido sujeito a RLS.
-- Esta RPC valida o papel no servidor, resolve eventual pedido pendente e audita.
create or replace function public.excluir_solicitacao_admin(
  alvo_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  solicitacao public.solicitacoes%rowtype;
  pedido public.pedidos_exclusao%rowtype;
begin
  if not public.usuario_e_admin() then
    raise exception 'Apenas administradores podem excluir solicitacoes diretamente.';
  end if;

  select * into solicitacao
  from public.solicitacoes
  where id = alvo_id
  for update;

  if solicitacao.id is null then
    raise exception 'Solicitacao inexistente.';
  end if;

  select * into pedido
  from public.pedidos_exclusao
  where solicitacao_id = alvo_id
    and status = 'pendente'
  order by criado_em
  limit 1
  for update;

  delete from public.solicitacoes
  where id = alvo_id;

  if pedido.id is not null then
    update public.pedidos_exclusao
    set
      status = 'aprovado',
      administrador_id = auth.uid(),
      observacao_administrador = 'Exclusao direta realizada pelo administrador.',
      decidido_em = now()
    where id = pedido.id;
  end if;

  insert into public.logs_atividade (
    ator_id,
    acao,
    entidade,
    entidade_id,
    detalhes
  ) values (
    auth.uid(),
    case when pedido.id is null
      then 'solicitacao_excluida_admin'
      else 'exclusao_aprovada'
    end,
    case when pedido.id is null
      then 'solicitacao'
      else 'pedido_exclusao'
    end,
    coalesce(pedido.id, solicitacao.id),
    jsonb_build_object(
      'solicitacao_id', solicitacao.id,
      'solicitacao_titulo', solicitacao.titulo,
      'solicitante_id', pedido.solicitante_id,
      'observacao', 'Exclusao direta realizada pelo administrador.'
    )
  );
end;
$$;

revoke all on function public.excluir_solicitacao_admin(uuid)
  from public, anon;
grant execute on function public.excluir_solicitacao_admin(uuid)
  to authenticated;

commit;
