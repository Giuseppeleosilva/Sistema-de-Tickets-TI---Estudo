begin;

drop policy if exists usuario_visualiza_suas_solicitacoes
  on public.solicitacoes;
drop policy if exists usuarios_ativos_visualizam_solicitacoes
  on public.solicitacoes;
create policy usuarios_ativos_visualizam_solicitacoes
on public.solicitacoes
for select
to authenticated
using (public.usuario_esta_ativo());

drop policy if exists usuario_edita_suas_solicitacoes
  on public.solicitacoes;
drop policy if exists usuarios_ativos_editam_solicitacoes
  on public.solicitacoes;
create policy usuarios_ativos_editam_solicitacoes
on public.solicitacoes
for update
to authenticated
using (public.usuario_esta_ativo())
with check (public.usuario_esta_ativo());

commit;
