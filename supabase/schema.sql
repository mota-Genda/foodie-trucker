begin;

create table public.profiles (
  user_id uuid primary key references auth.users on delete cascade,
  settings jsonb not null check (jsonb_typeof(settings) = 'object')
);
create table public.meals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  day date not null,
  kind text not null check (kind in ('Breakfast','Lunch','Dinner','Snack')),
  name text not null check (char_length(name) between 1 and 100),
  notes text not null default '' check (char_length(notes) <= 1000),
  kcal integer not null check (kcal between 0 and 5000),
  photo text check (photo like user_id::text || '/%'),
  created_at timestamptz not null default now()
);
create index meals_user_day on public.meals(user_id, day desc);
create table public.metrics (
  user_id uuid not null references auth.users on delete cascade,
  day date not null,
  steps integer check (steps between 0 and 100000),
  weight numeric(5,1) check (weight between 20 and 500),
  primary key (user_id, day)
);
create table public.threads (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  title text not null check (char_length(title) between 1 and 90),
  messages jsonb not null default '[]'::jsonb check (jsonb_typeof(messages) = 'array' and jsonb_array_length(messages) <= 200),
  version integer not null default 0,
  updated_at timestamptz not null default now()
);
create index threads_user_updated on public.threads(user_id, updated_at desc);
create table public.memories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  content text not null check (char_length(content) between 1 and 240),
  source text not null check (source in ('user','assistant')),
  created_at timestamptz not null default now(),
  unique(user_id, content)
);
do $$
declare tab text;
begin
  foreach tab in array array['profiles','meals','metrics','threads','memories'] loop
    execute format('alter table public.%I enable row level security', tab);
    execute format('revoke all on public.%I from anon', tab);
    execute format('grant select, insert, update, delete on public.%I to authenticated', tab);
    execute format('create policy own_rows on public.%I for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)', tab);
  end loop;
end $$;

insert into storage.buckets(id, name, public, file_size_limit, allowed_mime_types)
values ('meal-photos','meal-photos',false,2000000,array['image/jpeg']);
create policy own_meal_photos on storage.objects for all to authenticated
using (bucket_id = 'meal-photos' and (storage.foldername(name))[1] = (select auth.uid())::text)
with check (bucket_id = 'meal-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- Per-account quota shared by all server instances.
create table public.ai_daily (
  user_id uuid not null references auth.users on delete cascade,
  day date not null,
  requests integer not null,
  primary key (user_id, day)
);
alter table public.ai_daily enable row level security;
revoke all on public.ai_daily from anon, authenticated;
create function public.consume_ai_request() returns boolean
language sql security definer set search_path = ''
as $$
  with reserved as (
    insert into public.ai_daily(user_id, day, requests)
    select auth.uid(), (now() at time zone 'UTC')::date, 1
    where auth.uid() is not null
    on conflict (user_id, day) do update set requests = public.ai_daily.requests + 1
    where public.ai_daily.requests < 20
    returning 1
  ) select exists(select 1 from reserved);
$$;
revoke all on function public.consume_ai_request() from public, anon;
grant execute on function public.consume_ai_request() to authenticated;
commit;
