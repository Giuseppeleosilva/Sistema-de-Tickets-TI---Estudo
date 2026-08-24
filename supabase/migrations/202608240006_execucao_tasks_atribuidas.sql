begin;

alter table public.solicitacoes
  add column if not exists iniciado_em timestamptz,
  add column if not exists concluido_em timestamptz,
  add column if not exists concluido_por uuid references auth.users(id) on delete set null;

create or replace function public.registrar_tempos_solicitacao()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status is distinct from old.status then
    if new.status = 'em_andamento' and new.iniciado_em is null then
      new.iniciado_em := now();
    end if;

    if new.status = 'concluida' then
      if new.iniciado_em is null then
        new.iniciado_em := now();
      end if;
      new.concluido_em := now();
      new.concluido_por := auth.uid();
    elsif old.status = 'concluida' then
      new.concluido_em := null;
      new.concluido_por := null;
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists trigger_registrar_tempos_solicitacao
  on public.solicitacoes;
create trigger trigger_registrar_tempos_solicitacao
before update of status on public.solicitacoes
for each row execute function public.registrar_tempos_solicitacao();

create or replace function public.atualizar_status_task_atribuida(
  solicitacao_id uuid,
  novo_status text
)
returns public.solicitacoes
language plpgsql
security definer
set search_path = ''
as $$
declare
  atual public.solicitacoes;
  atualizada public.solicitacoes;
begin
  if not public.usuario_esta_ativo() then
    raise exception 'Conta inativa.';
  end if;

  select * into atual
  from public.solicitacoes
  where id = solicitacao_id
  for update;

  if atual.id is null or atual.responsavel_id is distinct from auth.uid() then
    raise exception 'Solicitacao nao atribuida a este usuario.';
  end if;

  if not (
    (atual.status = 'pendente' and novo_status = 'em_andamento') or
    (atual.status = 'em_andamento' and novo_status = 'concluida')
  ) then
    raise exception 'Transicao de status nao permitida.';
  end if;

  update public.solicitacoes
  set status = novo_status
  where id = solicitacao_id
  returning * into atualizada;

  return atualizada;
end;
$$;

revoke all on function public.atualizar_status_task_atribuida(uuid, text)
  from public, anon;
grant execute on function public.atualizar_status_task_atribuida(uuid, text)
  to authenticated;

drop policy if exists pedidos_exclusao_usuario_solicita
  on public.pedidos_exclusao;
create policy pedidos_exclusao_usuario_solicita
on public.pedidos_exclusao
for insert
to authenticated
with check (
  solicitante_id = auth.uid()
  and public.usuario_esta_ativo()
  and exists (
    select 1 from public.solicitacoes s
    where s.id = solicitacao_id
      and s.responsavel_id = auth.uid()
  )
);

commit;
