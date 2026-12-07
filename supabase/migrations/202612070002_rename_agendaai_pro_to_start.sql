alter table public.subscriptions
  alter column plan_name set default 'Start';

update public.subscriptions
set plan_name = 'Start', updated_at = now()
where plan_name = 'AgendaAI Pro';
