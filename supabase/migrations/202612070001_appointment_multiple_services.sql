-- Allow one appointment to include multiple services while keeping the first
-- service_id on appointments for backwards compatibility.
create table public.appointment_services (
  id uuid primary key default gen_random_uuid(),
  appointment_id uuid not null references public.appointments(id) on delete cascade,
  service_id uuid not null references public.services(id) on delete restrict,
  price_cents integer not null check(price_cents >= 0),
  duration_minutes integer not null check(duration_minutes > 0),
  buffer_minutes integer not null default 0 check(buffer_minutes >= 0),
  sort_order smallint not null default 0,
  created_at timestamptz not null default now(),
  unique(appointment_id,service_id)
);
create index appointment_services_appointment_order_idx on public.appointment_services(appointment_id,sort_order);
alter table public.appointment_services enable row level security;

insert into public.appointment_services(appointment_id,service_id,price_cents,duration_minutes,buffer_minutes,sort_order)
select a.id,s.id,s.price_cents,s.duration_minutes,s.buffer_minutes,0
from public.appointments a join public.services s on s.id=a.service_id
on conflict(appointment_id,service_id) do nothing;

create policy appointment_services_owner_read on public.appointment_services
for select using(exists(select 1 from public.appointments a where a.id=appointment_id and (public.owns_establishment(a.establishment_id) or public.is_admin())));
create policy appointment_services_owner_manage on public.appointment_services
for all using(exists(select 1 from public.appointments a where a.id=appointment_id and (public.owns_establishment(a.establishment_id) or public.is_admin())))
with check(exists(select 1 from public.appointments a where a.id=appointment_id and (public.owns_establishment(a.establishment_id) or public.is_admin())));

create or replace function public.save_appointment_bundle(
  p_appointment_id uuid,
  p_service_ids uuid[],
  p_customer_id uuid,
  p_customer_name text,
  p_customer_phone text,
  p_customer_email text,
  p_start_at timestamptz,
  p_status public.appointment_status,
  p_internal_notes text
) returns uuid language plpgsql security definer set search_path=public as $$
declare
  v_establishment_id uuid;
  v_price_cents integer;
  v_duration_minutes integer;
  v_buffer_minutes integer;
  v_end_at timestamptz;
begin
  select establishment_id into v_establishment_id from public.appointments where id=p_appointment_id for update;
  if v_establishment_id is null then raise exception 'Agendamento não encontrado'; end if;
  if coalesce(cardinality(p_service_ids),0)=0 then raise exception 'Selecione ao menos um serviço'; end if;
  if (select count(distinct service_id) from unnest(p_service_ids) as u(service_id)) <> cardinality(p_service_ids) then raise exception 'Serviço repetido'; end if;

  select sum(s.price_cents)::integer, sum(s.duration_minutes)::integer,
         (array_agg(s.buffer_minutes order by selected.ordinality desc))[1]
    into v_price_cents,v_duration_minutes,v_buffer_minutes
    from unnest(p_service_ids) with ordinality selected(service_id,ordinality)
    join public.services s on s.id=selected.service_id and s.establishment_id=v_establishment_id
   where s.active or exists(select 1 from public.appointment_services old where old.appointment_id=p_appointment_id and old.service_id=s.id);
  if v_price_cents is null then raise exception 'Serviço inválido para este estabelecimento'; end if;
  if (select count(*) from unnest(p_service_ids) as u(service_id) join public.services s on s.id=u.service_id and s.establishment_id=v_establishment_id where s.active or exists(select 1 from public.appointment_services old where old.appointment_id=p_appointment_id and old.service_id=s.id)) <> cardinality(p_service_ids) then
    raise exception 'Um dos serviços não está disponível';
  end if;

  v_end_at := p_start_at + make_interval(mins=>v_duration_minutes);
  update public.appointments set service_id=p_service_ids[1], customer_id=p_customer_id,
    customer_name=p_customer_name, customer_phone=p_customer_phone, customer_email=p_customer_email,
    start_at=p_start_at, end_at=v_end_at, occupied_until=v_end_at+make_interval(mins=>v_buffer_minutes),
    price_cents=v_price_cents, status=p_status, internal_notes=nullif(trim(p_internal_notes),'')
  where id=p_appointment_id;

  delete from public.appointment_services where appointment_id=p_appointment_id;
  insert into public.appointment_services(appointment_id,service_id,price_cents,duration_minutes,buffer_minutes,sort_order)
  select p_appointment_id,s.id,s.price_cents,s.duration_minutes,s.buffer_minutes,(selected.ordinality-1)::smallint
    from unnest(p_service_ids) with ordinality selected(service_id,ordinality)
    join public.services s on s.id=selected.service_id and s.establishment_id=v_establishment_id;
  return p_appointment_id;
end;
$$;
revoke all on function public.save_appointment_bundle(uuid,uuid[],uuid,text,text,text,timestamptz,public.appointment_status,text) from public,anon,authenticated;
grant execute on function public.save_appointment_bundle(uuid,uuid[],uuid,text,text,text,timestamptz,public.appointment_status,text) to service_role;
