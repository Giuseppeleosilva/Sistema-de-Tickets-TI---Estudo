begin;

create table if not exists public.perfis (
  user_id uuid primary key references auth.users(id) on delete cascade,
  nome text,
  funcao text not null default 'usuario'
    check (funcao in ('admin', 'usuario')),
  ativo boolean not null default true,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

alter table public.perfis enable row level security;

create or replace function public.usuario_e_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.perfis
    where user_id = auth.uid()
      and funcao = 'admin'
      and ativo = true
  );
$$;

create or replace function public.usuario_esta_ativo()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.perfis
    where user_id = auth.uid()
      and ativo = true
  );
$$;

revoke all on function public.usuario_e_admin() from public, anon;
revoke all on function public.usuario_esta_ativo() from public, anon;
grant execute on function public.usuario_e_admin() to authenticated;
grant execute on function public.usuario_esta_ativo() to authenticated;

create or replace function public.criar_perfil_de_usuario()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.perfis (user_id, nome)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'nome', ''))
  on conflict (user_id) do nothing;

  return new;
end;
$$;

drop trigger if exists trigger_criar_perfil_de_usuario on auth.users;
create trigger trigger_criar_perfil_de_usuario
after insert on auth.users
for each row execute function public.criar_perfil_de_usuario();

insert into public.perfis (user_id, nome)
select
  id,
  coalesce(raw_user_meta_data ->> 'nome', '')
from auth.users
on conflict (user_id) do nothing;

drop policy if exists perfis_usuario_visualiza_proprio on public.perfis;
create policy perfis_usuario_visualiza_proprio
on public.perfis
for select
to authenticated
using (auth.uid() = user_id or public.usuario_e_admin());

revoke all on public.perfis from anon;
revoke insert, update, delete on public.perfis from authenticated;
grant select on public.perfis to authenticated;

create table if not exists public.logs_atividade (
  id bigint generated always as identity primary key,
  ator_id uuid references auth.users(id) on delete set null,
  acao text not null,
  entidade text not null,
  entidade_id uuid,
  detalhes jsonb not null default '{}'::jsonb,
  criado_em timestamptz not null default now()
);

create index if not exists logs_atividade_criado_em_idx
  on public.logs_atividade (criado_em desc);
create index if not exists logs_atividade_ator_idx
  on public.logs_atividade (ator_id, criado_em desc);

alter table public.logs_atividade enable row level security;

drop policy if exists logs_atividade_admin_visualiza on public.logs_atividade;
create policy logs_atividade_admin_visualiza
on public.logs_atividade
for select
to authenticated
using (public.usuario_e_admin());

revoke all on public.logs_atividade from anon, authenticated;
grant select on public.logs_atividade to authenticated;

create or replace function public.registrar_atividade_solicitacao()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.logs_atividade (
    ator_id,
    acao,
    entidade,
    entidade_id,
    detalhes
  ) values (
    auth.uid(),
    case when tg_op = 'INSERT'
      then 'solicitacao_criada'
      else 'solicitacao_alterada'
    end,
    'solicitacao',
    new.id,
    case when tg_op = 'INSERT'
      then jsonb_build_object('novo', to_jsonb(new))
      else jsonb_build_object('anterior', to_jsonb(old), 'novo', to_jsonb(new))
    end
  );

  return new;
end;
$$;

drop trigger if exists trigger_registrar_atividade_solicitacao
  on public.solicitacoes;
create trigger trigger_registrar_atividade_solicitacao
after insert or update on public.solicitacoes
for each row execute function public.registrar_atividade_solicitacao();

create table if not exists public.pedidos_exclusao (
  id uuid primary key default gen_random_uuid(),
  solicitacao_id uuid references public.solicitacoes(id) on delete set null,
  solicitacao_titulo text not null,
  solicitante_id uuid references auth.users(id) on delete set null,
  motivo text,
  status text not null default 'pendente'
    check (status in ('pendente', 'aprovado', 'recusado')),
  administrador_id uuid references auth.users(id) on delete set null,
  observacao_administrador text,
  criado_em timestamptz not null default now(),
  decidido_em timestamptz
);

create unique index if not exists pedidos_exclusao_pendente_unico_idx
  on public.pedidos_exclusao (solicitacao_id)
  where status = 'pendente' and solicitacao_id is not null;
create index if not exists pedidos_exclusao_status_idx
  on public.pedidos_exclusao (status, criado_em desc);

alter table public.pedidos_exclusao enable row level security;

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
    and user_id = auth.uid();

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

