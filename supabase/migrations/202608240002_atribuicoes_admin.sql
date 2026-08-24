begin;

alter table public.solicitacoes
  add column if not exists responsavel_id uuid references auth.users(id) on delete set null;

create index if not exists solicitacoes_responsavel_id_idx
  on public.solicitacoes (responsavel_id);

drop policy if exists usuarios_ativos_editam_solicitacoes
  on public.solicitacoes;
drop policy if exists admin_edita_solicitacoes
  on public.solicitacoes;
create policy admin_edita_solicitacoes
on public.solicitacoes
for update
to authenticated
using (public.usuario_e_admin() and public.usuario_esta_ativo())
with check (public.usuario_e_admin() and public.usuario_esta_ativo());

commit;
