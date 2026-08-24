begin;

drop policy if exists perfis_usuario_visualiza_proprio on public.perfis;
drop policy if exists usuarios_ativos_visualizam_perfis on public.perfis;
create policy usuarios_ativos_visualizam_perfis
on public.perfis
for select
to authenticated
using (public.usuario_esta_ativo());

commit;
