begin;

alter table public.solicitacoes
  add column if not exists competencia date,
  add column if not exists arquivada boolean not null default false,
  add column if not exists replanejamento_pendente boolean not null default false;

update public.solicitacoes
set competencia = date_trunc('month', criado_em)::date
where competencia is null;

alter table public.solicitacoes
  alter column competencia set default date_trunc('month', now())::date,
  alter column competencia set not null;

create index if not exists solicitacoes_competencia_idx
  on public.solicitacoes (competencia, arquivada, status);

create table if not exists public.fechamentos_mensais (
  id uuid primary key default gen_random_uuid(),
  competencia date not null unique,
  total integer not null,
  concluidas integer not null,
  nao_concluidas integer not null,
  fechado_em timestamptz not null default now()
);

create table if not exists public.historico_solicitacoes (
  id uuid primary key default gen_random_uuid(),
  solicitacao_id uuid not null,
  fechamento_id uuid not null references public.fechamentos_mensais(id) on delete cascade,
  competencia date not null,
  titulo text not null,
  status text not null,
  prioridade text not null,
  categoria text not null,
  prazo date,
  responsavel_id uuid references auth.users(id) on delete set null,
  concluido_por uuid references auth.users(id) on delete set null,
  iniciado_em timestamptz,
  concluido_em timestamptz,
  dados jsonb not null,
  arquivado_em timestamptz not null default now(),
  unique (solicitacao_id, competencia)
);

create index if not exists historico_solicitacoes_competencia_idx
  on public.historico_solicitacoes (competencia desc, status);

create table if not exists public.replanejamentos_mensais (
  id uuid primary key default gen_random_uuid(),
  solicitacao_id uuid not null references public.solicitacoes(id) on delete cascade,
  competencia_origem date not null,
  responsavel_anterior_id uuid references auth.users(id) on delete set null,
  motivo text,
  prazo_sugerido date,
  responsavel_sugerido_id uuid references auth.users(id) on delete set null,
  enviado_por uuid references auth.users(id) on delete set null,
  enviado_em timestamptz,
  status text not null check (status in ('aguardando_usuario', 'aguardando_admin', 'concluido')),
  administrador_id uuid references auth.users(id) on delete set null,
  prazo_definido date,
  novo_responsavel_id uuid references auth.users(id) on delete set null,
  decidido_em timestamptz,
  criado_em timestamptz not null default now(),
  unique (solicitacao_id, competencia_origem)
);