drop trigger if exists trigger_preparar_pedido_exclusao
  on public.pedidos_exclusao;
create trigger trigger_preparar_pedido_exclusao
before insert on public.pedidos_exclusao
for each row execute function public.preparar_pedido_exclusao();

create or replace function public.registrar_pedido_exclusao()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.logs_atividade (
    ator_id,
    acao,
    entidade,
    entidade_id,
    detalhes
  ) values (
    new.solicitante_id,
    'exclusao_solicitada',
    'pedido_exclusao',
    new.id,
    jsonb_build_object(
      'solicitacao_id', new.solicitacao_id,
      'solicitacao_titulo', new.solicitacao_titulo,
      'motivo', new.motivo
    )
  );

  return new;
end;
$$;

drop trigger if exists trigger_registrar_pedido_exclusao
  on public.pedidos_exclusao;
create trigger trigger_registrar_pedido_exclusao
after insert on public.pedidos_exclusao
for each row execute function public.registrar_pedido_exclusao();

drop policy if exists pedidos_exclusao_usuario_visualiza on public.pedidos_exclusao;
create policy pedidos_exclusao_usuario_visualiza
on public.pedidos_exclusao
for select
to authenticated
using (auth.uid() = solicitante_id or public.usuario_e_admin());

drop policy if exists pedidos_exclusao_usuario_solicita on public.pedidos_exclusao;
create policy pedidos_exclusao_usuario_solicita
on public.pedidos_exclusao
for insert
to authenticated
with check (
  public.usuario_esta_ativo()
  and auth.uid() = solicitante_id
  and status = 'pendente'
);

revoke all on public.pedidos_exclusao from anon;
revoke update, delete on public.pedidos_exclusao from authenticated;
grant select, insert on public.pedidos_exclusao to authenticated;

create or replace function public.decidir_pedido_exclusao(
  pedido_id uuid,
  decisao text,
  observacao text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  pedido public.pedidos_exclusao%rowtype;
begin
  if not public.usuario_e_admin() then
    raise exception 'Apenas administradores podem decidir pedidos de exclusao.';
  end if;

  if decisao not in ('aprovado', 'recusado') then
    raise exception 'Decisao invalida.';
  end if;

  select * into pedido
  from public.pedidos_exclusao
  where id = pedido_id
  for update;

  if pedido.id is null or pedido.status <> 'pendente' then
    raise exception 'Pedido inexistente ou ja decidido.';
  end if;

  if decisao = 'aprovado' and pedido.solicitacao_id is not null then
    delete from public.solicitacoes
    where id = pedido.solicitacao_id;
  end if;

  update public.pedidos_exclusao
  set
    status = decisao,
    administrador_id = auth.uid(),
    observacao_administrador = nullif(trim(observacao), ''),
    decidido_em = now()
  where id = pedido_id;

  insert into public.logs_atividade (
    ator_id,
    acao,
    entidade,
    entidade_id,
    detalhes
  ) values (
    auth.uid(),
    case when decisao = 'aprovado'
      then 'exclusao_aprovada'
      else 'exclusao_recusada'
    end,
    'pedido_exclusao',
    pedido_id,
    jsonb_build_object(
      'solicitacao_id', pedido.solicitacao_id,
      'solicitacao_titulo', pedido.solicitacao_titulo,
      'solicitante_id', pedido.solicitante_id,
      'observacao', observacao
    )
  );
end;
$$;

revoke all on function public.decidir_pedido_exclusao(uuid, text, text)
  from public, anon;
grant execute on function public.decidir_pedido_exclusao(uuid, text, text)
  to authenticated;

drop policy if exists usuario_visualiza_suas_solicitacoes
  on public.solicitacoes;
create policy usuario_visualiza_suas_solicitacoes
on public.solicitacoes
for select
to authenticated
using (
  auth.uid() = user_id
  and public.usuario_esta_ativo()
);

drop policy if exists usuario_cria_suas_solicitacoes
  on public.solicitacoes;
create policy usuario_cria_suas_solicitacoes
on public.solicitacoes
for insert
to authenticated
with check (
  auth.uid() = user_id
  and public.usuario_esta_ativo()
);

drop policy if exists usuario_edita_suas_solicitacoes
  on public.solicitacoes;
create policy usuario_edita_suas_solicitacoes
on public.solicitacoes
for update
to authenticated
using (
  auth.uid() = user_id
  and public.usuario_esta_ativo()
)
with check (
  auth.uid() = user_id
  and public.usuario_esta_ativo()
);

drop policy if exists usuario_exclui_suas_solicitacoes
  on public.solicitacoes;

commit;
