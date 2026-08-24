begin;

create extension if not exists pgcrypto;

create table if not exists public.dispositivos_confiaveis (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  token_hash text not null,
  criado_em timestamptz not null default now(),
  ultimo_uso_em timestamptz not null default now(),
  expira_em timestamptz not null,
  unique (user_id, token_hash)
);

create table if not exists public.sessoes_autorizadas (
  session_id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  expira_em timestamptz not null
);

alter table public.dispositivos_confiaveis enable row level security;
alter table public.sessoes_autorizadas enable row level security;
revoke all on public.dispositivos_confiaveis from anon, authenticated;
revoke all on public.sessoes_autorizadas from anon, authenticated;

create or replace function public.registrar_dispositivo_confiavel(token_dispositivo text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  hash_token text;
  sessao_id uuid;
  validade timestamptz := now() + interval '30 days';
begin
  if auth.uid() is null or length(token_dispositivo) < 32 then
    raise exception 'Credencial de dispositivo invalida.';
  end if;

  if not exists (select 1 from public.perfis where user_id = auth.uid() and ativo = true) then
    raise exception 'Conta inativa.';
  end if;

  sessao_id := nullif(auth.jwt() ->> 'session_id', '')::uuid;
  if sessao_id is null then raise exception 'Sessao invalida.'; end if;
  hash_token := encode(extensions.digest(token_dispositivo, 'sha256'), 'hex');

  insert into public.dispositivos_confiaveis (user_id, token_hash, expira_em)
  values (auth.uid(), hash_token, validade)
  on conflict (user_id, token_hash) do update
  set ultimo_uso_em = now(), expira_em = validade;

  insert into public.sessoes_autorizadas (session_id, user_id, expira_em)
  values (sessao_id, auth.uid(), validade)
  on conflict (session_id) do update
  set expira_em = excluded.expira_em;
end;
$$;

create or replace function public.autorizar_sessao_dispositivo(token_dispositivo text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  dispositivo public.dispositivos_confiaveis;
  sessao_id uuid;
begin
  if auth.uid() is null or length(token_dispositivo) < 32 then return false; end if;
  sessao_id := nullif(auth.jwt() ->> 'session_id', '')::uuid;

  select * into dispositivo
  from public.dispositivos_confiaveis
  where user_id = auth.uid()
    and token_hash = encode(extensions.digest(token_dispositivo, 'sha256'), 'hex')
    and expira_em > now();

  if dispositivo.id is null or sessao_id is null then return false; end if;

  update public.dispositivos_confiaveis set ultimo_uso_em = now() where id = dispositivo.id;
  insert into public.sessoes_autorizadas (session_id, user_id, expira_em)
  values (sessao_id, auth.uid(), dispositivo.expira_em)
  on conflict (session_id) do update set expira_em = excluded.expira_em;
  return true;
end;
$$;

revoke all on function public.registrar_dispositivo_confiavel(text) from public, anon;
revoke all on function public.autorizar_sessao_dispositivo(text) from public, anon;
grant execute on function public.registrar_dispositivo_confiavel(text) to authenticated;
grant execute on function public.autorizar_sessao_dispositivo(text) to authenticated;

create or replace function public.usuario_esta_ativo()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.perfis p
    where p.user_id = auth.uid() and p.ativo = true
  ) and exists (
    select 1 from public.sessoes_autorizadas s
    where s.user_id = auth.uid()
      and s.session_id = nullif(auth.jwt() ->> 'session_id', '')::uuid
      and s.expira_em > now()
  );
$$;

create or replace function public.usuario_e_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.perfis p
    where p.user_id = auth.uid()
      and p.funcao = 'admin'
      and p.ativo = true
  ) and exists (
    select 1 from public.sessoes_autorizadas s
    where s.user_id = auth.uid()
      and s.session_id = nullif(auth.jwt() ->> 'session_id', '')::uuid
      and s.expira_em > now()
  );
$$;

select cron.schedule(
  'limpar-dispositivos-e-sessoes-expirados',
  '30 3 * * *',
  $$delete from public.sessoes_autorizadas where expira_em <= now();
    delete from public.dispositivos_confiaveis where expira_em <= now();$$
);

commit;
