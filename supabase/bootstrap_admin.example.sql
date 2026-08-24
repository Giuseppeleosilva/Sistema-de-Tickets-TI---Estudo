-- Execute manualmente depois de criar o primeiro usuario no Supabase Auth.
-- Substitua o endereco abaixo e nunca publique dados pessoais reais.
update public.perfis
set funcao = 'admin', ativo = true, atualizado_em = now()
where user_id = (
  select id
  from auth.users
  where lower(email) = lower('admin@exemplo.com')
  limit 1
);
