# Agenda Fácil

Base de produto SaaS para gestão de agendamentos, feita com React, TypeScript, Tailwind e Supabase.

## Desenvolvimento local

1. Copie `.env.example` para `.env` e preencha a URL e a chave `anon` pública do projeto Supabase. Nunca coloque a `service_role` no frontend.
2. Instale as dependências com `npm install`.
3. Aplique as migrations pendentes no projeto vinculado com `npx supabase db push --remote`.
4. Publique as Edge Functions: `npx supabase functions deploy create-appointment` e `npx supabase functions deploy update-appointment`.
5. Execute `npm run dev`.

As migrations criam tabelas, políticas RLS, buckets e a relação para associar vários serviços a um agendamento. A migration nova também atualiza reservas antigas para manter o serviço já registrado.

Para habilitar o painel Super Admin, atribua `role = 'admin'` ao perfil autorizado por um canal administrativo confiável (SQL Editor do Supabase, por exemplo). Usuários não conseguem promover a si próprios por Auth nem pela política RLS.

## Escopo implementado

- Cadastro, login e recuperação de senha via Supabase Auth.
- Painel do proprietário com dados reais: resumo do dia, serviços, agenda, estabelecimento e horários semanais.
- Página pública de agendamento em `/agendar/:slug`, com seleção de um ou vários serviços/data/horário e confirmação via Edge Function.
- Edição de agendamentos com cliente, serviços, data/horário, status e observações; reagendamentos são revalidados na Edge Function e no PostgreSQL.
- Migrations para perfis, estabelecimentos, serviços, horários/intervalos, bloqueios, clientes, agendamentos, assinaturas, pagamentos, notificações e auditoria; RLS, índices, integridade, buckets e prevenção de sobreposição no PostgreSQL.
- Visão administrativa básica em `/admin`, autorizada por papel no banco.

## Integrações que ainda precisam de configuração

- A função de reserva grava um registro de notificação pendente; um provedor transacional e uma função worker/webhook precisam ser configurados para enviar e-mail e lembretes.
- O cartão de assinatura é apresentação do plano; Pix/cartão, ciclo de renovação e webhooks dependem de gateway e segredos configurados no Supabase. Não há cobrança ativa nesta versão.
- O painel Super Admin tem métricas de base e bloqueio de contas, mas ainda não implementa todos os relatórios, edição de cadastros, extensão de teste, configurações de cobrança ou gráficos do briefing.
- Ainda faltam criação manual de reservas, vistas semanal/mensal, feriados e bloqueios pela interface, upload de imagens, e-mail de confirmação, testes automatizados e auditoria abrangente das ações administrativas.

## Verificação local

`npm run build` compila TypeScript e gera o bundle de produção. A integração com o banco remoto só pode ser verificada depois de preencher `.env`, aplicar a migration em um projeto conhecido e publicar a Edge Function.
