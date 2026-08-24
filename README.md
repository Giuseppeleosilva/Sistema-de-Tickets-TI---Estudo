# TicketsTI - Sonho dos Moveis

Sistema web para organizar, atribuir e acompanhar solicitacoes operacionais em equipe. O projeto foi desenvolvido como aplicacao full stack para estudo e portfolio em Analise e Desenvolvimento de Sistemas.

## Funcionalidades

- Autenticacao em duas etapas com senha e codigo por e-mail
- Perfis de administrador e usuario
- Criacao, pesquisa e filtros de solicitacoes
- Prioridades, prazos e indicadores visuais
- Atribuicao de tarefas pelo administrador
- Fluxo de execucao com inicio, conclusao e tempo gasto
- Pedidos de exclusao sujeitos a aprovacao
- Gestao administrativa de contas
- Logs de auditoria com retencao automatica de 14 dias
- Interface responsiva para desktop, Android e iOS

## Tecnologias

- React 19 e Vite
- Supabase Auth, PostgreSQL, Row Level Security e Edge Functions
- Supabase Cron (`pg_cron`)
- Brevo SMTP para codigos de autenticacao
- Cloudflare Workers/Pages para hospedagem

## Seguranca

- Senhas armazenadas pelo Supabase Auth como hashes bcrypt
- Chave `service_role` restrita a Edge Functions
- Autorizacao validada no banco com RLS e funcoes protegidas
- Variaveis locais e credenciais excluidas do Git
- Operacoes administrativas verificadas no servidor
- Retencao limitada dos registros de auditoria

## Executando localmente

Requisitos: Node.js 20 ou superior e um projeto Supabase.

```bash
npm install
cp .env.example .env.local
npm run dev
```

Preencha `.env.local` com a URL e a chave publicavel do seu projeto. A chave publicavel pode ficar no frontend; nunca utilize a chave `service_role` no navegador.

As migracoes estao em `supabase/migrations`. Depois de criar o primeiro usuario, use `supabase/bootstrap_admin.example.sql` como referencia para promover uma conta administrativa.

## Comandos

```bash
npm run dev
npm run lint
npm run build
npm run deploy
```

## Arquitetura

O frontend consome diretamente as APIs do Supabase sob politicas RLS. Operacoes privilegiadas de contas passam pela Edge Function `admin-users`, que valida a sessao e o papel administrativo antes de usar a chave de servico. Mudancas de status executadas por usuarios sao feitas por RPCs que validam a atribuicao da tarefa no banco.

## Licenca

Projeto educacional. Consulte o autor antes de reutilizar em ambiente comercial.
