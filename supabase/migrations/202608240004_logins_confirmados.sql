begin;

create or replace function public.registrar_meu_login()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Sessao nao autenticada.';
  end if;

  if not public.usuario_esta_ativo() then
    raise exception 'Conta inativa.';
  end if;

  insert into public.logs_atividade (
    ator_id,
    acao,
    entidade,
    entidade_id,
    detalhes
  ) values (
    auth.uid(),
    'login_confirmado',
    'sessao',
    null,
    jsonb_build_object('metodo', 'senha_e_codigo_email')
  );
end;
$$;

revoke all on function public.registrar_meu_login() from public, anon;
grant execute on function public.registrar_meu_login() to authenticated;

commit;