create table if not exists public.avisos_fechamento_lidos (
  fechamento_id uuid not null references public.fechamentos_mensais(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  lido_em timestamptz not null default now(),
  primary key (fechamento_id, user_id)
);

alter table public.fechamentos_mensais enable row level security;
alter table public.historico_solicitacoes enable row level security;
alter table public.replanejamentos_mensais enable row level security;
alter table public.avisos_fechamento_lidos enable row level security;

create policy fechamentos_usuarios_ativos_visualizam on public.fechamentos_mensais
for select to authenticated using (public.usuario_esta_ativo());

create policy historico_admin_visualiza on public.historico_solicitacoes
for select to authenticated using (public.usuario_e_admin());

create policy replanejamentos_visualizam on public.replanejamentos_mensais
for select to authenticated using (
  public.usuario_e_admin() or responsavel_anterior_id = auth.uid()
);

revoke all on public.fechamentos_mensais, public.historico_solicitacoes,
  public.replanejamentos_mensais, public.avisos_fechamento_lidos from anon, authenticated;
grant select on public.fechamentos_mensais to authenticated;
grant select on public.historico_solicitacoes to authenticated;
grant select on public.replanejamentos_mensais to authenticated;

create or replace function public.executar_fechamentos_mensais()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  mes date;
  fechamento uuid;
  totais record;
begin
  for mes in
    select distinct s.competencia
    from public.solicitacoes s
    where s.competencia < date_trunc('month', now())::date
      and s.arquivada = false
    order by s.competencia
  loop
    select
      count(*)::integer as total,
      count(*) filter (where status = 'concluida')::integer as concluidas,
      count(*) filter (where status <> 'concluida')::integer as nao_concluidas
    into totais
    from public.solicitacoes
    where competencia = mes and arquivada = false;

    insert into public.fechamentos_mensais (competencia, total, concluidas, nao_concluidas)
    values (mes, totais.total, totais.concluidas, totais.nao_concluidas)
    on conflict (competencia) do update set
      total = excluded.total,
      concluidas = excluded.concluidas,
      nao_concluidas = excluded.nao_concluidas
    returning id into fechamento;

    insert into public.historico_solicitacoes (
      solicitacao_id, fechamento_id, competencia, titulo, status, prioridade,
      categoria, prazo, responsavel_id, concluido_por, iniciado_em, concluido_em, dados
    )
    select id, fechamento, competencia, titulo, status, prioridade, categoria, prazo,
      responsavel_id, concluido_por, iniciado_em, concluido_em, to_jsonb(s)
    from public.solicitacoes s
    where competencia = mes and arquivada = false
    on conflict (solicitacao_id, competencia) do nothing;

    insert into public.replanejamentos_mensais (
      solicitacao_id, competencia_origem, responsavel_anterior_id, status
    )
    select id, mes, responsavel_id,
      case when responsavel_id is null then 'aguardando_admin' else 'aguardando_usuario' end
    from public.solicitacoes
    where competencia = mes and arquivada = false and status <> 'concluida'
    on conflict (solicitacao_id, competencia_origem) do nothing;

    update public.solicitacoes
    set arquivada = true
    where competencia = mes and arquivada = false and status = 'concluida';

    update public.solicitacoes
    set competencia = (mes + interval '1 month')::date,
        status = 'pendente', prazo = null, iniciado_em = null,
        concluido_em = null, concluido_por = null,
        replanejamento_pendente = true
    where competencia = mes and arquivada = false;
  end loop;
end;
$$;

revoke all on function public.executar_fechamentos_mensais() from public, anon;
revoke all on function public.executar_fechamentos_mensais() from authenticated;

create or replace function public.obter_aviso_fechamento_pendente()
returns table (id uuid, competencia date, total integer, concluidas integer, nao_concluidas integer)
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.usuario_esta_ativo() then raise exception 'Conta inativa.'; end if;
  return query
  select f.id, f.competencia, f.total, f.concluidas, f.nao_concluidas
  from public.fechamentos_mensais f
  where not exists (
    select 1 from public.avisos_fechamento_lidos a
    where a.fechamento_id = f.id and a.user_id = auth.uid()
  )
  order by f.competencia desc limit 1;
end;
$$;

create or replace function public.confirmar_aviso_fechamento(fechamento_id uuid)
returns void language sql security definer set search_path = '' as $$
  insert into public.avisos_fechamento_lidos (fechamento_id, user_id)
  values (fechamento_id, auth.uid()) on conflict do nothing;
$$;

create or replace function public.enviar_replanejamento(
  replanejamento_id uuid, motivo_informado text, prazo_proposto date,
  responsavel_proposto uuid default null
)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if length(trim(coalesce(motivo_informado, ''))) < 5 or prazo_proposto is null then
    raise exception 'Informe o motivo e o novo prazo sugerido.';
  end if;
  update public.replanejamentos_mensais set
    motivo = trim(motivo_informado), prazo_sugerido = prazo_proposto,
    responsavel_sugerido_id = responsavel_proposto, enviado_por = auth.uid(),
    enviado_em = now(), status = 'aguardando_admin'
  where id = replanejamento_id and responsavel_anterior_id = auth.uid()
    and status = 'aguardando_usuario';
  if not found then raise exception 'Replanejamento indisponivel para este usuario.'; end if;
  insert into public.logs_atividade (ator_id, acao, entidade, entidade_id, detalhes)
  values (auth.uid(), 'replanejamento_enviado', 'replanejamento_mensal', replanejamento_id,
    jsonb_build_object('motivo', motivo_informado, 'prazo_sugerido', prazo_proposto));
end;
$$;

create or replace function public.aprovar_replanejamento(
  replanejamento_id uuid, motivo_final text, novo_prazo date, novo_responsavel uuid default null
)
returns void language plpgsql security definer set search_path = '' as $$
declare item public.replanejamentos_mensais;
begin
  if not public.usuario_e_admin() then raise exception 'Apenas administradores podem replanejar.'; end if;
  if length(trim(coalesce(motivo_final, ''))) < 5 or novo_prazo is null then
    raise exception 'Informe o motivo e o novo prazo.';
  end if;
  select * into item from public.replanejamentos_mensais
  where id = replanejamento_id and status = 'aguardando_admin' for update;
  if item.id is null then raise exception 'Replanejamento indisponivel.'; end if;
  update public.solicitacoes set prazo = novo_prazo, responsavel_id = novo_responsavel,
    replanejamento_pendente = false
  where id = item.solicitacao_id;
  update public.replanejamentos_mensais set motivo = trim(motivo_final),
    prazo_definido = novo_prazo, novo_responsavel_id = novo_responsavel,
    administrador_id = auth.uid(), decidido_em = now(), status = 'concluido'
  where id = replanejamento_id;
  insert into public.logs_atividade (ator_id, acao, entidade, entidade_id, detalhes)
  values (auth.uid(), 'replanejamento_aprovado', 'replanejamento_mensal', replanejamento_id,
    jsonb_build_object('prazo', novo_prazo, 'responsavel_id', novo_responsavel));
end;
$$;

revoke all on function public.obter_aviso_fechamento_pendente() from public, anon;
revoke all on function public.confirmar_aviso_fechamento(uuid) from public, anon;
revoke all on function public.enviar_replanejamento(uuid, text, date, uuid) from public, anon;
revoke all on function public.aprovar_replanejamento(uuid, text, date, uuid) from public, anon;
grant execute on function public.obter_aviso_fechamento_pendente() to authenticated;
grant execute on function public.confirmar_aviso_fechamento(uuid) to authenticated;
grant execute on function public.enviar_replanejamento(uuid, text, date, uuid) to authenticated;
grant execute on function public.aprovar_replanejamento(uuid, text, date, uuid) to authenticated;

do $$ declare job_id bigint;
begin
  select jobid into job_id from cron.job where jobname = 'fechamento-mensal-solicitacoes';
  if job_id is not null then perform cron.unschedule(job_id); end if;
end $$;

select cron.schedule(
  'fechamento-mensal-solicitacoes', '10 3 1 * *',
  $$select public.executar_fechamentos_mensais();$$
);

commit;
