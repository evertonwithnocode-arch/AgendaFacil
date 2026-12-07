-- AgendaAI initial schema. Apply with `supabase db push` after linking the intended project.
create extension if not exists pgcrypto;
create extension if not exists btree_gist;

create type public.app_role as enum ('owner','admin');
create type public.appointment_status as enum ('pending','confirmed','completed','cancelled','no_show');
create type public.subscription_status as enum ('trial','active','expired','cancelled');
create type public.payment_status as enum ('pending','paid','failed','refunded');

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '', role public.app_role not null default 'owner',
  account_status text not null default 'active' check(account_status in ('active','blocked')),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(), last_seen_at timestamptz
);
create table public.establishments (
  id uuid primary key default gen_random_uuid(), owner_id uuid not null default auth.uid() unique references public.profiles(id) on delete cascade,
  name text not null, slug text not null unique check(slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'), description text,
  category text, phone text, email text, address text, logo_url text, cover_url text,
  min_notice_minutes integer not null default 60 check(min_notice_minutes >= 0), max_days_ahead integer not null default 60 check(max_days_ahead between 1 and 365),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.services (
  id uuid primary key default gen_random_uuid(), establishment_id uuid not null references public.establishments(id) on delete cascade,
  name text not null, description text, price_cents integer not null check(price_cents >= 0), duration_minutes integer not null check(duration_minutes between 5 and 1440),
  buffer_minutes integer not null default 0 check(buffer_minutes between 0 and 1440), image_url text, active boolean not null default true,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(), unique(id,establishment_id)
);
create index services_establishment_active_idx on public.services(establishment_id,active);
create table public.business_hours (
  id uuid primary key default gen_random_uuid(), establishment_id uuid not null references public.establishments(id) on delete cascade,
  weekday smallint not null check(weekday between 0 and 6), opens_at time, closes_at time, closed boolean not null default false,
  check((closed) or (opens_at is not null and closes_at is not null and closes_at > opens_at)), unique(establishment_id,weekday)
);
create table public.business_breaks (
  id uuid primary key default gen_random_uuid(), establishment_id uuid not null references public.establishments(id) on delete cascade,
  weekday smallint check(weekday between 0 and 6), starts_at time not null, ends_at time not null check(ends_at > starts_at),
  specific_date date, label text, check(weekday is not null or specific_date is not null)
);
create table public.blocked_slots (
  id uuid primary key default gen_random_uuid(), establishment_id uuid not null references public.establishments(id) on delete cascade,
  starts_at timestamptz not null, ends_at timestamptz not null check(ends_at > starts_at), reason text,
  created_at timestamptz not null default now()
);
create index blocked_slots_establishment_time_idx on public.blocked_slots(establishment_id,starts_at,ends_at);
create table public.customers (
  id uuid primary key default gen_random_uuid(), establishment_id uuid not null references public.establishments(id) on delete cascade,
  full_name text not null, phone text not null, email text, notes text, created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  unique(establishment_id,phone)
);
create index customers_establishment_name_idx on public.customers(establishment_id,full_name);
create table public.appointments (
  id uuid primary key default gen_random_uuid(), establishment_id uuid not null references public.establishments(id) on delete cascade,
  service_id uuid not null, customer_id uuid references public.customers(id) on delete set null,
  customer_name text not null, customer_phone text not null, customer_email text,
  start_at timestamptz not null, end_at timestamptz not null, occupied_until timestamptz not null,
  price_cents integer not null check(price_cents >= 0), status public.appointment_status not null default 'pending', internal_notes text,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  foreign key(service_id,establishment_id) references public.services(id,establishment_id),
  check(end_at > start_at and occupied_until >= end_at)
);
alter table public.appointments add constraint appointments_no_overlap exclude using gist (establishment_id with =, tstzrange(start_at,occupied_until,'[)') with &&) where (status in ('pending','confirmed'));
create index appointments_establishment_start_idx on public.appointments(establishment_id,start_at);
create index appointments_customer_phone_idx on public.appointments(establishment_id,customer_phone);
create table public.subscriptions (
  id uuid primary key default gen_random_uuid(), establishment_id uuid not null references public.establishments(id) on delete cascade,
  plan_name text not null default 'Start', amount_cents integer not null default 6000 check(amount_cents>=0),
  status public.subscription_status not null default 'trial', trial_ends_at timestamptz not null default (now()+interval '5 days'),
  current_period_start timestamptz, current_period_end timestamptz, provider text, provider_customer_id text, provider_subscription_id text,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index subscriptions_status_end_idx on public.subscriptions(status,current_period_end);
create table public.payments (
  id uuid primary key default gen_random_uuid(), subscription_id uuid not null references public.subscriptions(id) on delete cascade,
  establishment_id uuid not null references public.establishments(id) on delete cascade, amount_cents integer not null check(amount_cents>=0),
  status public.payment_status not null default 'pending', method text, provider text, provider_payment_id text unique, paid_at timestamptz,
  due_at timestamptz, metadata jsonb not null default '{}', created_at timestamptz not null default now()
);
create index payments_establishment_created_idx on public.payments(establishment_id,created_at desc);
create table public.notifications (
  id uuid primary key default gen_random_uuid(), establishment_id uuid not null references public.establishments(id) on delete cascade,
  appointment_id uuid references public.appointments(id) on delete set null, recipient text not null, channel text not null default 'email',
  template text not null, status text not null default 'queued' check(status in ('queued','sent','failed')), provider_message_id text,
  error text, sent_at timestamptz, created_at timestamptz not null default now()
);
create table public.audit_logs (
  id uuid primary key default gen_random_uuid(), actor_id uuid references public.profiles(id) on delete set null,
  establishment_id uuid references public.establishments(id) on delete set null, action text not null, entity_type text not null,
  entity_id uuid, details jsonb not null default '{}', created_at timestamptz not null default now()
);
create index audit_logs_created_idx on public.audit_logs(created_at desc);

create or replace function public.set_updated_at() returns trigger language plpgsql set search_path=public as $$ begin new.updated_at=now(); return new; end $$;
create trigger profiles_updated_at before update on public.profiles for each row execute function public.set_updated_at();
create trigger establishments_updated_at before update on public.establishments for each row execute function public.set_updated_at();
create trigger services_updated_at before update on public.services for each row execute function public.set_updated_at();
create trigger customers_updated_at before update on public.customers for each row execute function public.set_updated_at();
create trigger appointments_updated_at before update on public.appointments for each row execute function public.set_updated_at();
create trigger subscriptions_updated_at before update on public.subscriptions for each row execute function public.set_updated_at();
create or replace function public.handle_new_user() returns trigger language plpgsql security definer set search_path=public as $$
begin insert into public.profiles(id,full_name) values(new.id,coalesce(new.raw_user_meta_data->>'full_name','')); return new; end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();
create or replace function public.start_establishment_trial() returns trigger language plpgsql security definer set search_path=public as $$
begin insert into public.subscriptions(establishment_id,trial_ends_at) values(new.id,now()+interval '5 days'); return new; end $$;
create trigger on_establishment_created after insert on public.establishments for each row execute function public.start_establishment_trial();
create or replace function public.is_admin() returns boolean language sql stable security definer set search_path=public as $$ select exists(select 1 from public.profiles where id=auth.uid() and role='admin' and account_status='active') $$;
create or replace function public.owns_establishment(eid uuid) returns boolean language sql stable security definer set search_path=public as $$ select exists(select 1 from public.establishments e join public.profiles p on p.id=e.owner_id where e.id=eid and e.owner_id=auth.uid() and p.account_status='active') $$;
create or replace function public.protect_profile_privileges() returns trigger language plpgsql security definer set search_path=public as $$
begin if auth.uid() is not null and auth.uid()=old.id and not public.is_admin() then new.role=old.role; new.account_status=old.account_status; end if; return new; end $$;
create trigger profiles_protect_privileges before update on public.profiles for each row execute function public.protect_profile_privileges();

alter table public.profiles enable row level security;
alter table public.establishments enable row level security;
alter table public.services enable row level security;
alter table public.business_hours enable row level security;
alter table public.business_breaks enable row level security;
alter table public.blocked_slots enable row level security;
alter table public.customers enable row level security;
alter table public.appointments enable row level security;
alter table public.subscriptions enable row level security;
alter table public.payments enable row level security;
alter table public.notifications enable row level security;
alter table public.audit_logs enable row level security;
create policy profiles_read_self_or_admin on public.profiles for select using(id=auth.uid() or public.is_admin());
create policy profiles_update_self_or_admin on public.profiles for update using(id=auth.uid() or public.is_admin()) with check(id=auth.uid() or public.is_admin());
create policy establishments_owner_read on public.establishments for select using(owner_id=auth.uid() or public.is_admin());
create policy establishments_public_read on public.establishments for select using(true);
create policy establishments_owner_insert on public.establishments for insert with check(owner_id=auth.uid());
create policy establishments_owner_update on public.establishments for update using(owner_id=auth.uid() or public.is_admin()) with check(owner_id=auth.uid() or public.is_admin());
create policy establishments_owner_delete on public.establishments for delete using(owner_id=auth.uid() or public.is_admin());
create policy services_owner_all on public.services for all using(public.owns_establishment(establishment_id) or public.is_admin()) with check(public.owns_establishment(establishment_id) or public.is_admin());
create policy services_public_read on public.services for select using(active=true);
create policy hours_owner_all on public.business_hours for all using(public.owns_establishment(establishment_id) or public.is_admin()) with check(public.owns_establishment(establishment_id) or public.is_admin());
create policy hours_public_read on public.business_hours for select using(true);
create policy breaks_owner_all on public.business_breaks for all using(public.owns_establishment(establishment_id) or public.is_admin()) with check(public.owns_establishment(establishment_id) or public.is_admin());
create policy breaks_public_read on public.business_breaks for select using(true);
create policy blocks_owner_all on public.blocked_slots for all using(public.owns_establishment(establishment_id) or public.is_admin()) with check(public.owns_establishment(establishment_id) or public.is_admin());
create policy blocks_public_read on public.blocked_slots for select using(true);
create policy customers_owner_all on public.customers for all using(public.owns_establishment(establishment_id) or public.is_admin()) with check(public.owns_establishment(establishment_id) or public.is_admin());
create policy appointments_owner_all on public.appointments for all using(public.owns_establishment(establishment_id) or public.is_admin()) with check(public.owns_establishment(establishment_id) or public.is_admin());
create policy subscriptions_owner_read on public.subscriptions for select using(public.owns_establishment(establishment_id) or public.is_admin());
create policy subscriptions_admin_update on public.subscriptions for update using(public.is_admin()) with check(public.is_admin());
create policy payments_owner_read on public.payments for select using(public.owns_establishment(establishment_id) or public.is_admin());
create policy notifications_owner_read on public.notifications for select using(public.owns_establishment(establishment_id) or public.is_admin());
create policy audit_admin_read on public.audit_logs for select using(public.is_admin() or actor_id=auth.uid());
create policy audit_admin_insert on public.audit_logs for insert with check(public.is_admin() or actor_id=auth.uid());

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values
 ('establishment-assets','establishment-assets',true,5242880,array['image/png','image/jpeg','image/webp']),
 ('service-images','service-images',true,5242880,array['image/png','image/jpeg','image/webp']) on conflict(id) do nothing;
create policy assets_public_read on storage.objects for select using(bucket_id in ('establishment-assets','service-images'));
create policy assets_owner_upload on storage.objects for insert to authenticated with check(bucket_id in ('establishment-assets','service-images') and (storage.foldername(name))[1] in (select id::text from public.establishments where owner_id=auth.uid()));
create policy assets_owner_update on storage.objects for update to authenticated using(bucket_id in ('establishment-assets','service-images') and (storage.foldername(name))[1] in (select id::text from public.establishments where owner_id=auth.uid()));
create policy assets_owner_delete on storage.objects for delete to authenticated using(bucket_id in ('establishment-assets','service-images') and (storage.foldername(name))[1] in (select id::text from public.establishments where owner_id=auth.uid()));
