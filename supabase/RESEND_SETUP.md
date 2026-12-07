# Configuração do Resend

## 1. Verifique um domínio de envio

No Resend, abra **Domains** e adicione um domínio que você controla. Publique no DNS os registros SPF, DKIM e demais registros apresentados pelo Resend e aguarde a verificação. O domínio `vercel.app` pertence à Vercel; use um domínio próprio como remetente.

Crie uma API key no Resend com permissão de envio. Não coloque essa chave no frontend, no repositório ou em mensagens.

## 2. Configure os e-mails de autenticação do Supabase

No Supabase, abra **Authentication → Emails → SMTP Settings** e habilite o SMTP personalizado:

- Host: `smtp.resend.com`
- Porta: `465`
- Usuário: `resend`
- Senha: sua API key do Resend
- Remetente: `no-reply@seu-dominio-verificado`
- Nome do remetente: `Agenda Fácil`

Em **Authentication → Email Templates**, cole os arquivos abaixo nos respectivos modelos:

- **Confirm signup**: `supabase/templates/confirmation.html`
- **Reset password**: `supabase/templates/recovery.html`

Deixe a confirmação de e-mail habilitada. Em **URL Configuration**, configure `https://agenda-facil-online.vercel.app` como Site URL e inclua `https://agenda-facil-online.vercel.app/**` na lista de Redirect URLs. Desative click tracking no Resend para os e-mails de autenticação; a reescrita dos links pode invalidar links de confirmação e recuperação.

## 3. Configure o envio de confirmação de agendamento

No Supabase, abra **Project Settings → Edge Functions → Secrets** e adicione:

- `RESEND_API_KEY`: sua API key do Resend
- `RESEND_FROM_EMAIL`: `Agenda Fácil <no-reply@seu-dominio-verificado>`
- `PUBLIC_APP_URL`: `https://www.agendafacildigital.com.br`

Depois publique a função:

```powershell
npx supabase functions deploy create-appointment
```

O template de pedido recebido está em `supabase/functions/_shared/email-templates.ts`. A mensagem informa que o horário foi solicitado e ainda depende da confirmação do estabelecimento. O resultado do envio fica registrado em `notifications`; falha de e-mail não cancela o agendamento.

## 4. Faça um teste

Cadastre um usuário com um endereço que você pode acessar, use **Esqueceu a senha?** e faça um agendamento de teste com um e-mail válido. Confira o status de entrega no Resend e os registros da tabela `notifications`.
