begin;

create extension if not exists pg_cron;

do $$
declare
  job_id bigint;
begin
  select jobid
    into job_id
    from cron.job
   where jobname = 'limpar-logs-atividade-14-dias';

  if job_id is not null then
    perform cron.unschedule(job_id);
  end if;
end;
$$;

select cron.schedule(
  'limpar-logs-atividade-14-dias',
  '15 3 * * *',
  $$delete from public.logs_atividade
    where criado_em < now() - interval '14 days';$$
);

delete from public.logs_atividade
where criado_em < now() - interval '14 days';

commit;
